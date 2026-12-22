import type { Gender, PaceId, SpeechStyleId } from "@/types";

/** Ubah di sini (atau lewat env GEMINI_TTS_MODELS) jika Google mengganti model. */
export const DEFAULT_MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];

export const SAMPLE_RATE = 24000;

export const LIMITS = {
  /** Karakter per permintaan; teks lebih panjang dipecah di browser. */
  chunkChars: 700,
  /** Batas keras per permintaan di server (audio harus muat dalam batas respons Vercel ~4,5 MB). */
  maxRequestChars: 900,
  maxStyleChars: 400,
  maxBodyBytes: 16_000,
  maxTotalChars: 50_000,
  maxDialogLines: 200,
};

const F = "female" as const;
const M = "male" as const;

export const VOICES: { name: string; gender: Gender; tone: string }[] = (
  [
    ["Zephyr", F, "Cerah"], ["Puck", M, "Ceria"], ["Charon", M, "Informatif"], ["Kore", F, "Tegas"],
    ["Fenrir", M, "Antusias"], ["Leda", F, "Muda"], ["Orus", M, "Tegas"], ["Aoede", F, "Ringan"],
    ["Callirrhoe", F, "Santai"], ["Autonoe", F, "Cerah"], ["Enceladus", M, "Berdesah"], ["Iapetus", M, "Jernih"],
    ["Umbriel", M, "Santai"], ["Algieba", M, "Halus"], ["Despina", F, "Halus"], ["Erinome", F, "Jernih"],
    ["Algenib", M, "Serak"], ["Rasalgethi", M, "Informatif"], ["Laomedeia", F, "Ceria"], ["Achernar", F, "Lembut"],
    ["Alnilam", M, "Tegas"], ["Schedar", M, "Datar"], ["Gacrux", F, "Dewasa"], ["Pulcherrima", F, "Lugas"],
    ["Achird", M, "Ramah"], ["Zubenelgenubi", M, "Kasual"], ["Vindemiatrix", F, "Lembut"],
    ["Sadachbia", M, "Hidup"], ["Sadaltager", M, "Berwawasan"], ["Sulafat", F, "Hangat"],
  ] as [string, Gender, string][]
).map(([name, gender, tone]) => ({ name, gender, tone }));

export const VOICE_NAMES = new Set(VOICES.map((v) => v.name));

export const STYLES: { id: SpeechStyleId; label: string; prompt: string }[] = [
  { id: "natural", label: "Natural", prompt: "" },
  { id: "ceria", label: "Ceria", prompt: "cheerful, friendly, and energetic" },
  { id: "sedih", label: "Sedih", prompt: "sad, soft, and melancholic" },
  { id: "puitis", label: "Puitis", prompt: "poetic, deep, and heartfelt, with gentle rhythm" },
  { id: "profesional", label: "Profesional", prompt: "professional, clear, and confident" },
  { id: "tegas", label: "Tegas", prompt: "firm and assertive" },
  { id: "santai", label: "Santai", prompt: "relaxed and casual" },
  { id: "berbisik", label: "Berbisik", prompt: "whispering" },
  { id: "dokumenter", label: "Narator dokumenter", prompt: "documentary narrator, calm and measured" },
  { id: "storytelling", label: "Storytelling", prompt: "engaging storyteller, expressive and vivid" },
  { id: "berita", label: "Berita", prompt: "news anchor, crisp and neutral" },
  { id: "edukatif", label: "Edukatif", prompt: "educational, patient, and easy to follow" },
];

/** Gemini tidak punya angka kecepatan; kecepatan diarahkan lewat teks gaya. */
export const PACES: { id: PaceId; label: string; prompt: string; factor: number }[] = [
  { id: "sangat-lambat", label: "Sangat lambat", prompt: "speaking very slowly", factor: 0.7 },
  { id: "lambat", label: "Lambat", prompt: "speaking slowly", factor: 0.85 },
  { id: "normal", label: "Normal", prompt: "", factor: 1 },
  { id: "cepat", label: "Cepat", prompt: "speaking rapidly", factor: 1.2 },
  { id: "sangat-cepat", label: "Sangat cepat", prompt: "speaking very rapidly", factor: 1.4 },
];

export const LANGUAGES = [
  { code: "id-ID", label: "Bahasa Indonesia" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "ja-JP", label: "Bahasa Jepang" },
  { code: "ar-SA", label: "Bahasa Arab" },
  { code: "jv-ID", label: "Bahasa Jawa" },
  { code: "ms-MY", label: "Bahasa Melayu" },
];
export const LANGUAGE_CODES = new Set(LANGUAGES.map((l) => l.code));

export function buildStyle(style: SpeechStyleId, pace: PaceId, emotion = ""): string {
  return [
    STYLES.find((s) => s.id === style)?.prompt,
    PACES.find((p) => p.id === pace)?.prompt,
    emotion.trim(),
  ]
    .filter(Boolean)
    .join(", ")
    .slice(0, LIMITS.maxStyleChars);
}
