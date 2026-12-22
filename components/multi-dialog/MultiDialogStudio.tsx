"use client";
import { useRef, useState } from "react";
import { Play, Plus, Sparkles, Square, Volume2, X } from "lucide-react";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { colorFor } from "@/components/audio/colors";
import { Field, PaceSelect, StyleSelect, VoiceSelect } from "@/components/ui/fields";
import { ErrorBox, Status } from "@/components/ui/Status";
import { useToast } from "@/components/ui/Toast";
import { useBrowserSpeech } from "@/hooks/useBrowserSpeech";
import { useGeneration } from "@/hooks/useGeneration";
import { useStored } from "@/hooks/useStored";
import { createProject } from "@/lib/audio/project";
import { chunkText, estimateSeconds, formatTime } from "@/lib/audio/text";
import { encodeWav, gapFor, joinSegments, type Segment } from "@/lib/audio/wav";
import { parseDialog } from "@/lib/dialog/parse";
import { requestSpeech } from "@/lib/gemini/client";
import { LANGUAGES, LIMITS, PACES, buildStyle } from "@/lib/gemini/config";
import { loadSettings } from "@/lib/storage/settings";
import type { CharacterSettings, DialogLine, Gender, LibraryItem, TimelineItem } from "@/types";

const SAMPLE = `[00:00] A: Halo semuanya! Selamat datang kembali di ruang cerita kita hari ini.
[00:08] B: Halo A, senang sekali bisa bergabung. Hari ini cuaca sangat mendukung untuk berdiskusi santai ya.
[00:18] C: Benar sekali, seperti senja yang turun perlahan membawa ketenangan di hati kita semua.
[00:29] A: Wah, puitis sekali! Bagaimana kalau kita mulai pembahasan utama kita sekarang?
[00:36] B: Siap, aku sudah menyiapkan beberapa poin penting untuk dibagikan ke pendengar.`;

const character = (id: string, gender: Gender, voice: string, style: CharacterSettings["style"]): CharacterSettings =>
  ({ id, name: `Karakter ${id}`, gender, voice, language: "id-ID", emotion: "", style, pace: "normal" });

interface Draft { script: string; gap: number; engine: "gemini" | "browser"; characters: CharacterSettings[] }

const initial = (): Draft => ({
  script: "", gap: 0.6, engine: "gemini",
  characters: [character("A", "female", "Kore", "ceria"), character("B", "male", "Puck", "natural"), character("C", "female", "Aoede", "puitis")],
});

export function MultiDialogStudio() {
  const [draft, setDraft] = useStored<Draft>("ss-dialog", initial);
  const [result, setResult] = useState<LibraryItem | null>(null);
  const [lineAudio, setLineAudio] = useState<{ blob: Blob; name: string; nonce: number } | null>(null);
  const [seek, setSeek] = useState<{ time: number; nonce: number } | null>(null);
  const [resultKey, setResultKey] = useState("");
  const cache = useRef(new Map<string, Int16Array>());
  const gen = useGeneration();
  const browser = useBrowserSpeech();
  const toast = useToast();
  if (!draft) return null;

  const { characters } = draft;
  const offline = draft.engine === "browser";
  const { lines, errors } = parseDialog(draft.script, characters);
  const byId = (id: string) => characters.find((c) => c.id === id)!;
  const patch = (id: string, change: Partial<CharacterSettings>) =>
    setDraft({ ...draft, characters: characters.map((c) => (c.id === id ? { ...c, ...change } : c)) });
  const fingerprint = JSON.stringify([draft.script, draft.gap, characters]);
  const fresh = result && resultKey === fingerprint ? result : null;

  // Sebelum audio dibuat, waktu hanyalah perkiraan.
  let clock = 0;
  const times = fresh?.timeline ?? lines.map((line, i) => {
    const c = byId(line.speakerId);
    const start = clock + gapFor(line.manualStart, clock, draft.gap, i === 0);
    clock = start + Math.max(1.2, estimateSeconds(line.text, PACES.find((p) => p.id === c.pace)!.factor));
    return { start, end: clock };
  });
  const total = times.length ? times[times.length - 1].end : 0;

  async function lineSpeech(line: DialogLine, signal: AbortSignal, status: (m: string) => void) {
    const c = byId(line.speakerId);
    const segments: Segment[] = [];
    for (const [i, chunk] of chunkText(line.text, LIMITS.chunkChars).entries()) {
      const body = { text: chunk.text, voice: c.voice, language: c.language, model: loadSettings().model, style: buildStyle(c.style, c.pace, c.emotion) };
      const key = JSON.stringify(body);
      let pcm = cache.current.get(key);
      if (!pcm) {
        pcm = await requestSpeech("multi-dialog", body, signal, status);
        cache.current.set(key, pcm);
      }
      segments.push({ pcm, gapBefore: i ? 0.25 : 0 });
    }
    return joinSegments(segments).pcm;
  }

  const check = () => {
    if (!lines.length) throw new Error("Naskah dialog masih kosong atau formatnya belum dikenali.");
    if (errors.length) throw new Error(`Perbaiki naskah dulu. ${errors[0]}`);
    if (lines.length > LIMITS.maxDialogLines) throw new Error(`Maksimal ${LIMITS.maxDialogLines} giliran per proyek.`);
    if (draft.script.length > LIMITS.maxTotalChars) throw new Error("Naskah terlalu panjang.");
  };

  const generate = () => gen.run(async (signal, status) => {
    check();
    const segments: Segment[] = [];
    let end = 0;
    for (const [i, line] of lines.entries()) {
      status(`Gemini membuat giliran ${i + 1} dari ${lines.length} (${byId(line.speakerId).name})…`);
      const pcm = await lineSpeech(line, signal, status);
      const gapBefore = gapFor(line.manualStart, end, draft.gap, i === 0);
      segments.push({ pcm, gapBefore });
      end += gapBefore + pcm.length / 24000;
    }
    signal.throwIfAborted();
    status("Menggabungkan audio dan menyimpan…");
    const { pcm, spans } = joinSegments(segments);
    const timeline: TimelineItem[] = lines.map((line, i) => ({
      speakerId: line.speakerId, speakerName: byId(line.speakerId).name, text: line.text, manual: line.manualStart !== null, ...spans[i],
    }));
    const { item, saved } = await createProject("multi", `Dialog: ${lines[0].text.slice(0, 40)}`, pcm, timeline);
    setResult(item);
    setResultKey(fingerprint);
    setSeek(null);
    toast(saved ? "Dialog selesai dan tersimpan di Library." : "Audio selesai, tetapi gagal disimpan di Library.", saved ? "success" : "error");
  });

  const utterance = (line: DialogLine) => {
    const c = byId(line.speakerId);
    return {
      text: line.text, lang: c.language, rate: PACES.find((p) => p.id === c.pace)!.factor,
      pitch: (c.style === "ceria" ? 1.15 : c.style === "sedih" ? 0.85 : 1) + (c.gender === "female" ? 0.15 : -0.18),
    };
  };
  const speakLines = (list: DialogLine[]) => browser.speak(list.map(utterance), (m) => toast(m, "error"));

  const playLine = (i: number) => {
    if (offline) return speakLines([lines[i]]);
    if (fresh) return setSeek({ time: times[i].start, nonce: Date.now() });
    gen.run(async (signal, status) => {
      status(`Membuat giliran ${i + 1}…`);
      const pcm = await lineSpeech(lines[i], signal, status);
      setLineAudio({ blob: new Blob([encodeWav(pcm)], { type: "audio/wav" }), name: `Giliran ${i + 1}`, nonce: Date.now() });
    });
  };

  const addCharacter = () => {
    const id = "ABCDEF"[characters.length];
    setDraft({ ...draft, characters: [...characters, character(id, "male", "Charon", "natural")] });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-5">
        <section className="card space-y-3">
          <label htmlFor="script" className="font-semibold text-slate-900">Naskah dialog</label>
          <p className="text-xs text-slate-500">Contoh: <code className="text-indigo-600">[00:05] A: teks</code> atau <code className="text-indigo-600">00:15 - B: teks</code>. Timestamp boleh dikosongkan.</p>
          <textarea id="script" rows={10} className="field resize-y leading-relaxed" value={draft.script} onChange={(e) => setDraft({ ...draft, script: e.target.value })}
            placeholder={"[00:00] A: Halo, selamat datang!\n[00:05] B: Halo juga, apa kabar?\n[00:10] C: Hari ini kita akan membahas AI."} />
          {errors.length > 0 && <ul role="alert" className="space-y-1 text-xs text-rose-600">{errors.slice(0, 4).map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-soft" onClick={() => setDraft({ ...draft, script: SAMPLE })}>Contoh naskah</button>
            <button className="btn btn-soft" onClick={() => setDraft({ ...draft, script: "" })}>Hapus</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Engine">
              <select className="field" value={draft.engine} onChange={(e) => { browser.stop(); setDraft({ ...draft, engine: e.target.value as Draft["engine"] }); }}>
                <option value="gemini">Gemini TTS</option>
                <option value="browser">Browser offline</option>
              </select>
            </Field>
            <Field label={`Jeda: ${draft.gap} dtk`}>
              <input type="range" className="w-full accent-indigo-600" min={0} max={2} step={0.1} value={draft.gap} onChange={(e) => setDraft({ ...draft, gap: Number(e.target.value) })} />
            </Field>
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-semibold text-slate-900">Suara karakter</h2>
          {characters.map((c, i) => (
            <details key={c.id} open={i === 0} className={`rounded-xl border p-3 ${colorFor(c.id).card}`}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                <span className={`mr-2 rounded-md border px-2 py-0.5 text-xs ${colorFor(c.id).chip}`}>{c.id}</span>{c.name} · {c.voice}
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Field label="Nama"><input className="field" maxLength={30} value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} /></Field>
                <Field label="Jenis suara">
                  <select className="field" value={c.gender} onChange={(e) => { const gender = e.target.value as Gender; patch(c.id, { gender, voice: gender === "female" ? "Kore" : "Puck" }); }}>
                    <option value="female">Wanita</option><option value="male">Pria</option>
                  </select>
                </Field>
                <Field label="Voice"><VoiceSelect value={c.voice} gender={c.gender} onChange={(voice) => patch(c.id, { voice })} /></Field>
                <Field label="Bahasa">
                  <select className="field" value={c.language} onChange={(e) => patch(c.id, { language: e.target.value })}>
                    {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                  </select>
                </Field>
                <Field label="Gaya"><StyleSelect value={c.style} onChange={(style) => patch(c.id, { style })} /></Field>
                <Field label="Kecepatan"><PaceSelect value={c.pace} onChange={(pace) => patch(c.id, { pace })} /></Field>
                <div className="col-span-2"><Field label="Instruksi emosi"><input className="field" maxLength={200} value={c.emotion} placeholder="opsional" onChange={(e) => patch(c.id, { emotion: e.target.value })} /></Field></div>
              </div>
              {characters.length > 3 && i === characters.length - 1 && (
                <button className="btn btn-soft mt-2" onClick={() => setDraft({ ...draft, characters: characters.slice(0, -1) })}><X className="h-4 w-4" /> Hapus karakter</button>
              )}
            </details>
          ))}
          {characters.length < 6 && <button className="btn btn-soft w-full" onClick={addCharacter}><Plus className="h-4 w-4" /> Tambah karakter</button>}
        </section>
      </div>

      <div className="min-w-0 space-y-4 lg:col-span-7">
        <div className="sticky bottom-20 z-10 flex gap-2 lg:static">
          {offline ? (
            <>
              <button className="btn btn-primary flex-1 py-3" disabled={!lines.length} onClick={() => speakLines(lines)}><Play className="h-4 w-4" /> Putar semua</button>
              <button className="btn btn-soft" onClick={browser.stop}><Square className="h-4 w-4" /> Stop</button>
            </>
          ) : (
            <button className="btn btn-primary flex-1 py-3 shadow-lg lg:shadow-sm" disabled={gen.busy} onClick={generate}>
              <Sparkles className="h-4 w-4" /> Generate dialog{lines.length ? ` (${lines.length} giliran)` : ""}
            </button>
          )}
        </div>
        {gen.busy && <Status message={gen.status} onCancel={gen.cancel} />}
        {browser.speaking && <Status message={browser.speaking} onCancel={browser.stop} />}
        {gen.error && <ErrorBox message={gen.error} onRetry={generate} />}
        {fresh && <AudioPlayer key={fresh.id} blob={fresh.blob} name={fresh.name} duration={fresh.duration} timeline={fresh.timeline} seek={seek} />}
        {result && !fresh && <p className="text-xs text-amber-700">Naskah atau pengaturan berubah. Generate lagi untuk audio baru (versi lama ada di Library).</p>}
        {lineAudio && !fresh && !offline && <AudioPlayer key={lineAudio.nonce} blob={lineAudio.blob} name={lineAudio.name} duration={(lineAudio.blob.size - 44) / 48000} autoPlay />}

        <section className="card">
          <h2 className="font-semibold text-slate-900">Timeline dialog</h2>
          <p className="mb-3 text-xs text-slate-500">
            {lines.length ? `${lines.length} giliran · ${fresh ? "durasi" : "perkiraan"} ${formatTime(total)}` : "Isi naskah atau pakai contoh naskah."}
          </p>
          <ol className="max-h-[560px] space-y-2 overflow-y-auto">
            {lines.map((line, i) => (
              <li key={i} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-md border px-2 py-0.5 font-bold ${colorFor(line.speakerId).chip}`}>{byId(line.speakerId).name}</span>
                    <span className="font-mono text-slate-600">{formatTime(times[i].start)} – {formatTime(times[i].end)}</span>
                    <span className="text-slate-400">{line.manualStart === null ? "Otomatis" : "Manual"}</span>
                    {fresh && line.manualStart !== null && times[i].start - line.manualStart > 0.5 && <span className="text-amber-700">digeser agar tidak bertumpuk</span>}
                  </div>
                  <p className="break-words text-sm leading-relaxed">{line.text}</p>
                </div>
                <button className="icon-btn border border-slate-200 bg-white text-indigo-600" aria-label={`Putar giliran ${i + 1}`} disabled={gen.busy} onClick={() => playLine(i)}><Volume2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
