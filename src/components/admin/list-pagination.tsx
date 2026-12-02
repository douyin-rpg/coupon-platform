'use client';

/** 后台列表分页条：首页 / 上一页 / 页码 / 下一页 / 末页，每页固定条数 */
export default function AdminListPagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  const windowSize = 7;
  let start = Math.max(1, page - Math.floor(windowSize / 2));
  const end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const pages: number[] = [];
  for (let i = start; i <= end; i += 1) pages.push(i);

  const btnClass = 'dq-btn dq-btn-sm dq-btn-outline !h-8 !min-w-8 !px-2';
  const activeClass = 'dq-btn dq-btn-sm dq-btn-primary !h-8 !min-w-8 !px-2';

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-3">
      <p className="text-xs text-[var(--ink-4)]">
        共 <span className="font-medium text-[var(--ink-2)]">{total}</span> 条 · 每页 {pageSize} 条 · 第 {page}/{totalPages} 页
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={btnClass} disabled={page <= 1} onClick={() => onPageChange(1)}>首页</button>
        <button type="button" className={btnClass} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>上一页</button>
        {start > 1 && <span className="px-0.5 text-xs text-[var(--ink-4)]">…</span>}
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            className={p === page ? activeClass : btnClass}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        ))}
        {end < totalPages && <span className="px-0.5 text-xs text-[var(--ink-4)]">…</span>}
        <button type="button" className={btnClass} disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>下一页</button>
        <button type="button" className={btnClass} disabled={page >= totalPages} onClick={() => onPageChange(totalPages)}>末页</button>
      </div>
    </div>
  );
}
