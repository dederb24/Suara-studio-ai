import type { TtsPayload } from "@/lib/gemini/client";

export interface Job {
  key: string;
  endpoint: "generate" | "multi-dialog";
  body: TtsPayload;
}

/** Model sengaja tidak ikut: ganti model karena kuota habis tidak membuang audio yang sudah jadi. */
export const jobKey = (b: TtsPayload) => JSON.stringify([b.text, b.voice, b.style, b.language]);

export const makeJob = (endpoint: Job["endpoint"], body: TtsPayload): Job => ({ key: jobKey(body), endpoint, body });

/** Kuota harian Gemini pulih tengah malam waktu Pasifik; kembalikan jamnya dalam waktu perangkat. */
export function quotaResetTime(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const minutesLeft = 24 * 60 - (get("hour") * 60 + get("minute"));
  return new Date(now.getTime() + minutesLeft * 60_000).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}
