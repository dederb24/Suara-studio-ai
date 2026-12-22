"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useGeneration() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  const run = useCallback(async (task: (signal: AbortSignal, setStatus: (m: string) => void) => Promise<void>) => {
    if (controller.current) return;
    const c = new AbortController();
    controller.current = c;
    setError("");
    setStatus("Memvalidasi input…");
    try {
      await task(c.signal, setStatus);
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : "Gagal membuat audio.");
    } finally {
      controller.current = null;
      setStatus("");
    }
  }, []);

  const cancel = useCallback(() => controller.current?.abort(), []);
  useEffect(() => cancel, [cancel]);
  return { status, error, busy: !!status, run, cancel, clearError: () => setError("") };
}
