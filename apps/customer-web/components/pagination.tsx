"use client";
import { useEffect, useState, type ReactNode } from "react";
import { staffCall } from "../lib/menu-types";
import styles from "./pagination.module.css";

export const PAGE_SIZE = 24;

export function usePage(scope: string, size = PAGE_SIZE) {
  const [selection, setSelection] = useState({ scope, page: 1 });
  if (selection.scope !== scope) setSelection({ scope, page: 1 });
  const page = selection.scope === scope ? selection.page : 1;
  return { page, offset: (page - 1) * size, size,
    setPage: (next: number) => setSelection({ scope, page: Math.max(1, next) }) };
}

export function Pagination({ page, size = PAGE_SIZE, total, hasNext, onChange, ar = false, disabled = false, label }: {
  page: number; size?: number; total?: number; hasNext?: boolean;
  onChange: (page: number) => void; ar?: boolean; disabled?: boolean; label?: string;
}) {
  const pages = total === undefined ? undefined : Math.max(1, Math.ceil(total / size));
  const next = pages === undefined ? !!hasNext : page < pages;
  return <nav className={styles.pagination} aria-label={label || (ar ? "صفحات النتائج" : "Results pagination")}>
    <p aria-live="polite" aria-atomic="true">
      {ar ? `الصفحة ${page}${pages ? ` من ${pages}` : ""}` : `Page ${page}${pages ? ` of ${pages}` : ""}`}
      {total !== undefined && <span>{ar ? ` · ${total ? (page - 1) * size + 1 : 0}–${Math.min(page * size, total)} من ${total}` : ` · ${total ? (page - 1) * size + 1 : 0}–${Math.min(page * size, total)} of ${total}`}</span>}
    </p>
    <div>
      <button type="button" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>{ar ? "السابق" : "Previous"}</button>
      <button type="button" disabled={disabled || !next} onClick={() => onChange(page + 1)}>{ar ? "التالي" : "Next"}</button>
    </div>
  </nav>;
}

export function PaginatedList<T>({ items = [], render, ar = false, size = PAGE_SIZE, tableColumns, resetKey = "" }: {
  items?: T[]; render: (item: T, index: number) => ReactNode; ar?: boolean; size?: number; tableColumns?: number; resetKey?: string;
}) {
  const paging = usePage(resetKey, size);
  const page = Math.min(paging.page, Math.max(1, Math.ceil(items.length / size)));
  if (page !== paging.page) paging.setPage(page);
  const controls = <Pagination page={page} size={size} total={items.length} ar={ar} onChange={paging.setPage} />;
  return <>
    {items.slice((page - 1) * size, page * size).map((item, index) => render(item, (page - 1) * size + index))}
    {tableColumns ? <tr><td colSpan={tableColumns}>{controls}</td></tr> : controls}
  </>;
}

export function useCursorPages(scope: string) {
  const [state, setState] = useState<{ scope: string; cursors: (string | null)[] }>({ scope, cursors: [null] });
  if (state.scope !== scope) setState({ scope, cursors: [null] });
  const cursors = state.scope === scope ? state.cursors : [null];
  return { page: cursors.length, cursor: cursors[cursors.length - 1],
    change: (page: number, next: string | null) => setState({ scope, cursors: page < cursors.length ? cursors.slice(0, page) : next ? [...cursors, next] : cursors }) };
}

export function RemoteList<T>({ operation, scope, field, refreshKey, render, ar = false }: {
  operation: string; scope: Record<string, unknown>; field: string; refreshKey?: unknown;
  render: (item: T, index: number) => ReactNode; ar?: boolean;
}) {
  const key = JSON.stringify({ operation, scope, field });
  const paging = usePage(key);
  const [data, setData] = useState<{ key: string; page: number; items: T[]; total: number } | null>(null);
  const [error, setError] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setError(false);
    if (scope.venue_id === "") return;
    void staffCall(operation, { ...scope, limit: paging.size, offset: paging.offset }).then(result => {
      if (!current) return;
      const total = result.pagination[field]?.total ?? result.pagination.total;
      if (paging.page > 1 && paging.offset >= total) { paging.setPage(Math.max(1, Math.ceil(total / paging.size))); return; }
      setData({ key, page: paging.page, items: result[field], total });
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [key, paging.page, refreshKey, retry]);
  if (error) return <div role="alert">{ar ? "تعذر تحميل النتائج." : "Could not load results."} <button type="button" onClick={() => setRetry(retry + 1)}>{ar ? "إعادة المحاولة" : "Retry"}</button></div>;
  if (!data || data.key !== key || data.page !== paging.page) return <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>;
  return <>{data.items.map(render)}<Pagination page={paging.page} total={data.total} onChange={paging.setPage} ar={ar} /></>;
}
