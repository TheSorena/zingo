import { NextRequest, NextResponse } from 'next/server';
import { banUser, deleteAllUsers, deleteUser, getSignupsToday, getUserCount, listUsers, resetUserPassword, setUserVip, unbanUser, warnUser } from '../../../../lib/users';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { verifyAdminToken, adminCookieName } from '../../../../lib/admin';
async function requireAdmin(request: NextRequest) {
  return verifyAdminToken(request.cookies.get(adminCookieName)?.value);
}
const unauthorized = () => NextResponse.json({ error: 'دسترسی غیرمجاز' }, { status: 401 });


// NOTE: protected by middleware (admin cookie) for all non-OPTIONS methods.

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return unauthorized();
  try {
    const [users, counted, signupsToday] = await Promise.all([
      listUsers(200),
      getUserCount(),
      getSignupsToday(),
    ]);
    const vip = users.filter((u) => u.vip).length;
    // counter started after launch — fall back to list length for older installs
    return NextResponse.json({ users, total: counted || users.length, vip, signupsToday });
  } catch (error) {
    console.error('admin users error:', error);
    return NextResponse.json({ error: 'خطا در دریافت کاربران' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return unauthorized();
  try {
    const body = await request.json().catch(() => null);
    const id = body?.id;
    const action = body?.action;
    if (typeof id === 'string' && id && (action === 'warn' || action === 'ban' || action === 'unban' || action === 'reset-password')) {
      let user = null;
      if (action === 'warn') {
        const text = typeof body?.text === 'string' ? body.text.trim() : '';
        if (!text) return NextResponse.json({ error: 'متن اخطار لازم است' }, { status: 400 });
        user = await warnUser(id, text);
      } else if (action === 'ban') {
        const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
        const days = body?.days === null || body?.days === 'permanent' ? null : Number(body?.days);
        if (days !== null && (!Number.isFinite(days) || days < 1)) {
          return NextResponse.json({ error: 'مدت محدودیت نامعتبر است' }, { status: 400 });
        }
        user = await banUser(id, days, reason);
      } else if (action === 'reset-password') {
        const temp = typeof body?.tempPassword === 'string' ? body.tempPassword : undefined;
        const result = await resetUserPassword(id, temp);
        if ('error' in result) {
          const status = result.error.includes('یافت نشد') ? 404 : 400;
          return NextResponse.json({ error: result.error }, { status });
        }
        // رمز موقت فقط همین یک بار به ادمین برگردانده می‌شود؛ جایی ذخیره نمی‌شود
        return NextResponse.json({ user: result.user, tempPassword: result.tempPassword });
      } else {
        user = await unbanUser(id);
      }
      if (!user) return NextResponse.json({ error: 'کاربر یافت نشد' }, { status: 404 });
      return NextResponse.json({ user });
    }
    const vip = body?.vip;
    if (typeof id !== 'string' || !id || typeof vip !== 'boolean') {
      return NextResponse.json({ error: 'شناسه و وضعیت لازم است' }, { status: 400 });
    }
    const user = await setUserVip(id, vip);
    if (!user) {
      return NextResponse.json({ error: 'کاربر یافت نشد' }, { status: 404 });
    }
    return NextResponse.json({ user });
  } catch (error) {
    console.error('admin set-vip error:', error);
    return NextResponse.json({ error: 'خطا در به‌روزرسانی' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await requireAdmin(request))) return unauthorized();
  try {
    const params = new URL(request.url).searchParams;
    if (params.get('all') === '1') {
      if (params.get('confirm') !== 'DELETE_ALL_USERS') {
        return NextResponse.json({ error: 'تأیید حذف همه کاربران لازم است' }, { status: 400 });
      }
      const deleted = await deleteAllUsers();
      return NextResponse.json({ ok: true, deleted });
    }
    const id = params.get('id');
    if (!id) return NextResponse.json({ error: 'شناسه کاربر لازم است' }, { status: 400 });
    const ok = await deleteUser(id);
    if (!ok) return NextResponse.json({ error: 'کاربر یافت نشد' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('admin delete-user error:', error);
    return NextResponse.json({ error: 'خطا در حذف کاربر' }, { status: 500 });
  }
}
