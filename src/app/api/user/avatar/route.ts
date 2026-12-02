import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth';
import {
  getUserAvatar,
  setUserAvatar,
  clearUserAvatar,
  uploadAvatarFile,
} from '@/lib/user-avatar';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// GET /api/user/avatar - 当前头像
export async function GET(request: NextRequest) {
  const userId = await verifyAuth(request);
  if (!userId) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const avatar = await getUserAvatar(userId);
  return NextResponse.json({ avatar, defaultAvatar: '/images/default-avatar.svg' });
}

// POST /api/user/avatar - 上传/更换头像
export async function POST(request: NextRequest) {
  const userId = await verifyAuth(request);
  if (!userId) return NextResponse.json({ error: '未登录' }, { status: 401 });

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: '请选择图片' }, { status: 400 });
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ error: '仅支持 JPG / PNG / WEBP 格式' }, { status: 400 });
    }
    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json({ error: '头像不能超过 2MB' }, { status: 400 });
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      return NextResponse.json({ error: '不支持的文件格式' }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const url = await uploadAvatarFile(userId, buffer, file.type, ext);
    const saved = await setUserAvatar(userId, url);
    if (!saved) return NextResponse.json({ error: '头像保存失败，请重试' }, { status: 500 });
    return NextResponse.json({ success: true, avatar: url });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '上传失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/user/avatar - 恢复默认头像
export async function DELETE(request: NextRequest) {
  const userId = await verifyAuth(request);
  if (!userId) return NextResponse.json({ error: '未登录' }, { status: 401 });
  await clearUserAvatar(userId);
  return NextResponse.json({ success: true, avatar: null });
}
