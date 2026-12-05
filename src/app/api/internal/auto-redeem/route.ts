import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/storage/database/supabase-client';
import { processRedemptionOne } from '@/lib/redemption-approve';

/**
 * 场次结束自动回兑：
 * - 由服务器 crontab 每分钟调用一次，带内部密钥
 * - 只在场次结束后的第 1~10 分钟内触发（留出补跑时间）
 * - 自动通过「截止场次结束时间」之前的待审核回兑申请
 * - 幂等：已处理的申请会被跳过，不会重复加钱
 */
const CATCH_UP_MINUTES = 10;
const MAX_PER_RUN = 200;

function beijingNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    minutes: Number(map.hour) * 60 + Number(map.minute),
  };
}

export async function POST(request: NextRequest) {
  const secret = process.env.AUTO_REDEEM_SECRET || '';
  const provided = request.headers.get('x-auto-redeem-secret') || '';
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const dryRun = request.nextUrl.searchParams.get('dryRun') === '1';
    const { date, minutes } = beijingNow();
    const admin = getSupabaseAdminClient();

    const { data: sessions, error: sessionError } = await admin
      .from('grab_sessions')
      .select('id, name, start_time, end_time, is_active')
      .eq('is_active', true);
    if (sessionError) {
      return NextResponse.json({ error: `查询场次失败: ${sessionError.message}` }, { status: 500 });
    }

    let triggeredSessions: string[] = [];
    let cutoffMs = 0;
    for (const session of sessions || []) {
      const end = String(session.end_time || '');
      const match = /^(\d{1,2}):(\d{2})/.exec(end);
      if (!match) continue;
      const endMinutes = Number(match[1]) * 60 + Number(match[2]);
      // 场次结束后的第 1 分钟到第 10 分钟之间触发（含补跑）
      if (minutes < endMinutes + 1 || minutes > endMinutes + CATCH_UP_MINUTES) continue;
      triggeredSessions.push(session.name || String(session.id));
      // 截止时间 = 场次结束 + 1 分钟（北京时间）
      const sessionCutoff = new Date(`${date}T00:00:00+08:00`).getTime() + (endMinutes + 1) * 60 * 1000;
      cutoffMs = Math.max(cutoffMs, sessionCutoff);
    }

    if (!triggeredSessions.length) {
      return NextResponse.json({ triggered: false, date, minutes });
    }

    const cutoffIso = new Date(cutoffMs).toISOString();
    const { data: pending, error: pendingError } = await admin
      .from('redemption_requests')
      .select('id, created_at')
      .eq('status', 'pending')
      .lte('created_at', cutoffIso)
      .order('created_at', { ascending: true })
      .limit(MAX_PER_RUN);
    if (pendingError) {
      return NextResponse.json({ error: `查询待审核回兑失败: ${pendingError.message}` }, { status: 500 });
    }

    if (dryRun) {
      return NextResponse.json({
        triggered: true,
        dryRun: true,
        sessions: triggeredSessions,
        cutoff: cutoffIso,
        pending: (pending || []).length,
        ids: (pending || []).map((r) => r.id),
      });
    }

    let processed = 0;
    let skipped = 0;
    const errors: string[] = [];
    for (const item of pending || []) {
      const outcome = await processRedemptionOne(
        admin,
        item.id,
        'approve',
        '系统自动审核：场次结束自动回兑',
      );
      if (!outcome.ok) {
        errors.push(`${item.id}: ${outcome.error}`);
        continue;
      }
      if (outcome.alreadyProcessed) skipped += 1;
      else processed += 1;
    }

    console.log(
      `[auto-redeem] date=${date} sessions=${triggeredSessions.join('/')} cutoff=${cutoffIso} pending=${(pending || []).length} processed=${processed} skipped=${skipped} errors=${errors.length}`,
    );

    return NextResponse.json({
      triggered: true,
      sessions: triggeredSessions,
      cutoff: cutoffIso,
      pending: (pending || []).length,
      processed,
      skipped,
      errors: errors.length ? errors : undefined,
    });
  } catch (error) {
    console.error('[auto-redeem] 执行失败:', error);
    return NextResponse.json({ error: '自动回兑执行失败' }, { status: 500 });
  }
}
