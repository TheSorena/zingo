import { redis } from './redis';

export interface ModEvent {
  kind: 'warn' | 'ban' | 'unban' | 'reset';
  text: string;
  at: number;
  until?: number | null; // null = دائمی
}

export interface PublicUser {
  id: string;
  name: string;
  displayName: string;
  color: number;
  createdAt: number;
  vip: boolean;
  // مدیریت/تنبیه — فیلدهای اختیاری تا اپ فعلی نشکند
  banned?: boolean;
  banUntil?: number | null; // null = دائمی
  banReason?: string;
  warnCount?: number;
  lastWarning?: { text: string; at: number } | null;
  modHistory?: ModEvent[];
}

interface StoredUser extends PublicUser {
  pass: string; // saltHex.hashHex (PBKDF2-SHA256)
}

const userCountKey = 'u:count';

function parseModHistory(raw?: string): ModEvent[] {
  try {
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(0, 50) : [];
  } catch { return []; }
}

function toPublic(stored: Record<string, string>): PublicUser {
  const banUntilRaw = Number(stored.banUntil) || 0; // 0=ندارد، -1=دائمی، >0=تا آن زمان
  const banned = banUntilRaw === -1 || banUntilRaw > Date.now();
  let lastWarning: { text: string; at: number } | null = null;
  try { lastWarning = stored.lastWarning ? JSON.parse(stored.lastWarning) : null; } catch {}
  return {
    id: stored.id,
    name: stored.name,
    displayName: stored.displayName || stored.name,
    color: Number(stored.color) || 0,
    createdAt: Number(stored.createdAt) || Date.now(),
    vip: stored.vip === 'true' || stored.vip === '1',
    banned,
    banUntil: banned ? (banUntilRaw === -1 ? null : banUntilRaw) : null,
    banReason: banned ? (stored.banReason || '') : '',
    warnCount: Number(stored.warnCount) || 0,
    lastWarning,
    modHistory: parseModHistory(stored.modHistory),
  };
}

export function banMessage(u: PublicUser): string {
  const reason = u.banReason ? ` دلیل: ${u.banReason}.` : '';
  const until = u.banUntil
    ? ` محدودیت تا ${new Date(u.banUntil).toLocaleDateString('fa-IR')} ادامه دارد.`
    : ' این محدودیت دائمی است.';
  return `حساب شما محدود شده است و نمی‌توانید کامنت یا امتیاز ثبت کنید.${reason}${until}`;
}

async function pushModEvent(id: string, ev: ModEvent): Promise<void> {
  if (!redis) return;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  const history = [ev, ...parseModHistory(stored?.modHistory)].slice(0, 50);
  await redis.hset(userKey(id), { modHistory: JSON.stringify(history) });
}

export async function warnUser(id: string, text: string): Promise<PublicUser | null> {
  if (!redis) return null;
  const clean = text.trim().slice(0, 300);
  if (!clean) return null;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  const warnCount = (Number(stored.warnCount) || 0) + 1;
  await redis.hset(userKey(id), {
    warnCount,
    lastWarning: JSON.stringify({ text: clean, at: Date.now() }),
  });
  await pushModEvent(id, { kind: 'warn', text: clean, at: Date.now() });
  return getUserById(id);
}

/** days=null یعنی محدودیت دائمی */
export async function banUser(id: string, days: number | null, reason: string): Promise<PublicUser | null> {
  if (!redis) return null;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  const cleanReason = reason.trim().slice(0, 300);
  const until = days === null ? -1 : Date.now() + Math.max(1, Math.min(3650, Math.floor(days))) * 24 * 3600 * 1000;
  await redis.hset(userKey(id), { banUntil: until, banReason: cleanReason, banAt: Date.now() });
  await pushModEvent(id, { kind: 'ban', text: cleanReason, at: Date.now(), until: until === -1 ? null : until });
  return getUserById(id);
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes).map((b) => chars[b % chars.length]).join('');
}

/** ریست رمز توسط ادمین: رمز موقت فقط همین یک بار برگردانده می‌شود و سشن‌های قبلی باطل می‌شوند. */
export async function resetUserPassword(
  id: string,
  tempPassword?: string
): Promise<{ user: PublicUser; tempPassword: string } | { error: string }> {
  if (!redis) return { error: 'سرویس حساب در دسترس نیست' };
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return { error: 'کاربر یافت نشد' };
  const temp = (tempPassword || '').trim() || generateTempPassword();
  const passErr = validatePassword(temp, stored.name);
  if (passErr) return { error: passErr };
  const pass = await hashPassword(temp);
  const sessionVersion = (Number(stored.sessionVersion) || 0) + 1;
  await redis.hset(userKey(id), { pass, sessionVersion });
  await pushModEvent(id, { kind: 'reset', text: 'ریست رمز توسط ادمین', at: Date.now() });
  const user = await getUserById(id);
  if (!user) return { error: 'کاربر یافت نشد' };
  return { user, tempPassword: temp };
}

export async function unbanUser(id: string): Promise<PublicUser | null> {
  if (!redis) return null;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  await redis.hset(userKey(id), { banUntil: 0, banReason: '' });
  await pushModEvent(id, { kind: 'unban', text: 'رفع محدودیت', at: Date.now() });
  return getUserById(id);
}

export const userCookieName = 'zingo_user';
const SESSION_TTL_S = 30 * 24 * 60 * 60;

const userKey = (id: string) => `u:id:${id}`;
const nameKey = (normalized: string) => `u:name:${normalized}`;
const favKey = (id: string) => `u:fav:${id}`;
const allUsersKey = 'u:all';

const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function unhex(s: string): Uint8Array {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function getSecret(): string {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSCODE || 'zingo-dev-secret';
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function validateName(name: unknown): string | null {
  if (typeof name !== 'string' || !name.trim()) return 'نام کاربری لازم است';
  const t = name.trim();
  if (!/^[A-Za-z0-9_]{3,24}$/.test(t)) {
    return 'نام کاربری فقط باید انگلیسی باشد: حروف، عدد و زیرخط (_)، بدون فاصله و فارسی، بین ۳ تا ۲۴ کاراکتر';
  }
  return null;
}

export function validateDisplayName(name: unknown): string | null {
  if (name === undefined || name === null || name === '') return null;
  if (typeof name !== 'string') return 'نام نمایشی نامعتبر است';
  const t = name.trim().replace(/\s+/g, ' ');
  if (t.length < 2 || t.length > 40) return 'نام نمایشی باید بین ۲ تا ۴۰ حرف باشد';
  if (/[<>&"']/.test(t)) return 'نام نمایشی کاراکتر غیرمجاز دارد';
  return null;
}

export function validatePassword(pw: unknown, username?: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 72) {
    return 'رمز عبور باید حداقل ۸ کاراکتر باشد؛ ترکیب حروف و عدد امن‌تر است';
  }
  if (typeof username === 'string' && pw.toLowerCase() === username.trim().toLowerCase()) {
    return 'رمز عبور نباید همان نام کاربری باشد';
  }
  return null;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 210000, hash: 'SHA-256' },
    key,
    256
  );
  return `${hex(salt.buffer as ArrayBuffer)}.${hex(bits)}.210000`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex, iterRaw] = stored.split('.');
  if (!saltHex || !hashHex) return false;
  const iterations = Math.min(600000, Math.max(100000, parseInt(iterRaw || '100000', 10) || 100000));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: unhex(saltHex) as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256
  );
  const a = hex(bits);
  if (a.length !== hashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ hashHex.charCodeAt(i);
  return diff === 0;
}

async function sign(value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(getSecret() + ':user'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return hex(sig);
}

function colorFor(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % 5;
}

export async function createUser(
  name: string,
  password: string,
  displayName?: string
): Promise<{ user: PublicUser } | { error: string }> {
  if (!redis) return { error: 'سرویس حساب در دسترس نیست' };
  const clean = name.trim().replace(/\s+/g, ' ');
  const norm = normalizeName(clean);
  const id = crypto.randomUUID();
  const pass = await hashPassword(password);
  const user: StoredUser = {
    id,
    name: clean,
    displayName: (displayName || '').trim().replace(/\s+/g, ' ') || clean,
    color: colorFor(norm),
    createdAt: Date.now(),
    vip: false,
    pass,
  };
  const taken = await redis.set(nameKey(norm), id, { nx: true });
  if (taken === null) return { error: 'ثبت‌نام با این مشخصات ممکن نیست' };
  await redis.hset(userKey(id), { ...user, vip: false } as any);
  try {
    await redis.incr(userCountKey);
  } catch {}
  try {
    await redis.sadd(allUsersKey, id);
  } catch {}
  try {
    const day = new Date().toISOString().slice(0, 10);
    const k = `u:count:${day}`;
    await redis.incr(k);
    await redis.expire(k, 30 * 24 * 3600);
  } catch {}
  const { pass: _p, ...pub } = user;
  return { user: { ...pub, vip: false } };
}

export async function authenticate(
  name: string,
  password: string
): Promise<{ user: PublicUser } | { error: string }> {
  if (!redis) return { error: 'سرویس حساب در دسترس نیست' };
  const generic = { error: 'نام کاربری یا رمز عبور اشتباه است' };
  const id = await redis.get<string>(nameKey(normalizeName(name)));
  if (!id) { await hashPassword(password).catch(() => null); return generic; }
  const stored = await redis.hgetall<Record<string, string>>(userKey(typeof id === 'string' ? id : String(id)));
  if (!stored || !stored['id']) return generic;
  const ok = await verifyPassword(password, stored.pass);
  if (!ok) return generic;
  const user = toPublic(stored);
  if (user.banned) return { error: banMessage(user) };
  return { user };
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  if (!redis || !id) return null;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  return toPublic(stored);
}

export async function setUserColor(id: string, color: number): Promise<PublicUser | null> {
  if (!redis) return null;
  const c = Math.max(0, Math.min(4, Math.floor(color)));
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  await redis.hset(userKey(id), { color: c });
  return getUserById(id);
}

export async function setUserVip(id: string, vip: boolean): Promise<PublicUser | null> {
  if (!redis) return null;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  await redis.hset(userKey(id), { vip: vip ? 'true' : 'false' });
  return getUserById(id);
}
export async function setDisplayName(id: string, displayName: string): Promise<PublicUser | null> {
  if (!redis) return null;
  const clean = displayName.trim().replace(/\s+/g, ' ');
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return null;
  await redis.hset(userKey(id), { displayName: clean });
  return getUserById(id);
}

export async function deleteAllUsers(): Promise<number> {
  if (!redis) return 0;
  const users = await listUsers(100000);
  let deleted = 0;
  for (const u of users) { if (await deleteUser(u.id)) deleted++; }
  try { await redis.del(userCountKey); } catch {}
  try { await redis.del(allUsersKey); } catch {}
  return deleted;
}

export async function deleteUser(id: string): Promise<boolean> {
  if (!redis || !id) return false;
  const stored = await redis.hgetall<Record<string, string>>(userKey(id));
  if (!stored || !stored.id) return false;
  const norm = stored.name ? normalizeName(stored.name) : '';
  await Promise.all([
    redis.del(userKey(id)),
    redis.del(favKey(id)),
    redis.srem(allUsersKey, id),
    norm ? redis.del(nameKey(norm)) : Promise.resolve(),
  ]);
  try { await redis.decr(userCountKey); } catch {}
  return true;
}

export async function getUserCount(): Promise<number> {
  if (!redis) return 0;
  try {
    const n = await redis.get<number>(userCountKey);
    if (typeof n === 'number') return n;
    if (typeof n === 'string') return Number(n) || 0;
  } catch {}
  return 0;
}

export async function getSignupsToday(): Promise<number> {
  if (!redis) return 0;
  try {
    const day = new Date().toISOString().slice(0, 10);
    const n = await redis.get<number>(`u:count:${day}`);
    if (typeof n === 'number') return n;
    if (typeof n === 'string') return Number(n) || 0;
  } catch {}
  return 0;
}

// ---- site-wide notice (admin broadcast) ----
export interface SiteNotice {
  text: string;
  until: number;
  createdAt: number;
}

const noticeKey = 'site:notice';

export async function getNotice(): Promise<SiteNotice | null> {
  if (!redis) return null;
  try {
    const raw = await redis.get<string>(noticeKey);
    if (!raw) return null;
    const n = (typeof raw === 'string' ? JSON.parse(raw) : raw) as SiteNotice;
    if (!n || !n.text || n.until < Date.now()) return null;
    return n;
  } catch {
    return null;
  }
}

export async function setNotice(text: string, days: number): Promise<SiteNotice | null> {
  if (!redis) return null;
  const clean = text.trim().slice(0, 200);
  if (!clean) return null;
  const d = Math.max(1, Math.min(30, Math.floor(days) || 7));
  const notice: SiteNotice = { text: clean, until: Date.now() + d * 24 * 3600 * 1000, createdAt: Date.now() };
  try {
    await redis.set(noticeKey, JSON.stringify(notice));
    return notice;
  } catch {
    return null;
  }
}

export async function clearNotice(): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(noticeKey);
  } catch {}
}

/** Admin user list — SET-based (deterministic), SCAN as fallback. */
export async function listUsers(limit = 200): Promise<PublicUser[]> {
  if (!redis) return [];
  const ids = new Set<string>();
  try {
    const members = await redis.smembers<string[]>(allUsersKey);
    for (const id of members || []) {
      if (typeof id === 'string' && id) ids.add(id);
      if (ids.size >= limit) break;
    }
  } catch {}
  if (ids.size < limit) {
    // fallback: key scan for users registered before the set existed
    try {
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, { match: 'u:id:*', count: 100 });
        cursor = String(next);
        for (const key of (keys as string[]) || []) {
          const m = /^u:id:(.+)$/.exec(key);
          if (m && m[1]) ids.add(m[1]);
          if (ids.size >= limit) break;
        }
      } while (cursor !== '0' && ids.size < limit);
    } catch {}
  }
  const out: PublicUser[] = [];
  const idList = Array.from(ids);
  for (let i = 0; i < idList.length && out.length < limit; i++) {
    const id = idList[i];
    try {
      const u = await getUserById(id);
      if (u) out.push(u);
    } catch {}
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export async function createSessionToken(userId: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_S;
  let version = 0;
  try {
    const stored = redis ? await redis.hgetall<Record<string, string>>(userKey(userId)) : null;
    version = Number(stored?.sessionVersion) || 0;
  } catch {}
  const body = `${userId}.${exp}.${version}`;
  return `${body}.${await sign(body)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const parts = token.split('.');
  // قالب تازه: id.exp.version.sig — قالب قدیمی id.exp.sig نسخه ۰ حساب می‌شود
  const [id, exp] = parts;
  const version = parts.length === 4 ? Number(parts[2]) || 0 : 0;
  const sig = parts[parts.length - 1];
  if (!id || !exp || !sig || parts.length < 3 || parts.length > 4) return null;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Date.now() / 1000) return null;
  const body = parts.length === 4 ? `${id}.${exp}.${version}` : `${id}.${exp}`;
  const expected = await sign(body);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  // بعد از ریست رمز، نسخه سشن عوض می‌شود و توکن‌های قبلی باطل‌اند
  try {
    if (redis) {
      const stored = await redis.hgetall<Record<string, string>>(userKey(id));
      if (!stored || !stored.id) return null;
      if ((Number(stored.sessionVersion) || 0) !== version) return null;
    }
  } catch {}
  return id;
}

export function sessionCookie(token: string, host: string | null) {
  const isLocal = !!host && (host.includes('localhost') || host.startsWith('127.'));
  return {
    name: userCookieName,
    value: token,
    opts: {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: !isLocal,
      path: '/',
      maxAge: SESSION_TTL_S,
    },
  };
}

// ---- per-user cloud favorites ----
export interface FavItem {
  id: number;
  title: string;
  type: string;
  year?: number;
  imdb?: number;
  duration?: string;
  image?: string;
  description?: string;
  country?: { id: number; title: string }[];
}

export function validateFavItem(input: any): string | null {
  if (!input || typeof input !== 'object') return 'آیتم نامعتبر است';
  if (!Number.isInteger(input.id) || input.id <= 0) return 'شناسه نامعتبر است';
  if (input.type !== 'movie' && input.type !== 'serie') return 'نوع نامعتبر است';
  if (typeof input.title !== 'string' || !input.title.trim()) return 'عنوان لازم است';
  return null;
}

export async function listFavorites(userId: string): Promise<FavItem[]> {
  if (!redis) return [];
  try {
    const raw = await redis.get<string>(favKey(userId));
    if (!raw) return [];
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export async function addFavorite(userId: string, item: FavItem): Promise<FavItem[]> {
  const list = (await listFavorites(userId)).filter(
    (f) => !(f.id === item.id && f.type === item.type)
  );
  list.unshift(item);
  if (redis) {
    await redis.set(favKey(userId), JSON.stringify(list.slice(0, 500)));
  }
  return list.slice(0, 500);
}

export async function removeFavorite(
  userId: string,
  id: number,
  type: string
): Promise<FavItem[]> {
  const list = (await listFavorites(userId)).filter(
    (f) => !(f.id === id && f.type === type)
  );
  if (redis) {
    await redis.set(favKey(userId), JSON.stringify(list));
  }
  return list;
}
