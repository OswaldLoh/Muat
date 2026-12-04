import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, SESSION_VALUE } from '@/infrastructure/auth/demo-account'

/**
 * Mock auth gate: signed-in pages need the demo session cookie. Shared links (/shared/...) and
 * the landing page stay public. API routes are not gated in this mockup.
 */
export function proxy(request: NextRequest) {
  const signedIn = request.cookies.get(SESSION_COOKIE)?.value === SESSION_VALUE
  const { pathname, search } = request.nextUrl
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
  matcher: ['/login', '/app/:path*', '/planner/:path*', '/space-builder/:path*'],
}
