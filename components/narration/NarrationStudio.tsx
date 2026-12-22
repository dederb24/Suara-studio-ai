"use client";
import { useRef, useState } from "react";
import { Headphones, Play, Sparkles, Square, Trash2 } from "lucide-react";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { Field, GenderToggle, PaceSelect, StyleSelect, VoiceSelect } from "@/components/ui/fields";
import { ErrorBox, Status } from "@/components/ui/Status";
import { useToast } from "@/components/ui/Toast";
import { useBrowserSpeech } from "@/hooks/useBrowserSpeech";
import { useGeneration } from "@/hooks/useGeneration";
import { useStored } from "@/hooks/useStored";
import { createProject } from "@/lib/audio/project";
import { chunkText, countWords, estimateSeconds, formatTime } from "@/lib/audio/text";
import { encodeWav, joinSegments, type Segment } from "@/lib/audio/wav";
import { requestSpeech } from "@/lib/gemini/client";
import { LANGUAGES, LIMITS, PACES, VOICES, buildStyle } from "@/lib/gemini/config";
import { loadSettings } from "@/lib/storage/settings";
import type { Gender, LibraryItem, PaceId, SpeechStyleId } from "@/types";

interface Draft {
  text: string; language: string; gender: Gender; voice: string; style: SpeechStyleId; pace: PaceId;
  emotion: string; engine: "gemini" | "browser"; rate: number; pitch: number; browserVoice: string;
}

const initial = (): Draft => {
  const s = loadSettings();
  return {
    text: "", language: s.language, gender: VOICES.find((v) => v.name === s.voice)?.gender ?? "female",
    voice: s.voice, style: s.style, pace: "normal", emotion: "", engine: "gemini", rate: 1, pitch: 1, browserVoice: "",
  };
};

const SAMPLE = "Halo, ini contoh suara dari SuaraStudio AI.";

export function NarrationStudio() {
  const [draft, setDraft] = useStored<Draft>("ss-narration", initial);
  const [result, setResult] = useState<LibraryItem | null>(null);
  const [preview, setPreview] = useState<Blob | null>(null);
  const cache = useRef(new Map<string, Int16Array>());
  const gen = useGeneration();
  const browser = useBrowserSpeech();
  const toast = useToast();
  if (!draft) return null;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => d && { ...d, [key]: value });
  const offline = draft.engine === "browser";
  const factor = offline ? draft.rate : PACES.find((p) => p.id === draft.pace)!.factor;
  const tooLong = draft.text.length > LIMITS.maxTotalChars;

  const payload = (text: string) => ({
    text, voice: draft.voice, language: draft.language, model: loadSettings().model,
    style: buildStyle(draft.style, draft.pace, draft.emotion),
  });

  /** Potongan yang sudah jadi disimpan, sehingga "Coba lagi" tidak memakai kuota dua kali. */
  async function speech(text: string, signal: AbortSignal, status: (m: string) => void) {
    const body = payload(text);
    const key = JSON.stringify(body);
    const hit = cache.current.get(key);
    if (hit) return hit;
    const pcm = await requestSpeech("generate", body, signal, status);
    cache.current.set(key, pcm);
    return pcm;
  }

  const generate = () => gen.run(async (signal, status) => {
    const text = draft.text.trim();
    if (!text) throw new Error("Masukkan teks narasi terlebih dahulu.");
    if (tooLong) throw new Error(`Teks maksimal ${LIMITS.maxTotalChars.toLocaleString("id-ID")} karakter per proyek.`);
    const chunks = chunkText(text, LIMITS.chunkChars);
    const segments: Segment[] = [];
    for (const [i, chunk] of chunks.entries()) {
      const label = chunks.length > 1 ? ` bagian ${i + 1} dari ${chunks.length}` : "";
      status(`Gemini sedang membuat suara${label}…`);
      segments.push({ pcm: await speech(chunk.text, signal, status), gapBefore: i === 0 ? 0 : chunk.paragraphStart ? 0.6 : 0.25 });
    }
    signal.throwIfAborted();
    status("Menyusun WAV dan menyimpan…");
    const name = text.split(/\s+/).slice(0, 6).join(" ").slice(0, 50);
    const { item, saved } = await createProject("single", name, joinSegments(segments).pcm);
    setPreview(null);
    setResult(item);
    toast(saved ? "Audio selesai dan tersimpan di Library." : "Audio selesai, tetapi gagal disimpan di Library.", saved ? "success" : "error");
  });

  const offlineSpeak = (text: string) => {
    const parts = chunkText(text, 200).map((c) => ({ text: c.text, lang: draft.language, rate: draft.rate, pitch: draft.pitch, voice: draft.browserVoice }));
    browser.speak(parts, (m) => toast(m, "error"));
  };

  const previewVoice = () => {
    if (offline) return offlineSpeak(SAMPLE);
    gen.run(async (signal, status) => {
      status("Membuat contoh suara…");
      const sample = draft.text.trim() ? chunkText(draft.text, 120)[0].text : SAMPLE;
      const pcm = await speech(sample, signal, status);
      setPreview(new Blob([encodeWav(pcm)], { type: "audio/wav" }));
    });
  };

  const langVoices = browser.voices.filter((v) => v.lang.toLowerCase().startsWith(draft.language.slice(0, 2)));

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className="card order-2 space-y-4 lg:order-1 lg:col-span-4">
        <Field label="Engine">
          <select className="field" value={draft.engine} onChange={(e) => { browser.stop(); set("engine", e.target.value as Draft["engine"]); }}>
            <option value="gemini">Google Gemini TTS</option>
            <option value="browser">Browser offline (Web Speech)</option>
          </select>
        </Field>
        <Field label="Bahasa">
          <select className="field" value={draft.language} onChange={(e) => set("language", e.target.value)}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </Field>
        {offline ? (
          <>
            <Field label="Suara sistem">
              <select className="field" value={draft.browserVoice} onChange={(e) => set("browserVoice", e.target.value)}>
                <option value="">Otomatis</option>
                {(langVoices.length ? langVoices : browser.voices).map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
              </select>
            </Field>
            {(["rate", "pitch"] as const).map((key) => (
              <Field key={key} label={`${key === "rate" ? "Kecepatan" : "Nada"}: ${draft[key]}`}>
                <input type="range" className="w-full accent-indigo-600" min={0.5} max={1.8} step={0.05} value={draft[key]} onChange={(e) => set(key, Number(e.target.value))} />
              </Field>
            ))}
            <p className="text-xs text-slate-500">Mode offline hanya memutar suara, tidak bisa diunduh.</p>
          </>
        ) : (
          <>
            <div>
              <span className="label">Jenis suara</span>
              <GenderToggle value={draft.gender} onChange={(gender) => setDraft({ ...draft, gender, voice: gender === "female" ? "Kore" : "Puck" })} />
            </div>
            <Field label="Voice Gemini"><VoiceSelect value={draft.voice} gender={draft.gender} onChange={(v) => set("voice", v)} /></Field>
            <Field label="Gaya bicara"><StyleSelect value={draft.style} onChange={(v) => set("style", v)} /></Field>
            <Field label="Kecepatan"><PaceSelect value={draft.pace} onChange={(v) => set("pace", v)} /></Field>
            <Field label="Instruksi emosi (opsional)">
              <input className="field" maxLength={200} value={draft.emotion} placeholder="mis. penuh harap, hangat" onChange={(e) => set("emotion", e.target.value)} />
            </Field>
            <button className="btn btn-soft w-full" disabled={gen.busy} onClick={previewVoice}><Headphones className="h-4 w-4" /> Preview suara</button>
            {preview && <AudioPlayer blob={preview} name="Preview suara" duration={(preview.size - 44) / 48000} autoPlay />}
          </>
        )}
      </section>

      <div className="order-1 min-w-0 space-y-4 lg:order-2 lg:col-span-8">
        <section className="card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="narration" className="font-semibold text-slate-900">Teks narasi</label>
            <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
              <span className={tooLong ? "font-semibold text-rose-600" : ""}>{draft.text.length.toLocaleString("id-ID")} karakter</span>
              <span>{countWords(draft.text)} kata</span>
              <span className="font-medium text-indigo-600">± {formatTime(estimateSeconds(draft.text, factor))}</span>
              <button className="inline-flex items-center gap-1 font-medium text-rose-600" onClick={() => set("text", "")}><Trash2 className="h-3.5 w-3.5" /> Hapus</button>
            </div>
          </div>
          <textarea id="narration" className="field min-h-64 resize-y text-base leading-relaxed" value={draft.text} onChange={(e) => set("text", e.target.value)}
            placeholder="Ketik atau tempel teks narasi di sini…" />
          <p className="mt-2 text-xs text-slate-500">Teks panjang dipecah otomatis. Jeda dan ekspresi: &lt;short pause&gt;, &lt;long pause&gt;, &lt;laugh&gt;, &lt;sigh&gt;.</p>
          <div className="sticky bottom-20 mt-4 flex gap-2 lg:static">
            {offline ? (
              <>
                <button className="btn btn-primary flex-1" onClick={() => (draft.text.trim() ? offlineSpeak(draft.text) : toast("Masukkan teks terlebih dahulu.", "error"))}><Play className="h-4 w-4" /> Putar suara</button>
                <button className="btn btn-soft" onClick={browser.stop}><Square className="h-4 w-4" /> Stop</button>
              </>
            ) : (
              <button className="btn btn-primary flex-1 py-3" disabled={gen.busy} onClick={generate}><Sparkles className="h-4 w-4" /> Generate audio</button>
            )}
          </div>
        </section>
        {gen.busy && <Status message={gen.status} onCancel={gen.cancel} />}
        {browser.speaking && <Status message={browser.speaking} onCancel={browser.stop} />}
        {gen.error && <ErrorBox message={gen.error} onRetry={generate} />}
        {result && <AudioPlayer key={result.id} blob={result.blob} name={result.name} duration={result.duration} />}
      </div>
    </div>
  );
}
