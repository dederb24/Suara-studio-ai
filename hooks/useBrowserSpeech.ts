"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export interface Utterance { text: string; lang: string; rate: number; pitch: number; voice?: string }

/** Mode offline (Web Speech API). Hanya memutar; tidak bisa menghasilkan file. */
export function useBrowserSpeech() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState("");
  const run = useRef(0);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", load);
      run.current++;
      speechSynthesis.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    run.current++;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setSpeaking("");
  }, []);

  const speak = useCallback((items: Utterance[], onError: (m: string) => void) => {
    if (!("speechSynthesis" in window)) return onError("Browser ini tidak mendukung mode offline.");
    speechSynthesis.cancel();
    speechSynthesis.resume();
    const id = ++run.current;
    const next = (i: number) => {
      if (id !== run.current) return;
      if (i >= items.length) return setSpeaking("");
      const item = items[i];
      const u = new SpeechSynthesisUtterance(item.text);
      Object.assign(u, { lang: item.lang, rate: item.rate, pitch: item.pitch });
      const all = speechSynthesis.getVoices();
      const voice = all.find((v) => v.name === item.voice) ?? all.find((v) => v.lang.startsWith(item.lang.split("-")[0]));
      if (voice) u.voice = voice;
      u.onend = () => setTimeout(() => next(i + 1), 300);
      u.onerror = (e) => {
        if (id !== run.current || e.error === "interrupted" || e.error === "canceled") return;
        setSpeaking("");
        onError("Gagal memutar suara browser. Coba pilih suara lain.");
      };
      setSpeaking(`Memutar bagian ${i + 1} dari ${items.length} (mode offline)…`);
      setTimeout(() => id === run.current && speechSynthesis.speak(u), 60);
    };
    next(0);
  }, []);

  return { voices, speaking, speak, stop };
}
