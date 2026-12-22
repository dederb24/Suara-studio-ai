import { DEFAULT_MODELS } from "@/lib/gemini/config";
import type { AppSettings } from "@/types";

/** Hanya preferensi. API Key TIDAK pernah disimpan di sini. */
export const DEFAULT_SETTINGS: AppSettings = {
  model: DEFAULT_MODELS[0], voice: "Kore", language: "id-ID", style: "natural", mp3Kbps: 128,
};

export function loadSettings(): AppSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem("ss-settings") ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem("ss-settings", JSON.stringify(settings));
  } catch {}
}

export function loadDraft<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveDraft(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
