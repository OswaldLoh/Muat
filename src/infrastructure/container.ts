import 'server-only'
import { GoogleGenAI } from '@google/genai'
import type { AssetGenerator } from '@/application/ports/asset-generator'
import type { ConceptBriefWriter } from '@/application/ports/concept-brief-writer'
import type { ConceptRepository } from '@/application/ports/concept-repository'
import type { FileStorage } from '@/application/ports/file-storage'
import type { FurnitureLibrary } from '@/application/ports/furniture-library'
import type { GenerationJobRepository } from '@/application/ports/generation-job-repository'
import type { ImageGenerator } from '@/application/ports/image-generator'
import type { ModelThumbnailRepository } from '@/application/ports/model-thumbnail-repository'
import type { ListingExtractor } from '@/application/ports/listing-extractor'
import type { CategoryRepository } from '@/application/ports/category-repository'
import type { PresetCatalogue } from '@/application/ports/preset-catalogue'
import type { PresetProjectRepository, ProjectRepository } from '@/application/ports/project-repository'
import type { UserRepository } from '@/application/ports/user-repository'
import { GetUser, SignIn, SignUp } from '@/application/use-cases/accounts'
import { ExtractListingDetails } from '@/application/use-cases/extract-listing-details'
import { AddLibraryItem, ListFurnitureLibrary } from '@/application/use-cases/furniture-library'
import { GenerateConcepts } from '@/application/use-cases/generate-concepts'
import { RequestFurnitureGeneration, SyncGenerationJob } from '@/application/use-cases/generation'
import { ImportModel } from '@/application/use-cases/import-model'
import {
  CreateProject,
  DeleteProject,
  GetProject,
  GetSharedProject,
  ListProjects,
  SaveProject,
  ShareProject,
} from '@/application/use-cases/projects'
import { AddCategory, ListCategories, RenameCategory } from '@/application/use-cases/categories'
import { AddPreset, ListPresets, RetirePreset, UpdatePreset } from '@/application/use-cases/preset-catalogue'
import { PublishRoom } from '@/application/use-cases/publish-room'
import { GetSharedRoom, ShareToWeb, SignInToWeb } from '@/application/use-cases/share-to-web'
import {
  ClonePresetProject,
  DeletePresetProject,
  SetPresetPublished,
  ListAllPresetProjects,
  ListPresetProjects,
  SavePresetProject,
} from '@/application/use-cases/preset-projects'
import { UploadImage } from '@/application/use-cases/upload-image'
import { GetModelThumbnails, SaveModelThumbnail } from '@/application/use-cases/model-thumbnails'
import { ChatWithImagine } from '@/application/use-cases/imagine-chat'
import type { ChatModel } from '@/application/ports/chat-model'
import { GeminiConceptBriefWriter } from './gemini/gemini-concept-brief-writer'
import { GeminiChatModel } from './gemini/gemini-chat-model'
import { DEFAULT_POLLINATIONS_IMAGE_MODEL, DEFAULT_POLLINATIONS_IMAGE_SIZE, PollinationsImageGenerator } from './pollinations/pollinations-image-generator'
import { UnavailableChatModel, UnavailableConceptBriefWriter, UnavailableImageGenerator } from './gemini/unavailable'
import { GltfTransformModelProcessor } from './gltf/gltf-transform-model-processor'
import { Hi3DAssetGenerator, hi3dQuality, UnavailableAssetGenerator } from './hi3d/hi3d-asset-generator'
import { UnavailableListingExtractor, VisionListingExtractor } from './llm/vision-listing-extractor'
import {
  LocalConceptRepository,
  LocalFileStorage,
  LocalFurnitureLibrary,
  LocalGenerationJobRepository,
  LocalModelThumbnailRepository,
  LocalPresetProjectRepository,
  LocalProjectRepository,
  LocalUserRepository,
} from './local/local-store'
import { ScryptPasswordHasher } from './auth/scrypt-hasher'
import { SupabaseUserRepository } from './supabase/user-repository'
import { SupabaseModelThumbnailRepository } from './supabase/model-thumbnail-repository'
import { LocalCategoryRepository } from './local/local-categories'
import { LocalPresetCatalogue } from './local/local-presets'
import { createSupabaseServerClient } from './supabase/client'
import { SupabaseCategoryRepository } from './supabase/category-repository'
import { SupabaseConceptRepository } from './supabase/concept-repository'
import { SupabaseFileStorage } from './supabase/file-storage'
import { SupabaseGenerationJobRepository } from './supabase/generation-job-repository'
import { SupabasePresetCatalogue } from './supabase/preset-catalogue'
import { SupabaseFurnitureLibrary, SupabasePresetProjectRepository, SupabaseProjectRepository } from './supabase/project-repository'
import { HttpWebPublisher } from './web/http-web-publisher'
import { systemClock, uuidGenerator } from './system/system'

const env = (name: string) => process.env[name]?.trim() || undefined

/** Most Hi3D generations started in any rolling 24 hours (each costs paid credits). */
const DEFAULT_HI3D_DAILY_LIMIT = 20

/** Most text-to-image requests (2 images each) in any rolling 24 hours. About US$0.24/day on Pollinations Z-Image Turbo. */
const DEFAULT_IMAGE_DAILY_LIMIT = 30

/** Most MuatImagine chat messages in any rolling 24 hours, across all users (counted in memory). */
const DEFAULT_IMAGINE_DAILY_LIMIT = 300

function dailyLimit(name: string, fallback: number): number {
  const raw = env(name)
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number >= 0, got "${raw}"`)
  return value
}

function imageSize(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_POLLINATIONS_IMAGE_SIZE
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 256) throw new Error(`POLLINATIONS_IMAGE_SIZE must be a whole number >= 256, got "${raw}"`)
  return value
}

/** Which backends are live. Shown in the UI so missing keys are visible, never silent. */
export type ServiceStatus = {
  storage: 'supabase' | 'local'
  hi3d: boolean
  llm: boolean
  imageGen: boolean
  webShare: 'off' | 'needs-signin' | 'ready'
  webUrl: string | null
}

export function serviceStatus(): ServiceStatus {
  return {
    storage: env('SUPABASE_URL') && env('SUPABASE_SERVICE_ROLE_KEY') ? 'supabase' : 'local',
    hi3d: Boolean(env('HI3D_ACCESS_KEY') && env('HI3D_SECRET_KEY')),
    llm: Boolean(env('LLM_API_KEY')),
    webShare: !env('MUAT_WEB_URL') ? 'off' : env('MUAT_WEB_TOKEN') ? 'ready' : 'needs-signin',
    webUrl: env('MUAT_WEB_URL') ?? null,
    // Gemini writes the brief, Pollinations draws it: text to 3D needs both.
    imageGen: Boolean(env('GEMINI_API_KEY') && env('POLLINATIONS_API_KEY')),
  }
}

/** Composition root: the only place that connects concrete adapters to use cases. */
function buildContainer() {
  const status = serviceStatus()
  let projects: ProjectRepository
  let presetProjects: PresetProjectRepository
  let jobs: GenerationJobRepository
  let storage: FileStorage
  let concepts: ConceptRepository
  let library: FurnitureLibrary
  let catalogue: PresetCatalogue
  let users: UserRepository
  let categories: CategoryRepository
  let thumbnails: ModelThumbnailRepository
  if (status.storage === 'supabase') {
    const db = createSupabaseServerClient()
    projects = new SupabaseProjectRepository(db)
    presetProjects = new SupabasePresetProjectRepository(db)
    jobs = new SupabaseGenerationJobRepository(db)
    storage = new SupabaseFileStorage(db)
    concepts = new SupabaseConceptRepository(db)
    library = new SupabaseFurnitureLibrary(db)
    catalogue = new SupabasePresetCatalogue(db)
    users = new SupabaseUserRepository(db)
    categories = new SupabaseCategoryRepository(db)
    thumbnails = new SupabaseModelThumbnailRepository(db)
  } else {
    console.warn('[muat] Supabase is not configured: storing projects and files under .data/ (development only)')
    const local = new LocalProjectRepository()
    projects = local
    presetProjects = new LocalPresetProjectRepository()
    library = new LocalFurnitureLibrary(local)
    catalogue = new LocalPresetCatalogue()
    categories = new LocalCategoryRepository()
    jobs = new LocalGenerationJobRepository()
    storage = new LocalFileStorage()
    concepts = new LocalConceptRepository()
    users = new LocalUserRepository()
    thumbnails = new LocalModelThumbnailRepository()
  }

  // The Hi3D API takes the image as a file upload, so it reads the stored image back.
  const hi3dAccess = env('HI3D_ACCESS_KEY')
  const hi3dSecret = env('HI3D_SECRET_KEY')
  const llmKey = env('LLM_API_KEY')
  const generator: AssetGenerator =
    hi3dAccess && hi3dSecret
      ? new Hi3DAssetGenerator(
          hi3dAccess,
          hi3dSecret,
          url => storage.read(url),
          hi3dQuality({ model: env('HI3D_MODEL'), resolution: env('HI3D_RESOLUTION'), pbr: env('HI3D_PBR'), faces: env('HI3D_FACES') }),
        )
      : new UnavailableAssetGenerator()
  const extractor: ListingExtractor = llmKey ? new VisionListingExtractor(llmKey) : new UnavailableListingExtractor()
  const processor = new GltfTransformModelProcessor()
  // Set only by the desktop app: where a room is published so its link and QR code work for anyone.
  const webUrl = env('MUAT_WEB_URL')
  const web = webUrl ? new HttpWebPublisher(webUrl, env('MUAT_WEB_TOKEN') ?? null) : null

  // Text to 3D: a Gemini text model reads the description, Pollinations draws it, Hi3D builds it.
  const geminiKey = env('GEMINI_API_KEY')
  const gemini = geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null
  const briefWriter: ConceptBriefWriter = gemini ? new GeminiConceptBriefWriter(gemini, env('GEMINI_TEXT_MODEL')) : new UnavailableConceptBriefWriter()
  const pollinationsKey = env('POLLINATIONS_API_KEY')
  const imageGenerator: ImageGenerator = pollinationsKey
    ? new PollinationsImageGenerator(
        pollinationsKey,
        env('POLLINATIONS_IMAGE_MODEL') ?? DEFAULT_POLLINATIONS_IMAGE_MODEL,
        imageSize(env('POLLINATIONS_IMAGE_SIZE')),
      )
    : new UnavailableImageGenerator()
  // MuatImagine chat: Gemini only (GEMINI_API_KEY from Google AI Studio).
  const chatModel: ChatModel = gemini ? new GeminiChatModel(gemini, env('GEMINI_CHAT_MODEL')) : new UnavailableChatModel()

  const hasher = new ScryptPasswordHasher()

  return {
    storage,
    signUp: new SignUp(users, hasher, uuidGenerator, systemClock),
    signIn: new SignIn(users, hasher),
    getUser: new GetUser(users),
    createProject: new CreateProject(projects, uuidGenerator, systemClock),
    listProjects: new ListProjects(projects),
    getProject: new GetProject(projects),
    deleteProject: new DeleteProject(projects),
    listFurnitureLibrary: new ListFurnitureLibrary(library),
    addLibraryItem: new AddLibraryItem(library, uuidGenerator, systemClock),
    listPresets: new ListPresets(catalogue),
    addPreset: new AddPreset(catalogue, categories, uuidGenerator, systemClock),
    updatePreset: new UpdatePreset(catalogue, categories),
    listCategories: new ListCategories(categories, catalogue),
    addCategory: new AddCategory(categories, uuidGenerator, systemClock),
    renameCategory: new RenameCategory(categories, catalogue, systemClock),
    retirePreset: new RetirePreset(catalogue),
    listPresetProjects: new ListPresetProjects(presetProjects),
    listAllPresetProjects: new ListAllPresetProjects(presetProjects),
    savePresetProject: new SavePresetProject(presetProjects, catalogue, uuidGenerator, systemClock),
    setPresetPublished: new SetPresetPublished(presetProjects, systemClock),
    deletePresetProject: new DeletePresetProject(presetProjects),
    clonePresetProject: new ClonePresetProject(presetProjects, projects, uuidGenerator, systemClock),
    saveProject: new SaveProject(projects, systemClock),
    shareProject: new ShareProject(projects, uuidGenerator, systemClock),
    getSharedProject: new GetSharedProject(projects),
    getSharedRoom: new GetSharedRoom(projects, web),
    webSignIn: web ? new SignInToWeb(web) : null,
    shareToWeb: web ? new ShareToWeb(projects, storage, web) : null,
    publishRoom: new PublishRoom(storage, projects, uuidGenerator, systemClock),
    uploadImage: new UploadImage(storage, uuidGenerator),
    getModelThumbnails: new GetModelThumbnails(thumbnails),
    saveModelThumbnail: new SaveModelThumbnail(thumbnails, storage, uuidGenerator, systemClock),
    extractListingDetails: new ExtractListingDetails(storage, extractor),
    importModel: new ImportModel(processor, storage, uuidGenerator),
    requestFurnitureGeneration: new RequestFurnitureGeneration(projects, generator, jobs, uuidGenerator, systemClock, dailyLimit('HI3D_DAILY_LIMIT', DEFAULT_HI3D_DAILY_LIMIT)),
    generateConcepts: new GenerateConcepts(
      briefWriter,
      imageGenerator,
      storage,
      concepts,
      uuidGenerator,
      systemClock,
      dailyLimit('IMAGE_DAILY_LIMIT', DEFAULT_IMAGE_DAILY_LIMIT),
    ),
    imagineChat: new ChatWithImagine(chatModel, systemClock, dailyLimit('IMAGINE_DAILY_LIMIT', DEFAULT_IMAGINE_DAILY_LIMIT)),
    syncGenerationJob: new SyncGenerationJob(generator, processor, storage, jobs, systemClock),
  }
}

export type Container = ReturnType<typeof buildContainer>

let container: Container | undefined

/** Built on first request, so a missing env var fails that request rather than the build. */
export function getContainer(): Container {
  container ??= buildContainer()
  return container
}
