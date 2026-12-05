import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/infrastructure/auth/session'

/**
 * API routes anyone may call. Everything else under /api needs the session cookie, because those
 * routes write data, store files or spend Hi3D / LLM credits.
 * - auth: signing in and out
 * - shared: read-only view behind a share link, for people without an account
 * - status: which backends are configured (booleans only)
 * - files (GET): serves uploads and models in local-storage mode, used by the shared viewer
 */
function isPublicApi(pathname: string, method: string) {
  if (pathname === '/api/auth/login' || pathname === '/api/auth/signup' || pathname === '/api/auth/logout') return true
  if (pathname === '/api/status') return true
  if (pathname.startsWith('/api/shared/')) return true
  if (pathname.startsWith('/api/files/') && (method === 'GET' || method === 'HEAD')) return true
  return false
}

/**
 * Auth gate on the signed session cookie (infrastructure/auth/session.ts). Signed-in pages redirect
 * to /login; private API routes answer 401. Shared links (/shared/...) and the landing page stay
 * public. Each route also checks who owns what it touches; this gate only checks who is signed in.
 */
/** Admin-only areas: catalogue and category management. Checked again in the route handlers. */
const ADMIN_PAGES = ['/app/catalogue', '/app/categories']
const isAdminPath = (pathname: string) =>
  pathname.startsWith('/api/admin/') || ADMIN_PAGES.some(page => pathname === page || pathname.startsWith(`${page}/`))

export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value)
  const signedIn = session !== null
  const { pathname, search } = request.nextUrl

  if (isAdminPath(pathname) && session?.role !== 'admin') {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Only administrators can do this' }, { status: signedIn ? 403 : 401 })
    return NextResponse.redirect(new URL(signedIn ? '/app' : '/login', request.url))
  }

  if (pathname.startsWith('/api/')) {
    if (signedIn || isPublicApi(pathname, request.method)) return NextResponse.next()
    return NextResponse.json({ error: 'Sign in to continue' }, { status: 401 })
  }

  if (pathname === '/login' || pathname === '/signup') {
    return signedIn ? NextResponse.redirect(new URL('/app', request.url)) : NextResponse.next()
  }
  if (!signedIn) {
    const login = new URL('/login', request.url)
    login.searchParams.set('next', pathname + search)
    return NextResponse.redirect(login)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/login', '/signup', '/app/:path*', '/planner/:path*', '/space-builder/:path*', '/api/:path*'],
}
