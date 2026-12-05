import 'server-only'
import type { AssetGenerator } from '@/application/ports/asset-generator'
import type { FileStorage } from '@/application/ports/file-storage'
import type { FurnitureLibrary } from '@/application/ports/furniture-library'
import type { GenerationJobRepository } from '@/application/ports/generation-job-repository'
import type { ListingExtractor } from '@/application/ports/listing-extractor'
import type { PresetCatalogue } from '@/application/ports/preset-catalogue'
import type { ProjectRepository } from '@/application/ports/project-repository'
import { ExtractListingDetails } from '@/application/use-cases/extract-listing-details'
import { ListFurnitureLibrary } from '@/application/use-cases/furniture-library'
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
import { AddPreset, ListPresets, RetirePreset } from '@/application/use-cases/preset-catalogue'
import { PublishRoom } from '@/application/use-cases/publish-room'
import { GetSharedRoom, ShareToWeb } from '@/application/use-cases/share-to-web'
import { UploadImage } from '@/application/use-cases/upload-image'
import { GltfTransformModelProcessor } from './gltf/gltf-transform-model-processor'
import { Hi3DAssetGenerator, hi3dQuality, UnavailableAssetGenerator } from './hi3d/hi3d-asset-generator'
import { UnavailableListingExtractor, VisionListingExtractor } from './llm/vision-listing-extractor'
import { LocalFileStorage, LocalFurnitureLibrary, LocalGenerationJobRepository, LocalProjectRepository } from './local/local-store'
import { LocalPresetCatalogue } from './local/local-presets'
import { createSupabaseServerClient } from './supabase/client'
import { SupabaseFileStorage } from './supabase/file-storage'
import { SupabaseGenerationJobRepository } from './supabase/generation-job-repository'
import { SupabasePresetCatalogue } from './supabase/preset-catalogue'
import { SupabaseFurnitureLibrary, SupabaseProjectRepository } from './supabase/project-repository'
import { HttpWebPublisher } from './web/http-web-publisher'
import { systemClock, uuidGenerator } from './system/system'

const env = (name: string) => process.env[name]?.trim() || undefined

/** Most Hi3D generations started in any rolling 24 hours (each costs paid credits). */
const DEFAULT_HI3D_DAILY_LIMIT = 20
function hi3dDailyLimit(): number {
  const raw = env('HI3D_DAILY_LIMIT')
  if (raw === undefined) return DEFAULT_HI3D_DAILY_LIMIT
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 0) throw new Error(`HI3D_DAILY_LIMIT must be a whole number >= 0, got "${raw}"`)
  return value
}

/** Which backends are live. Shown in the UI so missing keys are visible, never silent. */
export type ServiceStatus = { storage: 'supabase' | 'local'; hi3d: boolean; llm: boolean; webShare: 'off' | 'needs-key' | 'ready'; webUrl: string | null }

export function serviceStatus(): ServiceStatus {
  return {
    storage: env('SUPABASE_URL') && env('SUPABASE_SERVICE_ROLE_KEY') ? 'supabase' : 'local',
    hi3d: Boolean(env('HI3D_ACCESS_KEY') && env('HI3D_SECRET_KEY')),
    llm: Boolean(env('LLM_API_KEY')),
    webShare: !env('MUAT_WEB_URL') ? 'off' : env('MUAT_PUBLISH_KEY') ? 'ready' : 'needs-key',
    webUrl: env('MUAT_WEB_URL') ?? null,
  }
}

/** Composition root: the only place that connects concrete adapters to use cases. */
function buildContainer() {
  const status = serviceStatus()
  let projects: ProjectRepository
  let jobs: GenerationJobRepository
  let storage: FileStorage
  let library: FurnitureLibrary
  let catalogue: PresetCatalogue
  if (status.storage === 'supabase') {
    const db = createSupabaseServerClient()
    projects = new SupabaseProjectRepository(db)
    jobs = new SupabaseGenerationJobRepository(db)
    storage = new SupabaseFileStorage(db)
    library = new SupabaseFurnitureLibrary(db)
    catalogue = new SupabasePresetCatalogue(db)
  } else {
    console.warn('[muat] Supabase is not configured: storing projects and files under .data/ (development only)')
    const local = new LocalProjectRepository()
    projects = local
    library = new LocalFurnitureLibrary(local)
    catalogue = new LocalPresetCatalogue()
    jobs = new LocalGenerationJobRepository()
    storage = new LocalFileStorage()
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
  const web = webUrl ? new HttpWebPublisher(webUrl, env('MUAT_PUBLISH_KEY') ?? null) : null

  return {
    storage,
    createProject: new CreateProject(projects, uuidGenerator, systemClock),
    listProjects: new ListProjects(projects),
    getProject: new GetProject(projects),
    deleteProject: new DeleteProject(projects),
    listFurnitureLibrary: new ListFurnitureLibrary(library),
    listPresets: new ListPresets(catalogue),
    addPreset: new AddPreset(catalogue, uuidGenerator, systemClock),
    retirePreset: new RetirePreset(catalogue),
    saveProject: new SaveProject(projects, systemClock),
    shareProject: new ShareProject(projects, uuidGenerator, systemClock),
    getSharedProject: new GetSharedProject(projects),
    getSharedRoom: new GetSharedRoom(projects, web),
    shareToWeb: web ? new ShareToWeb(projects, storage, web) : null,
    publishRoom: new PublishRoom(storage, projects, uuidGenerator, systemClock),
    uploadImage: new UploadImage(storage, uuidGenerator),
    extractListingDetails: new ExtractListingDetails(storage, extractor),
    importModel: new ImportModel(processor, storage, uuidGenerator),
    requestFurnitureGeneration: new RequestFurnitureGeneration(projects, generator, jobs, uuidGenerator, systemClock, hi3dDailyLimit()),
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
