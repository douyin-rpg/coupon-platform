import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function POST(request: NextRequest) {
  try {
    const userId = await verifyAuth(request);
    if (userId) {
      const client = getSupabaseClient();
      await client
        .from('users')
        .update({ is_online: false })
        .eq('id', userId);
    }
  } catch {
    // Ignore errors on logout
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set('auth_token', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
  return response;
}
