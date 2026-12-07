"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type PollingState<T> = {
  url: string | null;
  data: T | null;
  error: string | null;
  loading: boolean;
};

/**
 * Fetches `url` immediately and polls on `intervalMs` while the tab is visible.
 * Cancels in-flight requests on tab hide, URL change, or unmount to avoid stale updates.
 */
export function useVisiblePolling<T>(url: string | null, intervalMs = 30_000) {
  const [result, setResult] = useState<PollingState<T>>({
    url,
    data: null,
    error: null,
    loading: true,
  });
  const [refreshing, setRefreshing] = useState(false);

  const controller = useRef<AbortController | null>(null);
  const version = useRef(0);

  const cancelPending = useCallback(() => {
    version.current++;
    controller.current?.abort();
    setRefreshing(false);
  }, []);

  const runRefresh = useCallback(
    async (manual = false) => {
      if (!url || document.visibilityState !== "visible") return;

      const requestVersion = ++version.current;
      controller.current?.abort();

      const pending = new AbortController();
      controller.current = pending;
      if (manual) setRefreshing(true);

      try {
        const response = await fetch(url, { cache: "no-store", signal: pending.signal });
        if (!response.ok) throw new Error("Unable to refresh.");

        const data = (await response.json()) as T;

        if (!pending.signal.aborted && requestVersion === version.current) {
          setResult({ url, data, error: null, loading: false });
        }
      } catch (cause) {
        if (!pending.signal.aborted && requestVersion === version.current) {
          setResult((previous) => ({
            url,
            data: previous.url === url ? previous.data : null,
            error: cause instanceof Error ? cause.message : "Unable to refresh.",
            loading: false,
          }));
        }
      } finally {
        if (controller.current === pending) {
          controller.current = null;
          setRefreshing(false);
        }
      }
    },
    [url]
  );

  const refresh = useCallback(() => runRefresh(true), [runRefresh]);

  useEffect(() => {
    if (!url) return;

    const initial = window.setTimeout(() => void runRefresh(false), 0);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void runRefresh(false);
      } else {
        cancelPending();
      }
    };

    const onFocus = () => {
      void runRefresh(false);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => void runRefresh(false), intervalMs);

    return () => {
      cancelPending();
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [url, intervalMs, runRefresh, cancelPending]);

  // Hide data from the previous URL while its replacement loads.
  return {
    data: result.url === url ? result.data : null,
    error: result.url === url ? result.error : null,
    loading: Boolean(url && (result.url !== url || result.loading)),
    refreshing,
    refresh,
  };
}
