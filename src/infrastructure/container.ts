import 'server-only'
import { CreateProject, GetProject, GetSharedProject, SaveProject, ShareProject } from '@/application/use-cases/projects'
import { ExtractListingDetails } from '@/application/use-cases/extract-listing-details'
import { RequestFurnitureGeneration, SyncGenerationJob } from '@/application/use-cases/generation'
import { UploadImage } from '@/application/use-cases/upload-image'
import { requireEnv } from './env'
import { GltfTransformModelProcessor } from './gltf/gltf-transform-model-processor'
import { Hi3DAssetGenerator } from './hi3d/hi3d-asset-generator'
import { VisionListingExtractor } from './llm/vision-listing-extractor'
import { createSupabaseServerClient } from './supabase/client'
import { SupabaseFileStorage } from './supabase/file-storage'
import { SupabaseGenerationJobRepository } from './supabase/generation-job-repository'
import { SupabaseProjectRepository } from './supabase/project-repository'
import { systemClock, uuidGenerator } from './system/system'

/** Composition root: the only place that connects concrete adapters to use cases. */
function buildContainer() {
  const db = createSupabaseServerClient()
  const projects = new SupabaseProjectRepository(db)
  const jobs = new SupabaseGenerationJobRepository(db)
  const storage = new SupabaseFileStorage(db)
  const generator = new Hi3DAssetGenerator(requireEnv('HI3D_API_KEY'))
  const extractor = new VisionListingExtractor(requireEnv('LLM_API_KEY'))
  const processor = new GltfTransformModelProcessor()

  return {
    createProject: new CreateProject(projects, uuidGenerator, systemClock),
    getProject: new GetProject(projects),
    saveProject: new SaveProject(projects, systemClock),
    shareProject: new ShareProject(projects, uuidGenerator, systemClock),
    getSharedProject: new GetSharedProject(projects),
    uploadImage: new UploadImage(storage, uuidGenerator),
    extractListingDetails: new ExtractListingDetails(extractor),
    requestFurnitureGeneration: new RequestFurnitureGeneration(projects, generator, jobs, uuidGenerator, systemClock),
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
