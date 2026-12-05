import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'
import { createProjectSchema } from '@/presentation/http/schemas'

export async function GET() {
  return handle(async () => Response.json(await getContainer().listProjects.execute({ actor: await requireActor() })))
}

export async function POST(request: Request) {
  return handle(async () => {
    const input = createProjectSchema.parse(await request.json())
    const project = await getContainer().createProject.execute({ actor: await requireActor(), ...input })
    return Response.json(project, { status: 201 })
  })
}
