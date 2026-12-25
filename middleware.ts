import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyAdminToken, adminCookieName } from './lib/admin'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '86400',
}

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (!path.startsWith('/api/')) return NextResponse.next()

  const isAdminApi = path.startsWith('/api/admin')
  if (isAdminApi) {
    // Admin API: same-origin only — never emit wildcard CORS, and require
    // the admin cookie for everything except the login endpoint itself.
    if (!path.startsWith('/api/admin/login')) {
      const token = request.cookies.get(adminCookieName)?.value
      if (!(await verifyAdminToken(token))) {
        return NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 401 })
      }
    }
    const res = NextResponse.next()
    res.headers.set('Cache-Control', 'no-store')
    res.headers.set('X-Content-Type-Options', 'nosniff')
    return res
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: CORS_HEADERS })
  }
  const response = NextResponse.next()
  for (const [key, value] of Object.entries(CORS_HEADERS)) response.headers.set(key, value)
  return response
}

export const config = { matcher: ['/api/:path*'] }
