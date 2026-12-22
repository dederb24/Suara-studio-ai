import { bytesToPcm } from "@/lib/audio/wav";

export class TtsError extends Error {
  constructor(message: string, public code: string, public status: number, public retryAfter?: number) {
    super(message);
  }
}

export interface TtsPayload {
  text: string;
  voice: string;
  style: string;
  language: string;
  model: string;
}

const RETRYABLE = new Set([429, 502, 503, 504]);

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });

export async function requestSpeech(
  endpoint: "generate" | "multi-dialog",
  payload: TtsPayload,
  signal: AbortSignal,
  onStatus: (message: string) => void,
): Promise<Int16Array> {
  for (let attempt = 1; ; attempt++) {
    let error: TtsError;
    try {
      const res = await fetch(`/api/tts/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
      });
      if (res.ok) return bytesToPcm(await res.arrayBuffer());
      const body = await res.json().catch(() => ({}));
      error = new TtsError(body.error ?? `Server mengembalikan status ${res.status}.`, body.code ?? "error", res.status, body.retryAfter);
    } catch (e) {
      if (signal.aborted) throw e;
      error = new TtsError("Koneksi terputus. Periksa internet Anda.", "network", 503);
    }
    // Kuota harian yang habis tidak akan pulih dengan menunggu sebentar, jadi percobaan dibatasi.
    if (error.code === "quota_daily" || !RETRYABLE.has(error.status) || attempt >= 4) throw error;
    const wait = Math.min(65, error.retryAfter ?? 3 * attempt);
    onStatus(`${error.message} Mencoba lagi dalam ${wait} detik (percobaan ${attempt + 1} dari 4)…`);
    await sleep(wait * 1000, signal);
  }
}
