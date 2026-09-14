"use client";
import { useEffect } from "react";
import { operationCall } from "../lib/operations-client";
/** Only ordinary operational roles can renew; server enforces a 30-minute idle and 8-hour absolute limit. */
export function useServiceSession(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void operationCall("renew").catch(() => {});
    }, 10 * 60000);
    return () => clearInterval(timer);
  }, [enabled]);
}
