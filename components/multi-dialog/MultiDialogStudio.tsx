"use client";
import { useEffect, useState } from "react";
import { Play, RotateCcw, Sparkles, Square, Volume2 } from "lucide-react";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { colorFor } from "@/components/audio/colors";
import { Field, PaceSelect, StyleSelect, VoiceSelect } from "@/components/ui/fields";
import { generateLabel, QueueStatus } from "@/components/ui/QueueStatus";
import { Status } from "@/components/ui/Status";
import { useToast } from "@/components/ui/Toast";
import { useBrowserSpeech } from "@/hooks/useBrowserSpeech";
import { STATE_LABEL, useQueue, type SegmentState } from "@/hooks/useQueue";
import { useStored } from "@/hooks/useStored";
import { createProject } from "@/lib/audio/project";
import { chunkText, estimateSeconds, formatTime } from "@/lib/audio/text";
import { encodeWav, gapFor, joinSegments, type Segment } from "@/lib/audio/wav";
import { parseDialog, pickVoice, UNKNOWN } from "@/lib/dialog/parse";
import { makeJob } from "@/lib/audio/queue";
import { LANGUAGES, LIMITS, PACES, VOICES, buildStyle } from "@/lib/gemini/config";
import { loadDraft, loadSettings } from "@/lib/storage/settings";
import type { CharacterSettings, DialogLine, Gender, LibraryItem, TimelineItem } from "@/types";

const SAMPLE = `Narator: Pagi itu suasana desa masih sangat sejuk.

Jaka: Ibu, saya berangkat dulu.

Ibu: Hati-hati di jalan, Nak.

Jaka: Iya, Bu. Doakan saya.

Narator: Jaka kemudian meninggalkan rumahnya.`;

interface Draft { script: string; gap: number; engine: "gemini" | "browser"; characters: Record<string, CharacterSettings> }

const initial = (): Draft => ({
  script: loadDraft<{ script?: string }>("ss-dialog", {}).script ?? "", gap: 0.6, engine: "gemini", characters: {},
});

/** Lengkapi pengaturan untuk pembicara baru tanpa mengubah yang sudah ada. */
function assign(speakers: { id: string; name: string }[], saved: Record<string, CharacterSettings>) {
  const all: Record<string, CharacterSettings> = {};
  const used = new Set(speakers.flatMap((s) => (saved[s.id] ? [saved[s.id].voice] : [])));
  speakers.forEach(({ id, name }, i) => {
    if (saved[id]) {
      all[id] = { ...saved[id], name };
      return;
    }
    const { gender, voice } = pickVoice(name, i, used, VOICES);
    used.add(voice);
    all[id] = { id, name, gender, voice, language: loadSettings().language, emotion: "", style: "natural", pace: "normal" };
  });
  return all;
}

export function MultiDialogStudio() {
  const [draft, setDraft] = useStored<Draft>("ss-dialog-v2", initial);
  const [result, setResult] = useState<LibraryItem | null>(null);
  const [lineAudio, setLineAudio] = useState<{ blob: Blob; name: string; nonce: number } | null>(null);
  const [seek, setSeek] = useState<{ time: number; nonce: number } | null>(null);
  const [resultKey, setResultKey] = useState("");
  const queue = useQueue();
  const browser = useBrowserSpeech();
  const toast = useToast();

  // Simpan voice yang sudah ditetapkan agar tidak berpindah saat naskah berubah.
  useEffect(() => {
    if (!draft) return;
    const { speakers } = parseDialog(draft.script);
    if (speakers.some((s) => !draft.characters[s.id])) {
      setDraft({ ...draft, characters: { ...draft.characters, ...assign(speakers, draft.characters) } });
    }
  }, [draft, setDraft]);
  if (!draft) return null;

  const { lines, speakers, errors } = parseDialog(draft.script);
  const settings = assign(speakers, draft.characters);
  const characters = speakers.map((s) => settings[s.id]);
  const offline = draft.engine === "browser";
  const byId = (id: string) => settings[id];
  const patch = (id: string, change: Partial<CharacterSettings>) =>
    setDraft({ ...draft, characters: { ...draft.characters, [id]: { ...settings[id], ...change } } });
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

  const lineChunks = lines.map((line) => {
    const c = byId(line.speakerId);
    return chunkText(line.text, LIMITS.chunkChars).map((chunk) =>
      makeJob("multi-dialog", { text: chunk.text, voice: c.voice, language: c.language, model: loadSettings().model, style: buildStyle(c.style, c.pace, c.emotion) }));
  });
  const jobs = lineChunks.flat();
  const doneCount = jobs.filter((j) => queue.done.has(j.key)).length;
  const lineState = (i: number): SegmentState => {
    const keys = lineChunks[i].map((j) => j.key);
    if (keys.every((k) => queue.done.has(k))) return "completed";
    return keys.map((k) => queue.states[k]).find((s) => s && s !== "completed") ?? "pending";
  };
  const join = (parts: Int16Array[]) => joinSegments(parts.map((pcm, i) => ({ pcm, gapBefore: i ? 0.25 : 0 }))).pcm;

  const problem = () => {
    if (!lines.length) return "Naskah dialog masih kosong atau formatnya belum dikenali.";
    if (errors.length) return `Perbaiki naskah dulu. ${errors[0]}`;
    if (lines.length > LIMITS.maxDialogLines) return `Maksimal ${LIMITS.maxDialogLines} giliran per proyek.`;
    if (draft.script.length > LIMITS.maxTotalChars) return "Naskah terlalu panjang.";
    return "";
  };

  async function generate() {
    const message = problem();
    if (message) return toast(message, "error");
    setLineAudio(null);
    const audio = await queue.run(jobs);
    if (!audio) return;
    const segments: Segment[] = [];
    let end = 0;
    let at = 0;
    lines.forEach((line, i) => {
      const pcm = join(audio.slice(at, (at += lineChunks[i].length)));
      const gapBefore = gapFor(line.manualStart, end, draft!.gap, i === 0);
      segments.push({ pcm, gapBefore });
      end += gapBefore + pcm.length / 24000;
    });
    const { pcm, spans } = joinSegments(segments);
    const timeline: TimelineItem[] = lines.map((line, i) => ({
      speakerId: line.speakerId, speakerName: byId(line.speakerId).name, text: line.text, manual: line.manualStart !== null, ...spans[i],
    }));
    const { item, saved } = await createProject("multi", `Dialog: ${lines[0].text.slice(0, 40)}`, pcm, timeline);
    setResult(item);
    setResultKey(fingerprint);
    setSeek(null);
    toast(saved ? "Dialog selesai dan tersimpan di Library." : "Audio selesai, tetapi gagal disimpan di Library.", saved ? "success" : "error");
  }

  async function playSegment(i: number) {
    const audio = await queue.run(lineChunks[i]);
    if (audio) setLineAudio({ blob: new Blob([encodeWav(join(audio))], { type: "audio/wav" }), name: `${i + 1}. ${byId(lines[i].speakerId).name}`, nonce: Date.now() });
  }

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
    playSegment(i);
  };

  const regenerate = async (i: number) => {
    await queue.forget(lineChunks[i].map((j) => j.key));
    setResult(null);
    await playSegment(i);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-5">
        <section className="card space-y-3">
          <label htmlFor="script" className="font-semibold text-slate-900">Naskah dialog</label>
          <p className="text-xs text-slate-500">Contoh: <code className="text-indigo-600">Jaka: teks</code>, <code className="text-indigo-600">[NARATOR] teks</code>, atau <code className="text-indigo-600">[00:05] Ibu: teks</code>. Nama bebas, timestamp boleh dikosongkan.</p>
          <textarea id="script" rows={10} className="field resize-y leading-relaxed" value={draft.script} onChange={(e) => setDraft({ ...draft, script: e.target.value })}
            placeholder={"Narator: Pagi itu desa masih sejuk.\nJaka: Ibu, saya berangkat dulu.\nIbu: Hati-hati di jalan, Nak."} />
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
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-900">Suara karakter ({characters.length})</h2>
            <button className="btn btn-soft" disabled={queue.busy || !characters.length} onClick={() => setDraft({ ...draft, characters: {} })}>Atur ulang</button>
          </div>
          {speakers.some((s) => s.id === UNKNOWN) && <p className="text-xs text-amber-700">Ada baris tanpa nama pembicara. Tambahkan &quot;Nama:&quot; di awal baris itu.</p>}
          {!characters.length && <p className="text-xs text-slate-500">Karakter muncul otomatis dari naskah.</p>}
          {characters.map((c, i) => (
            <details key={c.id} open={i === 0} className={`rounded-xl border p-3 ${colorFor(c.id).card}`}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                <span className={`mr-2 rounded-md border px-2 py-0.5 text-xs ${colorFor(c.id).chip}`}>{c.name}</span>{c.voice}
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-2">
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
                <Field label="Instruksi emosi"><input className="field" maxLength={200} value={c.emotion} placeholder="opsional" onChange={(e) => patch(c.id, { emotion: e.target.value })} /></Field>
              </div>
            </details>
          ))}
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
            <button className="btn btn-primary flex-1 py-3 shadow-lg lg:shadow-sm" disabled={queue.busy} onClick={generate}>
              <Sparkles className="h-4 w-4" /> {generateLabel(doneCount, jobs.length, "Generate dialog")}
            </button>
          )}
        </div>
        {!offline && <QueueStatus queue={queue} done={doneCount} total={jobs.length} />}
        {browser.speaking && <Status message={browser.speaking} onCancel={browser.stop} />}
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
                    {!offline && <span className={lineState(i) === "completed" ? "text-emerald-600" : "text-slate-500"}>{STATE_LABEL[lineState(i)]}</span>}
                    {fresh && line.manualStart !== null && times[i].start - line.manualStart > 0.5 && <span className="text-amber-700">digeser agar tidak bertumpuk</span>}
                  </div>
                  <p className="break-words text-sm leading-relaxed">{line.text}</p>
                </div>
                <button className="icon-btn border border-slate-200 bg-white text-indigo-600" aria-label={`Putar giliran ${i + 1}`} disabled={queue.busy} onClick={() => playLine(i)}><Volume2 className="h-4 w-4" /></button>
                {!offline && lineState(i) === "completed" && (
                  <button className="icon-btn border border-slate-200 bg-white" aria-label={`Buat ulang giliran ${i + 1}`} disabled={queue.busy} onClick={() => regenerate(i)}><RotateCcw className="h-4 w-4" /></button>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
