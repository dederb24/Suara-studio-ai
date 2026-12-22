import "server-only";
import { GoogleGenAI } from "@google/genai";
import { DEFAULT_MODELS, SAMPLE_RATE } from "@/lib/gemini/config";
import { HttpError } from "@/lib/security/http";
import type { TtsInput } from "@/lib/validation/tts";

export const availableModels = () => {
  const env = process.env.GEMINI_TTS_MODELS?.split(",").map((m) => m.trim()).filter(Boolean);
  return env?.length ? env : DEFAULT_MODELS;
};

const client = (apiKey: string) =>
  new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: "v1beta",
      // Hanya dipakai untuk pengujian lokal dengan server tiruan.
      ...(process.env.GEMINI_BASE_URL ? { baseUrl: process.env.GEMINI_BASE_URL } : {}),
    },
  });

export function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  const e = error as { status?: number; statusCode?: number; name?: string; message?: string; headers?: Headers };
  const status = e?.status ?? e?.statusCode;
  const message = e?.message ?? "";
  if (status === 429) {
    const detail = `${message} ${JSON.stringify((error as { error?: unknown }).error ?? "")} ${(error as { body?: string }).body ?? ""}`;
    if (/per ?day|daily/i.test(detail)) {
      return new HttpError(429, "Kuota harian Gemini untuk model ini habis.", "quota_daily");
    }
    const after = Number(e.headers?.get?.("retry-after")) || Math.ceil(Number(detail.match(/retry(?:Delay)?[^0-9]{0,12}([\d.]+)\s*s/i)?.[1])) || 30;
    return new HttpError(429, "Kuota atau batas laju Gemini tercapai. Coba lagi nanti.", "quota", after);
  }
  if (status === 401 || status === 403 || /api key/i.test(message)) {
    return new HttpError(401, "API Key ditolak oleh Google. Periksa key dan izinnya.", "bad_key");
  }
  if (status === 404) return new HttpError(502, "Model TTS tidak ditemukan. Ganti model di Pengaturan.", "model");
  if (status === 400) return new HttpError(400, "Gemini menolak permintaan ini. Periksa teks atau instruksi gaya.", "rejected");
  if (/timeout|timed out|abort/i.test(`${e?.name} ${message}`)) {
    return new HttpError(504, "Gemini terlalu lama merespons.", "timeout");
  }
  if (status && status >= 500) return new HttpError(502, "Layanan Gemini sedang bermasalah.", "upstream");
  return new HttpError(502, "Gagal terhubung ke Gemini.", "network");
}

/** Mengembalikan PCM 16-bit little-endian, mono, 24 kHz. */
export async function synthesize(apiKey: string, input: TtsInput): Promise<Uint8Array> {
  const run = (withLanguage: boolean) =>
    client(apiKey).interactions.create(
      {
        model: input.model,
        input: [{
          type: "user_input",
          content: [{
            type: "text",
            text: input.text,
            annotations: input.style ? [{ type: "speech_metadata", style: input.style }] : [],
          }],
        }],
        response_format: { type: "audio", mime_type: "audio/l16", sample_rate: SAMPLE_RATE },
        generation_config: {
          speech_config: [{ voice: input.voice, ...(withLanguage ? { language: input.language } : {}) }],
        },
        store: false,
      },
      { timeout_ms: 55_000, retries: { strategy: "none" } },
    );
  let data: string | undefined;
  try {
    const result = await run(true).catch((error) => {
      // Model mendeteksi bahasa otomatis; jika kode bahasa ditolak, ulangi tanpanya.
      if (toHttpError(error).code === "rejected") return run(false);
      throw error;
    });
    data = result.output_audio?.data;
  } catch (error) {
    throw toHttpError(error);
  }
  if (!data) throw new HttpError(502, "Gemini tidak mengembalikan audio. Coba lagi.", "empty");
  return stripWav(Buffer.from(data, "base64"));
}

/** Jaga-jaga jika model tetap mengirim WAV. */
function stripWav(buf: Buffer): Uint8Array {
  if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "RIFF") return new Uint8Array(buf);
  for (let off = 12; off + 8 <= buf.length; ) {
    const size = buf.readUInt32LE(off + 4);
    if (buf.toString("ascii", off, off + 4) === "data") return new Uint8Array(buf.subarray(off + 8, off + 8 + size));
    off += 8 + size + (size % 2);
  }
  throw new HttpError(502, "Format audio dari Gemini tidak dikenali.", "format");
}

/** Memeriksa key dan model tanpa memakai kuota pembuatan suara. */
export async function testConnection(apiKey: string, model: string): Promise<void> {
  try {
    await client(apiKey).models.get({ model, config: { httpOptions: { timeout: 15_000 } } });
  } catch (error) {
    throw toHttpError(error);
  }
}
