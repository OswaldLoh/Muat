import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, SESSION_VALUE } from '@/infrastructure/auth/demo-account'

/**
 * API routes anyone may call. Everything else under /api needs the session cookie, because those
 * routes write data, store files or spend Hi3D / LLM credits.
 * - auth: signing in and out
 * - shared: read-only view behind a share link, for people without an account
 * - status: which backends are configured (booleans only)
 * - files (GET): serves uploads and models in local-storage mode, used by the shared viewer
 */
function isPublicApi(pathname: string, method: string) {
  if (pathname === '/api/auth/login' || pathname === '/api/auth/logout') return true
  if (pathname === '/api/status') return true
  if (pathname.startsWith('/api/shared/')) return true
  if (pathname.startsWith('/api/files/') && (method === 'GET' || method === 'HEAD')) return true
  return false
}

/**
 * Mock auth gate on the demo session cookie. Signed-in pages redirect to /login; private API
 * routes answer 401. Shared links (/shared/...) and the landing page stay public.
 */
export function proxy(request: NextRequest) {
  const signedIn = request.cookies.get(SESSION_COOKIE)?.value === SESSION_VALUE
  const { pathname, search } = request.nextUrl

  if (pathname.startsWith('/api/')) {
    if (signedIn || isPublicApi(pathname, request.method)) return NextResponse.next()
    return NextResponse.json({ error: 'Sign in to continue' }, { status: 401 })
  }

  if (pathname === '/login') {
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
  matcher: ['/login', '/app/:path*', '/planner/:path*', '/space-builder/:path*', '/api/:path*'],
}
