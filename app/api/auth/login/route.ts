import { NextRequest, NextResponse } from 'next/server';
import {
  authenticate,
  createSessionToken,
  sessionCookie,
} from '../../../../lib/users';
import { redis } from '../../../../lib/redis';
import {
  clearLoginFailures,
  loginGuardState,
  recordLoginFailure,
  verifyCaptchaIfRequired,
} from '../../../../lib/login-guard';

export const runtime = 'nodejs';

const GENERIC_ERROR = 'نام کاربری یا رمز عبور اشتباه است';

function ip(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

function lockedResponse(retryAfterS: number) {
  return NextResponse.json(
    { error: 'تلاش‌های ناموفق زیاد بوده؛ کمی بعد دوباره امتحان کنید', retryAfter: retryAfterS },
    { status: 429, headers: { 'Retry-After': String(retryAfterS) } }
  );
}

export async function POST(request: NextRequest) {
  try {
    const clientIp = ip(request);
    if (redis) {
      try {
        const key = `rl:auth:${clientIp}`;
        const n = await redis.incr(key);
        if (n === 1) await redis.expire(key, 60);
        if (n > 20) {
          return NextResponse.json(
            { error: 'تلاش‌های زیاد؛ کمی صبر کنید' },
            { status: 429, headers: { 'Retry-After': '60' } }
          );
        }
      } catch {}
    }

    const body = await request.json().catch(() => null);
    if (typeof body?.name !== 'string' || typeof body?.password !== 'string') {
      return NextResponse.json({ error: 'نام کاربری و رمز لازم است' }, { status: 400 });
    }

    // Account-based lockout with progressive delay (per username + IP).
    const guard = await loginGuardState(body.name, clientIp);
    if (guard.lockedForS > 0) return lockedResponse(guard.lockedForS);

    // Captcha after repeated failures, when a provider secret is configured.
    if (!(await verifyCaptchaIfRequired(guard, body.captchaToken, clientIp))) {
      return NextResponse.json(
        { error: 'تأیید امنیتی لازم است', captchaRequired: true },
        { status: 401 }
      );
    }

    const result = await authenticate(body.name, body.password);
    if ('error' in result) {
      const banned = result.error.includes('محدود شده');
      if (!banned) {
        const after = await recordLoginFailure(body.name, clientIp);
        if (after.lockedForS > 0) return lockedResponse(after.lockedForS);
        return NextResponse.json(
          { error: GENERIC_ERROR, captchaRequired: after.captchaRequired },
          { status: 401 }
        );
      }
      return NextResponse.json({ error: result.error }, { status: 403 });
    }

    await clearLoginFailures(body.name, clientIp);
    const token = await createSessionToken(result.user.id);
    const c = sessionCookie(token, request.headers.get('host'));
    const res = NextResponse.json({ user: result.user });
    res.cookies.set(c.name, c.value, c.opts);
    return res;
  } catch (error) {
    console.error('login error:', error);
    return NextResponse.json({ error: 'خطا در ورود' }, { status: 500 });
  }
}
