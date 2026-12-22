import { LANGUAGE_CODES, LIMITS, VOICE_NAMES } from "@/lib/gemini/config";

export class ValidationError extends Error {}

export interface TtsInput {
  text: string;
  voice: string;
  style: string;
  language: string;
  model: string;
}

export function parseTtsInput(body: unknown, models: string[]): TtsInput {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ValidationError("Body harus berupa objek JSON.");
  const b = body as Record<string, unknown>;
  const str = (key: string, fallback = "") => {
    const value = b[key] ?? fallback;
    if (typeof value !== "string") throw new ValidationError(`Kolom "${key}" harus berupa teks.`);
    return value.trim();
  };
  const text = str("text");
  if (!text) throw new ValidationError("Teks masih kosong.");
  if (text.length > LIMITS.maxRequestChars) throw new ValidationError(`Teks per permintaan maksimal ${LIMITS.maxRequestChars} karakter.`);
  const voice = str("voice");
  if (!VOICE_NAMES.has(voice)) throw new ValidationError("Voice tidak dikenal.");
  const style = str("style");
  if (style.length > LIMITS.maxStyleChars) throw new ValidationError("Instruksi gaya terlalu panjang.");
  const language = str("language", "id-ID");
  if (!LANGUAGE_CODES.has(language)) throw new ValidationError("Bahasa tidak didukung.");
  const model = str("model", models[0]) || models[0];
  if (!models.includes(model)) throw new ValidationError("Model tidak tersedia.");
  return { text, voice, style, language, model };
}
