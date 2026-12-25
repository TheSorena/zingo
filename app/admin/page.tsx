'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Shield, Lock, LogOut, Trash2, RefreshCw, MessageSquare,
  Film, MonitorPlay, AlertTriangle, Reply, Users, Crown, Search, Megaphone, UserPlus, Send, Ban, ShieldAlert, ShieldCheck, History,
} from 'lucide-react';
import { toast } from 'sonner';

interface CommentItem {
  id: string;
  type: 'movie' | 'serie';
  targetId: number;
  name: string;
  text: string;
  hasSpoiler: boolean;
  createdAt: number;
  reply?: string;
  repliedAt?: number;
  member?: boolean;
  vip?: boolean;
  userId?: string;
}

interface AdminUser {
  id: string;
  name: string;
  displayName?: string;
  color: number;
  createdAt: number;
  vip: boolean;
  banned?: boolean;
  banUntil?: number | null;
  banReason?: string;
  warnCount?: number;
  lastWarning?: { text: string; at: number } | null;
  modHistory?: { kind: 'warn' | 'ban' | 'unban' | 'reset'; text: string; at: number; until?: number | null }[];
}

function timeAgo(ts: number): string {
  const sec = Math.floor((Date.now() - ts) / 1000);
  if (sec < 60) return 'همین حالا';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} دقیقه پیش`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} ساعت پیش`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day} روز پیش`;
  return new Date(ts).toLocaleDateString('fa-IR');
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'movie' | 'serie' | 'spoiler' | 'unreplied'>('all');
  const [loadingComments, setLoadingComments] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [view, setView] = useState<'comments' | 'users'>('comments');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userTotal, setUserTotal] = useState(0);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [signupsToday, setSignupsToday] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeText, setNoticeText] = useState('');
  const [noticeDays, setNoticeDays] = useState(7);
  const [noticeBusy, setNoticeBusy] = useState(false);
  const [noticeUntil, setNoticeUntil] = useState<number | null>(null);
  const [commentSearch, setCommentSearch] = useState('');
  const [commentTotal, setCommentTotal] = useState(0);
  const [userFilter, setUserFilter] = useState<'all' | 'vip' | 'banned' | 'warned'>('all');
  const [historyOf, setHistoryOf] = useState<string | null>(null);
  const [stats, setStats] = useState<{ users: number; vip: number; comments: number } | null>(null);

  const loadComments = useCallback(async () => {
    setLoadingComments(true);
    try {
      const res = await fetch('/api/admin/comments');
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (!res.ok) {
        setComments([]);
        return;
      }
      const data = await res.json();
      setComments(data.comments || []);
      setCommentTotal(typeof data.total === 'number' ? data.total : (data.comments || []).length);
      setAuthed(true);
    } catch {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  }, []);

  useEffect(() => { loadComments(); }, [loadComments]);

  const loadMeta = useCallback(async () => {
    try {
      const [sr, nr] = await Promise.all([fetch('/api/admin/stats'), fetch('/api/admin/notice')]);
      if (sr.ok) setStats(await sr.json());
      if (nr.ok) {
        const d = await nr.json();
        setNotice(d?.notice?.text || null);
        setNoticeUntil(d?.notice?.until || null);
      }
    } catch {}
  }, []);
  useEffect(() => { if (authed) loadMeta(); }, [authed, loadMeta]);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch('/api/admin/users');
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      if (!res.ok) {
        toast.error('خطا در دریافت کاربران');
        return;
      }
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
      setUserTotal(typeof data.total === 'number' ? data.total : (data.users || []).length);
      setSignupsToday(typeof data.signupsToday === 'number' ? data.signupsToday : 0);
    } catch {
      toast.error('خطا در دریافت کاربران');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const toggleVip = async (u: AdminUser) => {
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: u.id, vip: !u.vip }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user) {
        toast.error(data?.error || 'خطا در به‌روزرسانی');
        return;
      }
      setUsers((prev) => prev.map((x) => (x.id === u.id ? data.user : x)));
      toast.success(data.user.vip ? `${u.name} عضو ویژه شد` : `ویژه بودن ${u.name} برداشته شد`);
    } catch {
      toast.error('خطا در ارتباط با سرور');
    }
  };

  const deleteUser = async (u: AdminUser) => {
    if (!confirm(`کاربر «${u.name}» و علاقه‌مندی‌هایش حذف شود؟ این کار برگشت‌پذیر نیست.`)) return;
    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(u.id)}`, { method: 'DELETE' });
      if (!res.ok) { toast.error('خطا در حذف کاربر'); return; }
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      setUserTotal((t) => Math.max(0, t - 1));
      toast.success(`کاربر ${u.name} حذف شد`);
      loadMeta();
    } catch { toast.error('خطا در ارتباط با سرور'); }
  };

  const deleteAllUsers = async () => {
    if (!confirm('همه کاربران و علاقه‌مندی‌هایشان حذف شوند؟ این کار برگشت‌پذیر نیست.')) return;
    const typed = prompt('برای تأیید نهایی، کلمه «حذف» را بنویس:');
    if (typed?.trim() !== 'حذف') { toast.error('حذف همه کاربران لغو شد'); return; }
    try {
      const res = await fetch('/api/admin/users?all=1&confirm=DELETE_ALL_USERS', { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) { toast.error(data?.error || 'خطا در حذف کاربران'); return; }
      setUsers([]); setUserTotal(0);
      toast.success(`${data.deleted ?? 0} کاربر حذف شد`);
      loadMeta();
    } catch { toast.error('خطا در ارتباط با سرور'); }
  };

  const moderate = async (id: string, name: string, action: 'warn' | 'ban' | 'unban') => {
    let payload: Record<string, unknown> = { id, action };
    if (action === 'warn') {
      const text = prompt(`متن اخطار به «${name}»:`, 'لطفاً در کامنت‌ها محترمانه بنویسید؛ تکرار فحاشی باعث محدودیت حساب می‌شود.');
      if (!text?.trim()) return;
      payload = { ...payload, text: text.trim() };
    } else if (action === 'ban') {
      const daysRaw = prompt(`مدت محدودیت «${name}» به روز (برای دائمی بنویس: دائمی):`, '7');
      if (daysRaw === null) return;
      const permanent = daysRaw.trim() === 'دائمی' || daysRaw.trim().toLowerCase() === 'permanent';
      const days = permanent ? null : Number(daysRaw);
      if (!permanent && (!Number.isFinite(days) || (days as number) < 1)) { toast.error('مدت نامعتبر است'); return; }
      const reason = prompt('دلیل محدودیت:', 'فحاشی در کامنت‌ها');
      if (reason === null) return;
      if (!confirm(`«${name}» ${permanent ? 'به‌صورت دائمی' : `${days} روز`} محدود شود؟ دیگر نمی‌تواند وارد شود، کامنت بگذارد یا امتیاز دهد.`)) return;
      payload = { ...payload, days, reason: reason.trim() };
    } else if (!confirm(`محدودیت «${name}» رفع شود؟`)) return;
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user) { toast.error(data?.error || 'خطا در انجام عملیات'); return; }
      setUsers((prev) => prev.map((x) => (x.id === id ? data.user : x)));
      toast.success(action === 'warn' ? `به ${name} اخطار داده شد` : action === 'ban' ? `${name} محدود شد` : `محدودیت ${name} رفع شد`);
    } catch { toast.error('خطا در ارتباط با سرور'); }
  };

  const resetPassword = async (u: AdminUser) => {
    const custom = prompt(
      `رمز موقت تازه برای «${u.name}» (حداقل ۸ کاراکتر)؛ خالی بگذار تا سیستم خودش تولید کند.\nرمز فعلی کاربر قابل مشاهده نیست چون هش‌شده ذخیره شده است.`,
      ''
    );
    if (custom === null) return;
    if (custom.trim() && custom.trim().length < 8) { toast.error('رمز موقت باید حداقل ۸ کاراکتر باشد'); return; }
    if (!confirm(`رمز «${u.name}» ریست شود؟ سشن‌های قبلی کاربر باطل می‌شوند.`)) return;
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: u.id, action: 'reset-password', tempPassword: custom.trim() || undefined }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.tempPassword) { toast.error(data?.error || 'خطا در ریست رمز'); return; }
      setUsers((prev) => prev.map((x) => (x.id === u.id ? data.user : x)));
      prompt(`رمز موقت «${u.name}» فقط همین یک بار نشان داده می‌شود؛ کپی کن و برای کاربر بفرست:`, data.tempPassword);
      toast.success(`رمز ${u.name} ریست شد و سشن‌های قبلی‌اش باطل شدند`);
    } catch { toast.error('خطا در ارتباط با سرور'); }
  };

  useEffect(() => {
    if (view === 'users' && authed) {
      loadUsers();
      fetch('/api/admin/notice')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          setNotice(d?.notice?.text || null);
          setNoticeUntil(d?.notice?.until || null);
        })
        .catch(() => {});
    }
  }, [view, authed, loadUsers]);

  const saveNotice = async () => {
    if (!noticeText.trim() || noticeBusy) return;
    setNoticeBusy(true);
    try {
      const res = await fetch('/api/admin/notice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: noticeText.trim(), days: noticeDays }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.notice) {
        toast.error(data?.error || 'خطا در ذخیره‌سازی');
        return;
      }
      setNotice(data.notice.text);
      setNoticeUntil(data.notice.until || null);
      setNoticeText('');
      toast.success('اطلاعیه منتشر شد');
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setNoticeBusy(false);
    }
  };

  const deleteNotice = async () => {
    try {
      await fetch('/api/admin/notice', { method: 'DELETE' });
      setNotice(null);
      setNoticeUntil(null);
      toast.success('اطلاعیه حذف شد');
    } catch {
      toast.error('خطا در حذف');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode || loggingIn) return;
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || 'رمز عبور اشتباه است');
        return;
      }
      setPasscode('');
      setAuthed(true);
      loadComments();
      toast.success('خوش آمدید', { description: 'ورود به پنل ادمین موفق بود' });
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setAuthed(false);
    setComments([]);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('این کامنت حذف شود؟')) return;
    try {
      const res = await fetch(`/api/admin/comments?id=${id}`, { method: 'DELETE' });
      if (!res.ok) {
        toast.error('خطا در حذف کامنت');
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== id));
      toast.success('کامنت حذف شد');
    } catch {
      toast.error('خطا در حذف کامنت');
    }
  };

  const handleReply = async (id: string) => {
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await fetch('/api/admin/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, reply: replyText }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || 'خطا در ثبت پاسخ');
        return;
      }
      setReplyingTo(null);
      setReplyText('');
      toast.success('پاسخ ثبت شد');
      loadComments();
    } catch {
      toast.error('خطا در ثبت پاسخ');
    } finally {
      setSendingReply(false);
    }
  };

  const filtered = comments.filter((c) => {
    if (filter === 'movie' && c.type !== 'movie') return false;
    if (filter === 'serie' && c.type !== 'serie') return false;
    if (filter === 'spoiler' && !c.hasSpoiler) return false;
    if (filter === 'unreplied' && c.reply) return false;
    const q = commentSearch.trim();
    if (q && !c.name.includes(q) && !c.text.includes(q)) return false;
    return true;
  });

  if (authed === null) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">در حال بررسی...</div>
      </main>
    );
  }

  if (!authed) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="perf-decor fixed inset-0 -z-10">
          <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-rose-500/10 blur-3xl" />
        </div>
        <form onSubmit={handleLogin} className="w-full max-w-sm glass rounded-3xl border border-border/60 p-8 space-y-6 shadow-2xl shadow-black/30">
          <div className="text-center space-y-3">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-xl shadow-primary/30">
              <Shield className="h-8 w-8" />
            </span>
            <h1 className="text-2xl font-extrabold text-gradient-warm">پنل ادمین زینگو</h1>
            <p className="text-sm text-muted-foreground">برای ورود، رمز عبور ادمین را وارد کنید</p>
          </div>
          <div className="relative">
            <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="رمز عبور"
              autoFocus
              className="w-full rounded-full bg-muted/50 py-3 pr-10 pl-4 text-sm ring-1 ring-border/60 focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={loggingIn || !passcode}
            className="group relative w-full inline-flex items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-l from-amber-500 to-rose-500 px-6 py-3 text-sm font-bold text-white shadow-xl shadow-primary/25 transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl hover:shadow-primary/40 active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
          >
            <span className="absolute inset-0 overflow-hidden rounded-full">
              <span className="absolute inset-y-0 w-1/3 -left-1/3 bg-white/25 blur-md -skew-x-12 translate-x-0 transition-transform duration-700 group-hover:translate-x-[400%]" />
            </span>
            {loggingIn ? 'در حال ورود...' : 'ورود به پنل'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="fixed inset-0 -z-10">
        <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-rose-500/10 blur-3xl" />
      </div>

      <header className="sticky top-0 z-40 w-full border-b border-border/60 glass">
        <div className="container flex h-16 items-center justify-between px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-lg shadow-primary/20">
              <Shield className="h-5 w-5" />
            </span>
            <h1 className="text-lg md:text-xl font-bold text-gradient-warm">پنل ادمین زینگو</h1>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-full bg-muted/60 px-4 py-2 text-sm text-muted-foreground ring-1 ring-border/50 transition-all hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
            خروج
          </button>
        </div>
      </header>

      <div className="container max-w-5xl mx-auto py-8 px-4 md:px-6 lg:px-8">
        {/* View tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-full bg-muted/60 p-1 mb-6 text-sm font-bold max-w-sm">
          <button
            onClick={() => setView('comments')}
            className={`rounded-full py-2.5 transition-all flex items-center justify-center gap-1.5 ${
              view === 'comments' ? 'bg-gradient-to-l from-amber-500 to-rose-500 text-white shadow' : 'text-muted-foreground'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            کامنت‌ها
          </button>
          <button
            onClick={() => setView('users')}
            className={`rounded-full py-2.5 transition-all flex items-center justify-center gap-1.5 ${
              view === 'users' ? 'bg-gradient-to-l from-amber-500 to-rose-500 text-white shadow' : 'text-muted-foreground'
            }`}
          >
            <Users className="h-4 w-4" />
            کاربران
            {userTotal > 0 && (
              <span className="rounded-full bg-black/20 px-1.5 text-[11px]">{userTotal}</span>
            )}
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
          {[
            { label: 'کل کاربران', value: stats?.users ?? userTotal, icon: Users, color: 'from-violet-500 to-purple-600' },
            { label: 'ثبت‌نام امروز', value: signupsToday, icon: UserPlus, color: 'from-cyan-500 to-blue-600' },
            { label: 'اعضای ویژه', value: stats?.vip ?? users.filter((u) => u.vip).length, icon: Crown, color: 'from-amber-400 to-yellow-600' },
            { label: 'کل کامنت‌ها', value: stats?.comments ?? commentTotal, icon: MessageSquare, color: 'from-amber-500 to-rose-500' },
            { label: 'کامنت فیلم‌ها', value: comments.filter((c) => c.type === 'movie').length, icon: Film, color: 'from-sky-500 to-indigo-500' },
            { label: 'کامنت سریال‌ها', value: comments.filter((c) => c.type === 'serie').length, icon: MonitorPlay, color: 'from-emerald-500 to-teal-500' },
            { label: 'حاوی اسپویل', value: comments.filter((c) => c.hasSpoiler).length, icon: AlertTriangle, color: 'from-orange-500 to-red-500' },
          ].map((stat) => (
            <div key={stat.label} className="glass rounded-2xl border border-border/60 p-4 flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${stat.color} text-white shadow-lg`}>
                <stat.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xl font-extrabold">{stat.value}</p>
                <p className="text-[11px] text-muted-foreground">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {view === 'comments' ? (
        <>
        {/* Filter tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          {([
            { value: 'all', label: 'همه' },
            { value: 'movie', label: 'فیلم‌ها' },
            { value: 'serie', label: 'سریال‌ها' },
            { value: 'spoiler', label: 'اسپویل‌ها' },
            { value: 'unreplied', label: 'بی‌پاسخ' },
          ] as const).map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-all ${
                filter === tab.value
                  ? 'bg-gradient-to-l from-amber-500 to-rose-500 text-white shadow-lg shadow-primary/25'
                  : 'bg-muted/50 text-muted-foreground ring-1 ring-border/50 hover:bg-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <div className="relative flex-1 min-w-44">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input value={commentSearch} onChange={(e) => setCommentSearch(e.target.value)}
              placeholder="جست‌وجو در کامنت‌ها..."
              className="w-full rounded-full bg-muted/50 py-2 pr-10 pl-4 text-sm ring-1 ring-border/60 focus:outline-none focus:ring-2 focus:ring-primary/40" />
          </div>
          <button
            onClick={loadComments}
            className="mr-auto flex items-center gap-1.5 rounded-full bg-muted/50 px-4 py-2 text-sm text-muted-foreground ring-1 ring-border/50 transition-all hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className={`h-4 w-4 ${loadingComments ? 'animate-spin' : ''}`} />
            بروزرسانی
          </button>
        </div>

        {/* Comments list */}
        {loadingComments ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="glass rounded-2xl border border-border/60 p-4 animate-pulse">
                <div className="h-4 w-1/3 rounded-full bg-muted/60 mb-3" />
                <div className="h-3 w-full rounded-full bg-muted/40" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass rounded-3xl border border-border/60 p-12 text-center">
            <MessageSquare className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-muted-foreground font-medium">کامنتی یافت نشد</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((comment) => (
              <div key={comment.id} className="glass rounded-2xl border border-border/60 p-4 transition-colors hover:border-primary/25">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-rose-500 text-white text-xs font-bold">
                    {comment.name.slice(0, 1)}
                  </span>
                  <span className="text-sm font-bold">{comment.name}</span>
                  {comment.vip ? (
                    <span className="flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-px text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                      <Crown className="h-3 w-3" />
                      ویژه
                    </span>
                  ) : comment.member ? (
                    <span className="flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-px text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                      عضو
                    </span>
                  ) : null}
                  <span className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    comment.type === 'movie'
                      ? 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-400/30'
                      : 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/30'
                  }`}>
                    {comment.type === 'movie' ? <Film className="h-3 w-3" /> : <MonitorPlay className="h-3 w-3" />}
                    {comment.type === 'movie' ? 'فیلم' : 'سریال'} #{comment.targetId}
                  </span>
                  {comment.hasSpoiler && (
                    <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-400 ring-1 ring-amber-400/30">
                      <AlertTriangle className="h-3 w-3" />
                      اسپویل
                    </span>
                  )}
                  <span className="text-[11px] text-muted-foreground/70 mr-auto">{timeAgo(comment.createdAt)}</span>
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">{comment.text}</p>
                {comment.reply && (
                  <div className="mt-3 rounded-xl bg-primary/5 ring-1 ring-primary/20 p-3">
                    <p className="text-[11px] font-bold text-amber-400 mb-1 flex items-center gap-1">
                      <Reply className="h-3 w-3" />
                      پاسخ ادمین
                    </p>
                    <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">{comment.reply}</p>
                  </div>
                )}
                {replyingTo === comment.id ? (
                  <div className="mt-3 space-y-2">
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="متن پاسخ..."
                      rows={2}
                      maxLength={600}
                      autoFocus
                      className="w-full rounded-xl bg-muted/50 px-3 py-2 text-sm ring-1 ring-border/60 focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all resize-none"
                    />
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => { setReplyingTo(null); setReplyText(''); }}
                        className="rounded-full bg-muted/60 px-4 py-1.5 text-xs font-bold text-muted-foreground ring-1 ring-border/50 hover:bg-muted"
                      >
                        انصراف
                      </button>
                      <button
                        onClick={() => handleReply(comment.id)}
                        disabled={sendingReply || !replyText.trim()}
                        className="flex items-center gap-1 rounded-full bg-gradient-to-l from-amber-500 to-rose-500 px-4 py-1.5 text-xs font-bold text-white shadow-lg shadow-primary/25 transition-all hover:scale-105 disabled:opacity-40"
                      >
                        <Reply className="h-3 w-3" />
                        {sendingReply ? 'در حال ارسال...' : 'ارسال پاسخ'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end gap-2 mt-3">
                    <button
                      onClick={() => { setReplyingTo(comment.id); setReplyText(comment.reply || ''); }}
                      className="flex items-center gap-1 rounded-full bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-amber-400 ring-1 ring-primary/30 transition-all hover:bg-primary/20"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      {comment.reply ? 'ویرایش پاسخ' : 'پاسخ'}
                    </button>
                    {comment.userId && (
                      <>
                        <button onClick={() => moderate(comment.userId!, comment.name, 'warn')}
                          className="flex items-center gap-1 rounded-full bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold text-amber-300 ring-1 ring-amber-400/30 hover:bg-amber-500/20">
                          <ShieldAlert className="h-3.5 w-3.5" /> اخطار
                        </button>
                        <button onClick={() => moderate(comment.userId!, comment.name, 'ban')}
                          className="flex items-center gap-1 rounded-full bg-red-500/10 px-3.5 py-1.5 text-xs font-bold text-red-300 ring-1 ring-red-400/30 hover:bg-red-500/20">
                          <Ban className="h-3.5 w-3.5" /> محدود کن
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleDelete(comment.id)}
                      className="flex items-center gap-1 rounded-full bg-red-500/10 px-3.5 py-1.5 text-xs font-bold text-red-400 ring-1 ring-red-400/30 transition-all hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        </>

        ) : (
        <>
        {/* Broadcast notice */}
        <div className="glass rounded-2xl border border-border/60 p-4 mb-5">
          <p className="flex items-center gap-1.5 text-sm font-bold mb-3">
            <Megaphone className="h-4 w-4 text-amber-400" />
            اطلاعیه سراسری (نمایش در صفحه اصلی)
          </p>
          {notice && (
            <div className="flex items-start justify-between gap-2 rounded-xl bg-primary/5 px-3 py-2 ring-1 ring-primary/20 mb-3">
              <p className="text-xs leading-relaxed">{notice}
                {noticeUntil && <span className="block mt-1 text-muted-foreground">تا {new Date(noticeUntil).toLocaleDateString('fa-IR')} فعال است</span>}
              </p>
              <button
                onClick={deleteNotice}
                className="shrink-0 rounded-full bg-red-500/10 px-3 py-1 text-[11px] font-bold text-red-400 ring-1 ring-red-400/30 hover:bg-red-500/20"
              >
                حذف
              </button>
            </div>
          )}
          {noticeText.trim() && (
            <div className="mb-3 rounded-xl bg-amber-500/10 px-3 py-2 ring-1 ring-amber-400/30 text-xs">
              <span className="font-bold text-amber-300">پیش‌نمایش در اپ: </span>{noticeText.trim()}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="متن اطلاعیه (حداکثر ۲۰۰ حرف)..."
              maxLength={200}
              className="flex-1 rounded-full bg-muted/50 px-4 py-2 text-sm ring-1 ring-border/60 focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
            />
            <select
              value={noticeDays}
              onChange={(e) => setNoticeDays(Number(e.target.value))}
              className="rounded-full bg-muted/50 px-3 py-2 text-sm ring-1 ring-border/60 focus:outline-none"
            >
              {[1, 3, 7, 14, 30].map((d) => (
                <option key={d} value={d}>{d} روز</option>
              ))}
            </select>
            <button
              onClick={saveNotice}
              disabled={noticeBusy || !noticeText.trim()}
              className="flex items-center justify-center gap-1 rounded-full bg-gradient-to-l from-amber-500 to-rose-500 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-primary/25 hover:scale-105 transition-all disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              انتشار
            </button>
          </div>
        </div>
        {/* Users search + refresh */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <div className="relative flex-1 min-w-52">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="جستجوی نام کاربر..."
              className="w-full rounded-full bg-muted/50 py-2 pr-10 pl-4 text-sm ring-1 ring-border/60 focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
            />
          </div>
          <div className="flex gap-1 rounded-full bg-muted/60 p-1 text-xs font-bold">
            {([['all','همه'],['vip','ویژه‌ها'],['banned','محدودها'],['warned','اخطاردارها']] as const).map(([v,l]) => (
              <button key={v} onClick={() => setUserFilter(v)}
                className={`rounded-full px-3 py-1.5 ${userFilter===v ? 'bg-gradient-to-l from-amber-500 to-rose-500 text-white' : 'text-muted-foreground'}`}>{l}</button>
            ))}
          </div>
          <button
            onClick={loadUsers}
            className="flex items-center gap-1.5 rounded-full bg-muted/50 px-4 py-2 text-sm text-muted-foreground ring-1 ring-border/50 transition-all hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className={`h-4 w-4 ${loadingUsers ? 'animate-spin' : ''}`} />
            بروزرسانی
          </button>
        </div>

        {loadingUsers ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="glass rounded-2xl border border-border/60 p-4 animate-pulse">
                <div className="h-4 w-1/3 rounded-full bg-muted/60" />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {users
              .filter((u) => (userFilter === 'all' || (userFilter === 'vip' && u.vip) || (userFilter === 'banned' && u.banned) || (userFilter === 'warned' && (u.warnCount || 0) > 0)) && (!userSearch.trim() || u.name.includes(userSearch.trim()) || (u.displayName || '').includes(userSearch.trim())))
              .map((u) => (
                <div key={u.id} className="glass rounded-2xl border border-border/60 p-4 flex flex-wrap items-center gap-3 transition-colors hover:border-primary/25">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-purple-700 text-white text-sm font-extrabold shadow-lg">
                    {u.name.slice(0, 1)}
                  </span>
                  <div className="flex-1 min-w-32">
                    <p className="flex items-center gap-1.5 text-sm font-bold">
                      <span className="truncate">{u.displayName || u.name}</span>
                      <span className="text-[11px] text-muted-foreground" dir="ltr">@{u.name}</span>
                      {u.vip && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-px text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                          <Crown className="h-3 w-3" />
                          ویژه
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-muted-foreground/70">
                      عضویت: {new Date(u.createdAt).toLocaleDateString('fa-IR')}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-1">
                      {u.banned ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-500/15 px-2 py-px text-[10px] font-bold text-red-300 ring-1 ring-red-400/40">
                          <Ban className="h-3 w-3" /> محدود{u.banUntil ? ` تا ${new Date(u.banUntil).toLocaleDateString('fa-IR')}` : ' دائمی'}{u.banReason ? ` — ${u.banReason}` : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-px text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                          <ShieldCheck className="h-3 w-3" /> فعال
                        </span>
                      )}
                      {(u.warnCount || 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-px text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                          <ShieldAlert className="h-3 w-3" /> {u.warnCount} اخطار
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    onClick={() => toggleVip(u)}
                    className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold ring-1 transition-all hover:scale-105 ${
                      u.vip
                        ? 'bg-amber-500/15 text-amber-300 ring-amber-400/40 hover:bg-amber-500/25'
                        : 'bg-muted/60 text-muted-foreground ring-border/50 hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    {u.vip ? 'حذف ویژه' : 'عضو ویژه کن'}
                  </button>
                  <button onClick={() => moderate(u.id, u.name, 'warn')}
                    className="flex items-center gap-1 rounded-full bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-400/30 hover:bg-amber-500/20">
                    <ShieldAlert className="h-3.5 w-3.5" /> اخطار
                  </button>
                  {u.banned ? (
                    <button onClick={() => moderate(u.id, u.name, 'unban')}
                      className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-500/20">
                      <ShieldCheck className="h-3.5 w-3.5" /> رفع محدودیت
                    </button>
                  ) : (
                    <button onClick={() => moderate(u.id, u.name, 'ban')}
                      className="flex items-center gap-1 rounded-full bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 ring-1 ring-red-400/30 hover:bg-red-500/20">
                      <Ban className="h-3.5 w-3.5" /> محدود کن
                    </button>
                  )}
                  {(u.modHistory?.length || 0) > 0 && (
                    <button onClick={() => setHistoryOf(historyOf === u.id ? null : u.id)}
                      className="flex items-center gap-1 rounded-full bg-muted/60 px-3.5 py-2 text-xs font-bold text-muted-foreground ring-1 ring-border/50 hover:bg-muted">
                      <History className="h-3.5 w-3.5" /> تاریخچه
                    </button>
                  )}
                  <button onClick={() => resetPassword(u)}
                    className="flex items-center gap-1 rounded-full bg-violet-500/10 px-3.5 py-2 text-xs font-bold text-violet-300 ring-1 ring-violet-400/30 hover:bg-violet-500/20">
                    <Lock className="h-3.5 w-3.5" /> ریست رمز
                  </button>
                  <button onClick={() => deleteUser(u)} aria-label={`حذف کاربر ${u.name}`}
                    className="flex items-center gap-1 rounded-full bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-400 ring-1 ring-red-400/30 hover:bg-red-500/20">
                    <Trash2 className="h-3.5 w-3.5" /> حذف
                  </button>
                  {historyOf === u.id && (u.modHistory?.length || 0) > 0 && (
                    <div className="w-full rounded-xl bg-muted/40 p-3 ring-1 ring-border/50">
                      <p className="text-xs font-bold mb-2">تاریخچه اخطار و محدودیت</p>
                      <ul className="space-y-1.5">
                        {u.modHistory!.map((ev, i) => (
                          <li key={i} className="text-xs text-muted-foreground">
                            {ev.kind === 'warn' ? '⚠️ اخطار' : ev.kind === 'ban' ? '🚫 محدودیت' : ev.kind === 'reset' ? '🔑 ریست رمز' : '✅ رفع محدودیت'}
                            {ev.text ? ` — ${ev.text}` : ''}
                            {ev.kind === 'ban' ? (ev.until ? ` (تا ${new Date(ev.until).toLocaleDateString('fa-IR')})` : ' (دائمی)') : ''}
                            <span className="text-muted-foreground/60"> · {new Date(ev.at).toLocaleDateString('fa-IR')}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            {users.filter((u) => (userFilter === 'all' || (userFilter === 'vip' && u.vip) || (userFilter === 'banned' && u.banned) || (userFilter === 'warned' && (u.warnCount || 0) > 0)) && (!userSearch.trim() || u.name.includes(userSearch.trim()) || (u.displayName || '').includes(userSearch.trim()))).length === 0 && (
              <div className="glass rounded-3xl border border-border/60 p-12 text-center">
                <Users className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
                <p className="text-muted-foreground font-medium">کاربری یافت نشد</p>
              </div>
            )}
          </div>
        )}
        <div className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/5 p-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <p className="text-sm font-bold text-red-300">منطقه خطر</p>
            <p className="text-xs text-muted-foreground">حذف همه کاربران و علاقه‌مندی‌هایشان؛ برای شروع دوباره سیستم حساب‌ها. برگشت‌پذیر نیست.</p>
          </div>
          <button onClick={deleteAllUsers}
            className="flex items-center gap-1.5 rounded-full bg-red-500/15 px-4 py-2 text-xs font-bold text-red-300 ring-1 ring-red-400/40 hover:bg-red-500/25">
            <Trash2 className="h-3.5 w-3.5" /> حذف همه کاربران
          </button>
        </div>
        </>
        )}
      </div>
    </main>
  );
}