import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { cached } from '@/lib/public-cache';

export async function GET() {
  try {
    const result = await cached('announcements', 60_000, async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) throw error;
      return { announcements: data || [] };
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '获取公告失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
