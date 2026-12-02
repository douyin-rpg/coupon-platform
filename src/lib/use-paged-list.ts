'use client';

import { useMemo, useState } from 'react';

export interface PagedSortOption<T> {
  key: string;
  label: string;
  /** 排序取值函数 */
  value: (item: T) => string | number;
  /** 默认排序方向 */
  direction?: 'asc' | 'desc';
}

export interface PagedListResult<T> {
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  total: number;
  totalPages: number;
  paged: T[];
  sortKey: string;
  setSortKey: (key: string) => void;
  sortOptions: PagedSortOption<T>[];
}

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * 后台列表通用分页 + 排序 Hook：
 * - 默认每页 50 条
 * - 默认按 created_at 最新优先
 * - 排序在前端对已加载数据执行（后台接口本身仍按最新返回）
 */
export function usePagedList<T>(
  items: T[],
  options: {
    pageSize?: number;
    sorts?: PagedSortOption<T>[];
    defaultSort?: string;
  } = {},
): PagedListResult<T> {
  const pageSize = options.pageSize ?? 50;
  const sorts = options.sorts ?? [];
  const defaultSort = options.defaultSort ?? sorts[0]?.key ?? '';
  const [page, setPage] = useState(1);
  const [sortKey, setSortKeyState] = useState(defaultSort);

  const sorted = useMemo(() => {
    const sort = sorts.find((s) => s.key === sortKey);
    if (!sort) return items;
    const direction = sort.direction ?? 'desc';
    const list = [...items];
    list.sort((a, b) => {
      const result = compareValues(sort.value(a), sort.value(b));
      return direction === 'asc' ? result : -result;
    });
    return list;
  }, [items, sortKey, sorts]);

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const setSortKey = (key: string) => {
    setSortKeyState(key);
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    pageSize,
    total,
    totalPages,
    paged,
    sortKey,
    setSortKey,
    sortOptions: sorts,
  };
}
