import { NextRequest, NextResponse } from 'next/server';
import {
  getUserById,
  setDisplayName,
  setUserColor,
  validateDisplayName,
  userCookieName,
  verifySessionToken,
} from '../../../../lib/users';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(userCookieName)?.value;
    const id = await verifySessionToken(token);
    if (!id) return NextResponse.json({ user: null });
    const user = await getUserById(id);
    return NextResponse.json({ user });
  } catch (error) {
    console.error('me error:', error);
    return NextResponse.json({ user: null });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const token = request.cookies.get(userCookieName)?.value;
    const id = await verifySessionToken(token);
    if (!id) {
      return NextResponse.json({ error: 'وارد نشده‌اید' }, { status: 401 });
    }
    const body = await request.json().catch(() => null);
    let user = await getUserById(id);
    if (body?.displayName !== undefined) {
      const dnErr = validateDisplayName(body.displayName) ||
        (!String(body.displayName).trim() ? 'نام نمایشی لازم است' : null);
      if (dnErr) return NextResponse.json({ error: dnErr }, { status: 400 });
      user = await setDisplayName(id, String(body.displayName));
    }
    if (body?.color !== undefined) {
      const color = Number(body.color);
      if (!Number.isFinite(color)) {
        return NextResponse.json({ error: 'رنگ نامعتبر است' }, { status: 400 });
      }
      user = await setUserColor(id, color);
    }
    if (!user) {
      return NextResponse.json({ error: 'کاربر یافت نشد' }, { status: 404 });
    }
    return NextResponse.json({ user });
  } catch (error) {
    console.error('me update error:', error);
    return NextResponse.json({ error: 'خطا در به‌روزرسانی' }, { status: 500 });
  }
}
