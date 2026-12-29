import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyAdminToken, adminCookieName } from './lib/admin'

// CORS allowlist: only Sorna's own web origins. Native app requests send no
// Origin header and are unaffected (they simply get no CORS headers back).
const ALLOWED_ORIGINS = new Set([
  'https://zingo-official.vercel.app',
  'https://zingo-cosy.vercel.app',
  'https://shahbazteam.ir',
  'https://www.shahbazteam.ir',
])

function isAllowedOrigin(origin: string | null): origin is string {
  if (!origin) return false
  if (ALLOWED_ORIGINS.has(origin)) return true
  try {
    const { protocol, hostname } = new URL(origin)
    if (protocol === 'https:' && hostname.endsWith('.shahbazteam.ir')) return true
    // local development
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true
  } catch {}
  return false
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (!path.startsWith('/api/')) return NextResponse.next()

  const isAdminApi = path.startsWith('/api/admin')
  if (isAdminApi) {
    // Admin API: same-origin only — never emit CORS, and require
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

  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: isAllowedOrigin(origin) ? corsHeaders(origin) : { Vary: 'Origin' },
    })
  }
  const response = NextResponse.next()
  if (isAllowedOrigin(origin)) {
    for (const [key, value] of Object.entries(corsHeaders(origin))) response.headers.set(key, value)
  }
  return response
}

export const config = { matcher: ['/api/:path*'] }
