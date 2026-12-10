"use client";

import { useEffect, useRef } from "react";
import { maxDuelProgressBatch, onlineEndpoint, type DuelUpdate } from "./online";

export async function onlineRequest(payload: object, signal?: AbortSignal) {
  return fetch(onlineEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
    keepalive: true,
  });
}

export function useDuel(id: string | undefined, ready: boolean, position: number,
  onUpdate: (update: DuelUpdate, localStart: number | null) => void, onUnavailable: () => void) {
  const inputs = useRef({ ready, position });
  const notify = useRef<() => void>(undefined);

  useEffect(() => {
    inputs.current = { ready, position };
    notify.current?.();
  }, [ready, position]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let sending = false;
    let closed = false;
    let failures = 0;
    let confirmed = 0;

    async function poll() {
      if (sending || closed || controller.signal.aborted) return;
      sending = true;
      const sent = inputs.current;
      const position = Math.min(sent.position, confirmed + maxDuelProgressBatch);
      const before = performance.now();
      try {
        const reply = await onlineRequest({ action: "duel", id, ready: sent.ready, position }, controller.signal);
        const after = performance.now();
        if (controller.signal.aborted) return;
        if (reply.status === 401) {
          closed = true;
          window.location.reload();
          return;
        }
        if (reply.status === 404) {
          closed = true;
          onUnavailable();
          return;
        }
        if (!reply.ok) throw new Error("Duel update failed");
        const update: DuelUpdate = await reply.json();
        if (controller.signal.aborted) return;
        failures = 0;
        confirmed = update.position;
        closed = Boolean(update.cancelled || update.result);
        // Convert the shared server countdown to this browser's monotonic clock.
        onUpdate(update, update.startsInMs === null ? null : after + update.startsInMs - (after - before) / 2);
      } catch {
        if (!controller.signal.aborted && ++failures >= 10) {
          closed = true;
          onUnavailable();
        }
      } finally {
        sending = false;
        if (!closed && !controller.signal.aborted) {
          const unsent = inputs.current !== sent || (confirmed < inputs.current.position && position < inputs.current.position);
          timer = window.setTimeout(poll, unsent && failures === 0 ? 0 : failures ? 1000 : 550);
        }
      }
    }

    notify.current = () => {
      if (sending) return;
      window.clearTimeout(timer);
      void poll();
    };
    void poll();
    return () => {
      closed = true;
      controller.abort();
      window.clearTimeout(timer);
      notify.current = undefined;
    };
  }, [id, onUnavailable, onUpdate]);
}
