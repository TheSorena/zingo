import { NextRequest, NextResponse } from 'next/server';
import { getUserCount, listUsers } from '../../../../lib/users';
import { countComments } from '../../../../lib/comments';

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
    const [userTotal, users, commentTotal] = await Promise.all([
      getUserCount(),
      listUsers(500),
      countComments(),
    ]);
    const vipTotal = users.filter((u) => u.vip).length;
    return NextResponse.json({
      users: userTotal || users.length,
      vip: vipTotal,
      comments: commentTotal,
    });
  } catch (error) {
    console.error('admin stats error:', error);
    return NextResponse.json({ error: 'خطا در دریافت آمار' }, { status: 500 });
  }
}
