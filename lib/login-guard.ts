import { redis } from './redis';
import { normalizeName } from './users';

// Account-based login lockout with progressive delay + optional captcha hook.
// Failures are tracked per username and per IP in Redis. After
// LOCK_THRESHOLD failures the account/IP is locked for an exponentially
// growing delay (30s, 60s, 120s, ... capped at 15 minutes). A successful
// login clears the counters.
//
// Captcha: if a provider secret is configured in env (TURNSTILE_SECRET_KEY,
// HCAPTCHA_SECRET_KEY or RECAPTCHA_SECRET_KEY), a captcha token
// (body.captchaToken) is required after CAPTCHA_THRESHOLD failures and is
// verified server-side. Without a secret this hook is inert.

const WINDOW_S = 15 * 60;
const LOCK_THRESHOLD = 5;
const CAPTCHA_THRESHOLD = 3;
const BASE_LOCK_S = 30;
const MAX_LOCK_S = 15 * 60;

const failUserKey = (name: string) => `auth:fail:user:${normalizeName(name)}`;
const failIpKey = (ip: string) => `auth:fail:ip:${ip}`;
const lockUserKey = (name: string) => `auth:lock:user:${normalizeName(name)}`;
const lockIpKey = (ip: string) => `auth:lock:ip:${ip}`;

export interface GuardState {
  lockedForS: number; // 0 = not locked
  failures: number;
  captchaRequired: boolean;
}

function captchaSecret(): { provider: string; secret: string; url: string } | null {
  if (process.env.TURNSTILE_SECRET_KEY)
    return { provider: 'turnstile', secret: process.env.TURNSTILE_SECRET_KEY, url: 'https://challenges.cloudflare.com/turnstile/v0/siteverify' };
  if (process.env.HCAPTCHA_SECRET_KEY)
    return { provider: 'hcaptcha', secret: process.env.HCAPTCHA_SECRET_KEY, url: 'https://api.hcaptcha.com/siteverify' };
  if (process.env.RECAPTCHA_SECRET_KEY)
    return { provider: 'recaptcha', secret: process.env.RECAPTCHA_SECRET_KEY, url: 'https://www.google.com/recaptcha/api/siteverify' };
  return null;
}

export async function loginGuardState(name: string, ip: string): Promise<GuardState> {
  const state: GuardState = { lockedForS: 0, failures: 0, captchaRequired: false };
  if (!redis) return state;
  try {
    const [lockUserTtl, lockIpTtl, failUser, failIp] = await Promise.all([
      redis.ttl(lockUserKey(name)),
      redis.ttl(lockIpKey(ip)),
      redis.get<number>(failUserKey(name)),
      redis.get<number>(failIpKey(ip)),
    ]);
    state.lockedForS = Math.max(0, lockUserTtl || 0, lockIpTtl || 0);
    state.failures = Math.max(Number(failUser) || 0, Number(failIp) || 0);
    state.captchaRequired = !!captchaSecret() && state.failures >= CAPTCHA_THRESHOLD;
  } catch {}
  return state;
}

export async function recordLoginFailure(name: string, ip: string): Promise<GuardState> {
  const state: GuardState = { lockedForS: 0, failures: 0, captchaRequired: false };
  if (!redis) return state;
  try {
    const bump = async (key: string) => {
      const n = await redis!.incr(key);
      if (n === 1) await redis!.expire(key, WINDOW_S);
      return n;
    };
    const [failUser, failIp] = await Promise.all([bump(failUserKey(name)), bump(failIpKey(ip))]);
    state.failures = Math.max(failUser, failIp);
    if (failUser >= LOCK_THRESHOLD) {
      const delay = Math.min(BASE_LOCK_S * 2 ** (failUser - LOCK_THRESHOLD), MAX_LOCK_S);
      await redis.set(lockUserKey(name), '1', { ex: delay });
      state.lockedForS = Math.max(state.lockedForS, delay);
    }
    if (failIp >= LOCK_THRESHOLD * 4) {
      // IP lock only at a much higher bar so shared IPs/NAT are not punished.
      const delay = Math.min(BASE_LOCK_S * 2 ** (failIp - LOCK_THRESHOLD * 4), MAX_LOCK_S);
      await redis.set(lockIpKey(ip), '1', { ex: delay });
      state.lockedForS = Math.max(state.lockedForS, delay);
    }
    state.captchaRequired = !!captchaSecret() && state.failures >= CAPTCHA_THRESHOLD;
  } catch {}
  return state;
}

export async function clearLoginFailures(name: string, ip: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(failUserKey(name), lockUserKey(name), failIpKey(ip), lockIpKey(ip));
  } catch {}
}

/** Returns true when no captcha is configured/required, or the token verifies. */
export async function verifyCaptchaIfRequired(
  state: GuardState,
  token: unknown,
  ip: string
): Promise<boolean> {
  const cfg = captchaSecret();
  if (!cfg || !state.captchaRequired) return true;
  if (typeof token !== 'string' || !token) return false;
  try {
    const form = new URLSearchParams({ secret: cfg.secret, response: token });
    if (ip && ip !== 'unknown') form.set('remoteip', ip);
    const res = await fetch(cfg.url, { method: 'POST', body: form });
    const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return data?.success === true;
  } catch {
    return false;
  }
}
