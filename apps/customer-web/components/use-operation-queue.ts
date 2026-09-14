"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { operationCall, OperationError } from "../lib/operations-client";
type Pending = {
  operation: string;
  body: Record<string, unknown>;
  saved_at: number;
  review: boolean;
};
export function useOperationQueue(
  identity: string,
  onConfirmed: () => Promise<void>,
) {
  const [pending, setPending] = useState<Pending | null>(null),
    [error, setError] = useState(0),
    [sending, setSending] = useState(false);
  const inFlight = useRef(false),
    refresh = useRef(onConfirmed),
    current = useRef<Pending | null>(null);
  refresh.current = onConfirmed;
  const storageKey = `hall-action:${identity}`;
  const persist = useCallback(
    (p: Pending | null) => {
      current.current = p;
      setPending(p);
      try {
        if (p) sessionStorage.setItem(storageKey, JSON.stringify(p));
        else sessionStorage.removeItem(storageKey);
      } catch {}
    },
    [storageKey],
  );
  useEffect(() => {
    current.current = null;
    setPending(null);
    setError(0);
    if (!identity) return;
    try {
      const value = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (
        value &&
        Date.now() - value.saved_at < 86400000 &&
        typeof value.body?.key === "string"
      )
        persist(value);
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey, identity, persist]);
  const flush = useCallback(async () => {
    if (
      !identity ||
      inFlight.current ||
      !navigator.onLine ||
      !current.current ||
      current.current.review
    )
      return;
    inFlight.current = true;
    setSending(true);
    const send = async () => {
      const p = current.current;
      if (!p) return;
      try {
        await operationCall(p.operation, p.body);
        persist(null);
        setError(0);
        await refresh.current();
      } catch (e) {
        const code = e instanceof OperationError ? e.status : 503;
        setError(code);
        if (code < 500) persist({ ...p, review: true });
      }
    };
    try {
      if (navigator.locks) await navigator.locks.request(storageKey, send);
      else await send();
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }, [identity, persist, storageKey]);
  useEffect(() => {
    const timer = setInterval(() => void flush(), 5000);
    window.addEventListener("online", flush);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", flush);
    };
  }, [flush]);
  const enqueue = async (operation: string, body: Record<string, unknown>) => {
    if (!identity || current.current) return;
    persist({
      operation,
      body: { ...body, key: crypto.randomUUID() },
      saved_at: Date.now(),
      review: false,
    });
    setError(0);
    await flush();
  };
  return {
    pending,
    error,
    sending,
    enqueue,
    discard: () => {
      persist(null);
      setError(0);
      void refresh.current();
    },
    retry: () => {
      if (current.current) {
        persist({ ...current.current, review: false });
        void flush();
      }
    },
  };
}
