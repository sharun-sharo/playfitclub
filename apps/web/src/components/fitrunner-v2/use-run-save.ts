"use client";

import { useEffect, useRef } from "react";
import type { WorkoutEventDraft } from "@/lib/fitrunner-v2/workout";

/**
 * Saves one Fit Run workout per run for signed-in players, on the demo clock or paid.
 * Only gameplay events (movement, obstacle outcomes) go to the server. Score, XP,
 * calories and the demo flag are computed server-side. Guests (401) are skipped silently.
 * No camera frames, pose landmarks, or video ever leave the browser.
 */
const JSON_HEADERS = { "content-type": "application/json" };

function post(url: string, body: unknown, keepalive = false) {
  return fetch(url, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body), keepalive });
}

export function useRunSave(runId: number, enabled: boolean) {
  const queue = useRef<WorkoutEventDraft[]>([]);
  const workoutId = useRef<string | null>(null);
  const startedRun = useRef<number | null>(null);
  const guest = useRef(false);
  const completed = useRef(false);
  const pausedRef = useRef(false);
  const startPromise = useRef<Promise<void>>(Promise.resolve());
  const flushing = useRef<Promise<void>>(Promise.resolve());

  function flushOnce() {
    const id = workoutId.current;
    if (!id || queue.current.length === 0) return Promise.resolve();
    const batch = queue.current.splice(0, 80);
    return post(`/api/fitrunner-v2/workouts/${id}/events`, { events: batch })
      .then((response) => {
        if (!response.ok) queue.current.unshift(...batch);
      })
      .catch(() => {
        queue.current.unshift(...batch);
      });
  }

  function flush() {
    flushing.current = flushing.current.then(flushOnce);
    return flushing.current;
  }

  function begin() {
    if (startedRun.current === runId || guest.current) return;
    startedRun.current = runId;
    completed.current = false;
    pausedRef.current = false;
    workoutId.current = null;
    queue.current = [];
    startPromise.current = post("/api/fitrunner-v2/workouts", {})
      .then(async (response) => {
        if (response.status === 401) {
          guest.current = true;
          queue.current = [];
          return;
        }
        if (!response.ok) return;
        const body = (await response.json().catch(() => null)) as { id?: string } | null;
        if (body?.id && startedRun.current === runId) workoutId.current = body.id;
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    if (!enabled) return;
    begin();
    const timer = window.setInterval(() => void flush(), 4000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, runId]);

  /** Best-effort close when the player leaves mid-run. The server completes idempotently. */
  useEffect(() => {
    const leave = () => {
      const id = workoutId.current;
      if (!id || completed.current) return;
      completed.current = true;
      const batch = queue.current.splice(0, queue.current.length);
      if (batch.length > 0) void post(`/api/fitrunner-v2/workouts/${id}/events`, { events: batch }, true).catch(() => undefined);
      void post(`/api/fitrunner-v2/workouts/${id}`, { action: "complete" }, true).catch(() => undefined);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  return {
    pushEvent(event: WorkoutEventDraft) {
      if (guest.current || completed.current) return;
      queue.current.push(event);
    },
    async setPaused(next: boolean) {
      if (pausedRef.current === next) return;
      pausedRef.current = next;
      await startPromise.current;
      const id = workoutId.current;
      if (!id || completed.current) return;
      await flush();
      await post(`/api/fitrunner-v2/workouts/${id}`, { action: next ? "pause" : "resume" }).catch(() => undefined);
    },
    /** Run over (game over, demo time up, or exit). Safe to call more than once. */
    async complete() {
      if (completed.current) return;
      completed.current = true;
      await startPromise.current;
      const id = workoutId.current;
      if (!id) return;
      for (let pass = 0; pass < 20 && queue.current.length > 0; pass += 1) await flush();
      await post(`/api/fitrunner-v2/workouts/${id}`, { action: "complete" }).catch(() => undefined);
    },
  };
}
