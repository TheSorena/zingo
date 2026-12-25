import { NextRequest, NextResponse } from 'next/server';
import { adminCookieName } from '../../../../lib/admin';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const host = request.headers.get('host') || '';
  const isLocal = host.includes('localhost') || host.startsWith('127.');
  const response = NextResponse.json({ ok: true });
  response.cookies.set(adminCookieName, '', {
    maxAge: 0, path: '/', httpOnly: true, sameSite: 'strict', secure: !isLocal,
  });
  return response;
}
