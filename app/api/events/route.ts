import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getRealtimeRevision } from "@/lib/asset-logic";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-Sent Events stream. Emits "update" whenever the database change token
 * moves so any open client refreshes its server-rendered data immediately.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const cleanup = () => {
    closed = true;
    if (tickTimer) clearInterval(tickTimer);
    if (heartbeat) clearInterval(heartbeat);
    tickTimer = null;
    heartbeat = null;
  };

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: string) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`));
      };
      let last = "";
      send("ready", "connected");

      getRealtimeRevision()
        .then((rev) => {
          last = rev;
        })
        .catch(() => {});

      tickTimer = setInterval(async () => {
        if (closed) return;
        try {
          const rev = await getRealtimeRevision();
          if (last === "") {
            last = rev;
            return;
          }
          if (rev !== last) {
            last = rev;
            send("message", "update");
          }
        } catch {
          // Ignore transient DB failures; the next tick retries.
        }
      }, 2000);

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          cleanup();
        }
      }, 15000);

      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
