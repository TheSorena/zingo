import { NextRequest, NextResponse } from 'next/server';
import { clearNotice, getNotice, setNotice } from '../../../../lib/users';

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
    const notice = await getNotice();
    return NextResponse.json({ notice });
  } catch (error) {
    console.error('admin notice error:', error);
    return NextResponse.json({ error: 'خطا در دریافت' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return unauthorized();
  try {
    const body = await request.json().catch(() => null);
    const text = body?.text;
    const days = Number(body?.days ?? 7);
    if (typeof text !== 'string' || !text.trim()) {
      return NextResponse.json({ error: 'متن اطلاعیه لازم است' }, { status: 400 });
    }
    const notice = await setNotice(text, days);
    if (!notice) {
      return NextResponse.json({ error: 'ذخیره نشد' }, { status: 503 });
    }
    return NextResponse.json({ notice });
  } catch (error) {
    console.error('admin notice post error:', error);
    return NextResponse.json({ error: 'خطا در ذخیره‌سازی' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await requireAdmin(request))) return unauthorized();
  try {
    await clearNotice();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('admin notice delete error:', error);
    return NextResponse.json({ error: 'خطا در حذف' }, { status: 500 });
  }
}
