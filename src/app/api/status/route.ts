import { connection } from 'next/server'
import { serviceStatus } from '@/infrastructure/container'

/** Which backends are configured, so the UI can explain fallbacks (e.g. upload a GLB without Hi3D). */
export async function GET() {
  await connection() // read env at request time, never at build time
  return Response.json(serviceStatus())
}
