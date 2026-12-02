import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { cached } from '@/lib/public-cache';

export async function GET() {
  try {
    const result = await cached('sessions', 60_000, async () => {
      const client = getSupabaseClient();
      const { data: sessions, error } = await client
        .from('grab_sessions')
        .select('*')
        .eq('is_active', true)
        .order('start_time', { ascending: true });

      if (error) throw new Error(`查询场次失败: ${error.message}`);
      return { sessions: sessions || [] };
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '查询场次失败';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
