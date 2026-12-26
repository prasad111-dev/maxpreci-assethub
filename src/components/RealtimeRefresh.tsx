"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Subscribes to the server-sent change stream and refreshes server components
 * whenever the database changes. Falls back to polling if SSE is unavailable.
 */
export default function RealtimeRefresh() {
  const router = useRouter();
  const lastRefresh = useRef(0);

  useEffect(() => {
    let disposed = false;
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let reconnect: ReturnType<typeof setTimeout> | null = null;

    const refresh = () => {
      const now = Date.now();
      if (now - lastRefresh.current < 400) return;
      lastRefresh.current = now;
      router.refresh();
    };

    const startPolling = () => {
      if (poll) return;
      poll = setInterval(refresh, 8000);
    };
    const stopPolling = () => {
      if (poll) {
        clearInterval(poll);
        poll = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      try {
        es = new EventSource("/api/events");
        es.onopen = () => stopPolling();
        es.onmessage = (ev) => {
          if (ev.data === "update") refresh();
        };
        es.onerror = () => {
          startPolling();
          es?.close();
          es = null;
          if (!disposed) reconnect = setTimeout(connect, 5000);
        };
      } catch {
        startPolling();
        reconnect = setTimeout(connect, 10000);
      }
    };

    connect();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      disposed = true;
      es?.close();
      stopPolling();
      if (reconnect) clearTimeout(reconnect);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  return null;
}
