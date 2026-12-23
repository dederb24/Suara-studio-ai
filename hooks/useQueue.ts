"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { quotaResetTime, type Job } from "@/lib/audio/queue";
import { cloudSegments, downloadSegment, uploadSegment } from "@/lib/cloud/client";
import { requestSpeech, TtsError } from "@/lib/gemini/client";
import { deleteSegment, getSegment, putSegment, segmentKeys } from "@/lib/storage/db";

/** Jarak antar permintaan agar tidak melewati sekitar 10 permintaan per menit. */
const INTERVAL = 6500;

export type SegmentState = "pending" | "processing" | "completed" | "failed" | "rate_limited" | "waiting_quota";
export const STATE_LABEL: Record<SegmentState, string> = {
  pending: "Menunggu", processing: "Diproses", completed: "Selesai", failed: "Gagal",
  rate_limited: "Kena batas laju", waiting_quota: "Menunggu kuota",
};
/** Kesalahan yang hanya mengenai satu segmen: lewati, lanjutkan yang lain. */
const PER_SEGMENT = new Set(["rejected", "empty", "too_long", "format", "validation"]);

export function useQueue() {
  const [done, setDone] = useState(new Set<string>());
  const [states, setStates] = useState<Record<string, SegmentState>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pausing, setPausing] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const paused = useRef(false);
  const lastRequest = useRef(0);
  const memory = useRef(new Map<string, Int16Array>());

  const cloud = useRef({ enabled: false, keys: new Set<string>(), skip: new Set<string>() });
  const cloudReady = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const add = (keys: string[]) => setDone((d) => new Set([...d, ...keys]));
    segmentKeys().then(add).catch(() => {});
    cloudReady.current = cloudSegments().then(({ enabled, keys }) => {
      cloud.current.enabled = enabled;
      cloud.current.keys = new Set(keys);
      add(keys.filter((k) => !cloud.current.skip.has(k)));
    }).catch(() => setError("Daftar audio cloud tidak bisa dimuat. Muat ulang halaman agar kuota tidak terpakai dua kali."));
    return () => controller.current?.abort();
  }, []);

  /** Urutan: memori, perangkat ini, lalu cloud. */
  const fetchStored = useCallback(async (key: string) => {
    const local = memory.current.get(key) ?? (await getSegment(key).catch(() => undefined));
    if (local) return local;
    await cloudReady.current;
    const { keys, skip } = cloud.current;
    if (!keys.has(key) || skip.has(key)) return undefined;
    const pcm = await downloadSegment(key);
    if (pcm) {
      memory.current.set(key, pcm);
      await putSegment(key, pcm).catch(() => {});
    }
    return pcm;
  }, []);
  const load = useCallback((key: string) => fetchStored(key).catch(() => undefined), [fetchStored]);

  const upload = useCallback(async (key: string, pcm: Int16Array) => {
    await uploadSegment(key, pcm);
    cloud.current.keys.add(key);
    cloud.current.skip.delete(key);
  }, []);

  /** Unggah audio di perangkat ini yang belum ada di cloud. */
  const sync = useCallback(async (keys: string[]) => {
    await cloudReady.current;
    cloud.current.enabled = true;
    let count = 0;
    for (const key of new Set(keys)) {
      if (cloud.current.keys.has(key)) continue;
      const pcm = memory.current.get(key) ?? (await getSegment(key).catch(() => undefined));
      if (!pcm) continue;
      await upload(key, pcm);
      count++;
    }
    return count;
  }, [upload]);

  const forget = useCallback(async (keys: string[]) => {
    for (const key of keys) {
      memory.current.delete(key);
      // Versi cloud tidak dipakai lagi, tetapi baru ditimpa setelah penggantinya berhasil.
      cloud.current.skip.add(key);
      await deleteSegment(key).catch(() => {});
    }
    setDone((d) => new Set([...d].filter((k) => !keys.includes(k))));
  }, []);

  /** Mengembalikan audio semua job, atau null bila dijeda, dibatalkan, atau ada yang gagal. */
  const run = useCallback(async (jobs: Job[]): Promise<Int16Array[] | null> => {
    if (controller.current) return null;
    const c = new AbortController();
    controller.current = c;
    paused.current = false;
    setPausing(false);
    setError("");
    setStates({});
    setStatus("Memeriksa checkpoint…");
    const mark = (key: string, state: SegmentState) => setStates((s) => ({ ...s, [key]: state }));
    const results: Int16Array[] = [];
    let failed = "";
    let current = "";
    try {
      await cloudReady.current;
      for (const [i, job] of jobs.entries()) {
        let pcm = await fetchStored(job.key);
        if (!pcm) {
          while (!paused.current && Date.now() - lastRequest.current < INTERVAL) {
            setStatus(`Memberi jeda agar tidak kena batas, segmen ${i + 1} dari ${jobs.length}…`);
            await new Promise((r) => setTimeout(r, 250));
            c.signal.throwIfAborted();
          }
          if (paused.current) return null;
          c.signal.throwIfAborted();
          current = job.key;
          mark(job.key, "processing");
          setStatus(`Membuat segmen ${i + 1} dari ${jobs.length}…`);
          lastRequest.current = Date.now();
          try {
            pcm = await requestSpeech(job.endpoint, job.body, c.signal, (message) => {
              mark(job.key, "rate_limited");
              setStatus(message);
            });
          } catch (e) {
            if (e instanceof TtsError && PER_SEGMENT.has(e.code)) {
              mark(job.key, "failed");
              failed = e.message;
              continue;
            }
            throw e;
          }
          // Checkpoint disimpan sebelum lanjut ke segmen berikutnya.
          memory.current.set(job.key, pcm);
          await putSegment(job.key, pcm).catch(() => setError("Penyimpanan browser penuh: audio hanya bertahan sampai halaman ditutup."));
          mark(job.key, "completed");
        }
        if (cloud.current.enabled && (!cloud.current.keys.has(job.key) || cloud.current.skip.has(job.key))) {
          await upload(job.key, pcm).catch(() => setError("Audio tersimpan di perangkat ini, tetapi gagal diunggah ke cloud."));
        }
        setDone((d) => new Set(d).add(job.key));
        results.push(pcm);
      }
      if (failed) {
        setError(`Sebagian segmen gagal: ${failed} Tekan Lanjutkan untuk mencoba yang gagal saja.`);
        return null;
      }
      return results;
    } catch (e) {
      if (c.signal.aborted) return null;
      const daily = e instanceof TtsError && e.code === "quota_daily";
      if (current) mark(current, daily ? "waiting_quota" : e instanceof TtsError && e.status === 429 ? "rate_limited" : "failed");
      const message = e instanceof Error ? e.message : "Gagal membuat audio.";
      setError(`${message} Audio yang sudah jadi tetap tersimpan.${daily ? ` Lanjutkan setelah sekitar pukul ${quotaResetTime()}, atau ganti model di Settings.` : ""}`);
      return null;
    } finally {
      controller.current = null;
      setStatus("");
      setPausing(false);
    }
  }, [fetchStored, upload]);

  const pause = useCallback(() => {
    paused.current = true;
    setPausing(true);
  }, []);
  const stop = useCallback(() => controller.current?.abort(), []);

  return { done, states, status, error, busy: !!status, pausing, run, pause, stop, forget, load, sync };
}
