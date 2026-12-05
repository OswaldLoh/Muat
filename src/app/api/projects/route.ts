import { requireSession } from '@/infrastructure/auth/current-session'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { createProjectSchema } from '@/presentation/http/schemas'

export async function GET() {
  return handle(async () => Response.json(await getContainer().listProjects.execute({ ownerId: (await requireSession()).userId })))
}

export async function POST(request: Request) {
  return handle(async () => {
    const { userId } = await requireSession()
    const input = createProjectSchema.parse(await request.json())
    const project = await getContainer().createProject.execute({ ...input, ownerId: userId })
    return Response.json(project, { status: 201 })
  })
}
