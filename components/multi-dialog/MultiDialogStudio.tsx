"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Play, RotateCcw, Scissors, Sparkles, Square, Volume2 } from "lucide-react";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { colorFor } from "@/components/audio/colors";
import { CloudProjects } from "@/components/cloud/CloudProjects";
import { CharacterCard } from "@/components/multi-dialog/CharacterCard";
import { TrimEditor } from "@/components/multi-dialog/TrimEditor";
import { Field } from "@/components/ui/fields";
import { generateLabel, QueueStatus } from "@/components/ui/QueueStatus";
import { Status } from "@/components/ui/Status";
import { useToast } from "@/components/ui/Toast";
import { useBrowserSpeech } from "@/hooks/useBrowserSpeech";
import { STATE_LABEL, useQueue, type SegmentState } from "@/hooks/useQueue";
import { useStored } from "@/hooks/useStored";
import { planBatches, type Batch } from "@/lib/audio/batch";
import { downloadBlob, safeFileName } from "@/lib/audio/download";
import { buildZip, type ExportLine, type ExportMode } from "@/lib/audio/export";
import { createProject } from "@/lib/audio/project";
import { makeJob, type Job } from "@/lib/audio/queue";
import { slicePcm, splitByPauses, type Cut } from "@/lib/audio/segment";
import { chunkText, estimateSeconds, formatTime } from "@/lib/audio/text";
import { encodeWav, gapFor, joinSegments } from "@/lib/audio/wav";
import { parseDialog, pickVoice, UNKNOWN } from "@/lib/dialog/parse";
import { DEFAULT_MODELS, LIMITS, PACES, VOICES, buildStyle } from "@/lib/gemini/config";
import { loadDraft, loadSettings } from "@/lib/storage/settings";
import type { CharacterSettings, DialogLine, LibraryItem, TimelineItem } from "@/types";

const SAMPLE = `Narator: Pagi itu suasana desa masih sangat sejuk.

Jaka: Ibu, saya berangkat dulu.

Ibu: Hati-hati di jalan, Nak.

Jaka: Iya, Bu. Doakan saya.

Narator: Jaka kemudian meninggalkan rumahnya.`;

interface Draft {
  script: string;
  gap: number;
  engine: "gemini" | "browser";
  batch: boolean;
  characters: Record<string, CharacterSettings>;
  /** Potongan yang sudah disetujui/diubah manual, per batch. */
  cuts: Record<string, Cut[]>;
}

const initial = (): Draft => {
  const old = loadDraft<Partial<Draft>>("ss-dialog-v2", loadDraft<Partial<Draft>>("ss-dialog", {}));
  return { script: old.script ?? "", gap: old.gap ?? 0.6, engine: "gemini", batch: true, characters: old.characters ?? {}, cuts: {} };
};

/** Lengkapi pengaturan untuk pembicara baru tanpa mengubah yang sudah ada. */
function assign(speakers: { id: string; name: string }[], saved: Record<string, CharacterSettings>) {
  const all: Record<string, CharacterSettings> = {};
  const used = new Set(speakers.flatMap((s) => (saved[s.id] ? [saved[s.id].voice] : [])));
  const { language, model } = loadSettings();
  speakers.forEach(({ id, name }, i) => {
    if (saved[id]) {
      all[id] = { ...saved[id], name, model: saved[id].model ?? model };
      return;
    }
    const { gender, voice } = pickVoice(name, i, used, VOICES);
    used.add(voice);
    all[id] = { id, name, gender, voice, model, language, emotion: "", style: "natural", pace: "normal" };
  });
  return all;
}

interface BatchPlan extends Batch { job: Job; texts: string[] }

export function MultiDialogStudio() {
  const [draft, setDraft] = useStored<Draft>("ss-dialog-v3", initial);
  const [result, setResult] = useState<{ item: LibraryItem; key: string; lines: ExportLine[] } | null>(null);
  const [lineAudio, setLineAudio] = useState<{ blob: Blob; name: string; nonce: number } | null>(null);
  const [seek, setSeek] = useState<{ time: number; nonce: number } | null>(null);
  const [trim, setTrim] = useState<{ key: string; pcm: Int16Array; texts: string[]; cuts: Cut[] } | null>(null);
  const [models, setModels] = useState<string[]>(DEFAULT_MODELS);
  const queue = useQueue();
  const browser = useBrowserSpeech();
  const toast = useToast();
  const trimBox = useRef<HTMLElement>(null);

  useEffect(() => {
    trimBox.current?.scrollIntoView({ block: "nearest" });
  }, [trim?.key]);

  useEffect(() => {
    fetch("/api/tts/voices").then((r) => r.json()).then((d) => d.models && setModels(d.models)).catch(() => {});
  }, []);

  // Simpan profil suara yang sudah ditetapkan agar tidak berpindah saat naskah berubah.
  useEffect(() => {
    if (!draft) return;
    const { speakers } = parseDialog(draft.script);
    if (speakers.some((s) => !draft.characters[s.id]?.model)) {
      setDraft({ ...draft, characters: { ...draft.characters, ...assign(speakers, draft.characters) } });
    }
  }, [draft, setDraft]);
  if (!draft) return null;

  const offline = draft.engine === "browser";
  const defaultModel = loadSettings().model;
  const { lines, speakers, errors } = parseDialog(draft.script);
  const settings = assign(speakers, draft.characters);
  const characters = speakers.map((s) => settings[s.id]);
  const byId = (id: string) => settings[id];
  const patch = (id: string, change: Partial<CharacterSettings>) =>
    setDraft({ ...draft, characters: { ...draft.characters, [id]: { ...settings[id], ...change } } });

  const job = (speakerId: string, text: string) => {
    const c = byId(speakerId);
    return makeJob("multi-dialog", { text, voice: c.voice, language: c.language, model: c.model, style: buildStyle(c.style, c.pace, c.emotion) });
  };
  /** Audio yang dibuat sendiri untuk satu dialog (selalu didahulukan daripada potongan batch). */
  const solo = lines.map((l) => chunkText(l.text, LIMITS.chunkChars).map((c) => job(l.speakerId, c.text)));
  const soloDone = (i: number) => solo[i].every((j) => queue.done.has(j.key));
  const batches: BatchPlan[] = (draft.batch ? planBatches(lines, LIMITS.chunkChars) : [])
    .filter((b) => b.lines.length > 1)
    .map((b) => ({ ...b, job: job(b.speakerId, b.text), texts: b.lines.map((i) => lines[i].text) }));
  const batchOf = new Map(batches.flatMap((b) => b.lines.map((i) => [i, b] as const)));
  const jobs: Job[] = [
    ...batches.filter((b) => !b.lines.every(soloDone)).map((b) => b.job),
    ...lines.flatMap((_, i) => (batchOf.has(i) ? [] : solo[i])),
  ];
  const doneCount = jobs.filter((j) => queue.done.has(j.key)).length;

  const fingerprint = JSON.stringify([draft.script, draft.gap, characters, draft.cuts, draft.batch]);
  const fresh = result && result.key === fingerprint ? result : null;

  // Sebelum audio dibuat, waktu hanyalah perkiraan.
  let clock = 0;
  const times = fresh?.item.timeline ?? lines.map((line, i) => {
    const c = byId(line.speakerId);
    const start = clock + gapFor(line.manualStart, clock, draft.gap, i === 0);
    clock = start + Math.max(1.2, estimateSeconds(line.text, PACES.find((p) => p.id === c.pace)!.factor));
    return { start, end: clock };
  });
  const total = times.length ? times[times.length - 1].end : 0;

  const lineState = (i: number): SegmentState => {
    const keys = soloDone(i) ? [] : batchOf.has(i) ? [batchOf.get(i)!.job.key] : solo[i].map((j) => j.key);
    if (keys.every((k) => queue.done.has(k))) return "completed";
    return keys.map((k) => queue.states[k]).find((s) => s && s !== "completed") ?? "pending";
  };
  const join = (parts: Int16Array[]) => joinSegments(parts.map((pcm, i) => ({ pcm, gapBefore: i ? 0.25 : 0 }))).pcm;

  /** Audio per dialog. Potongan batch yang meragukan membuka editor dan mengembalikan null. */
  async function collect(cuts: Record<string, Cut[]>): Promise<Int16Array[] | null> {
    const out: Int16Array[] = new Array(lines.length);
    for (let i = 0; i < lines.length; i++) {
      const batch = batchOf.get(i);
      if (soloDone(i) || !batch) {
        const parts = await Promise.all(solo[i].map((j) => queue.load(j.key)));
        if (parts.some((p) => !p)) return null;
        out[i] = join(parts as Int16Array[]);
        continue;
      }
      const audio = await queue.load(batch.job.key);
      if (!audio) return null;
      let use = cuts[batch.job.key];
      if (!use) {
        const split = splitByPauses(audio, batch.texts);
        if (!split.ok) {
          setTrim({ key: batch.job.key, pcm: audio, texts: batch.texts, cuts: split.cuts });
          toast("Ada potongan yang perlu dicek. Periksa di editor potong.", "info");
          return null;
        }
        use = split.cuts;
      }
      out[i] = slicePcm(audio, use[batch.lines.indexOf(i)]);
    }
    return out;
  }

  async function assemble(cuts: Record<string, Cut[]>, key: string) {
    const pieces = await collect(cuts);
    if (!pieces) return;
    let end = 0;
    const segments = pieces.map((pcm, i) => {
      const gapBefore = gapFor(lines[i].manualStart, end, draft!.gap, i === 0);
      end += gapBefore + pcm.length / 24000;
      return { pcm, gapBefore };
    });
    const { pcm, spans } = joinSegments(segments);
    const timeline: TimelineItem[] = lines.map((line, i) => ({
      speakerId: line.speakerId, speakerName: byId(line.speakerId).name, text: line.text, manual: line.manualStart !== null, ...spans[i],
    }));
    const { item, saved } = await createProject("multi", `Dialog: ${lines[0].text.slice(0, 40)}`, pcm, timeline);
    setResult({ item, key, lines: timeline.map((t, i) => ({ ...t, pcm: pieces[i], voice: byId(t.speakerId).voice, model: byId(t.speakerId).model })) });
    setSeek(null);
    toast(saved ? "Dialog selesai dan tersimpan di Library." : "Audio selesai, tetapi gagal disimpan di Library.", saved ? "success" : "error");
  }

  async function generate() {
    const problem = !lines.length ? "Naskah dialog masih kosong atau formatnya belum dikenali."
      : errors.length ? `Perbaiki naskah dulu. ${errors[0]}`
      : lines.length > LIMITS.maxDialogLines ? `Maksimal ${LIMITS.maxDialogLines} giliran per proyek.`
      : draft!.script.length > LIMITS.maxTotalChars ? "Naskah terlalu panjang." : "";
    if (problem) return toast(problem, "error");
    setLineAudio(null);
    setTrim(null);
    if (!(await queue.run(jobs))) return;
    await assemble(draft!.cuts, fingerprint);
  }

  const saveCuts = async (cuts: Cut[]) => {
    const next = { ...draft.cuts, [trim!.key]: cuts };
    setTrim(null);
    setDraft({ ...draft, cuts: next });
    // Lanjut merakit bila semua audio sudah ada; batch lain yang meragukan akan dibuka berikutnya.
    if (jobs.every((j) => queue.done.has(j.key))) {
      await assemble(next, JSON.stringify([draft.script, draft.gap, characters, next, draft.batch]));
    }
  };

  async function editCuts(i: number) {
    const batch = batchOf.get(i)!;
    const audio = await queue.load(batch.job.key);
    if (!audio) return;
    setTrim({ key: batch.job.key, pcm: audio, texts: batch.texts, cuts: draft!.cuts[batch.job.key] ?? splitByPauses(audio, batch.texts).cuts });
  }

  /** Buat satu dialog sendiri (1 permintaan) lalu putar. */
  async function makeLine(i: number) {
    const audio = await queue.run(solo[i]);
    if (!audio) return;
    setLineAudio({ blob: new Blob([encodeWav(join(audio))], { type: "audio/wav" }), name: `${i + 1}. ${byId(lines[i].speakerId).name}`, nonce: Date.now() });
  }

  const utterance = (line: DialogLine) => {
    const c = byId(line.speakerId);
    return {
      text: line.text, lang: c.language, rate: PACES.find((p) => p.id === c.pace)!.factor,
      pitch: (c.style === "ceria" ? 1.15 : c.style === "sedih" ? 0.85 : 1) + (c.gender === "female" ? 0.15 : -0.18),
    };
  };
  const speakLines = (list: DialogLine[]) => browser.speak(list.map(utterance), (m) => toast(m, "error"));

  const playLine = async (i: number) => {
    if (offline) return speakLines([lines[i]]);
    if (fresh) return setSeek({ time: times[i].start, nonce: Date.now() });
    const batch = batchOf.get(i);
    if (soloDone(i) || !batch || !queue.done.has(batch.job.key)) return makeLine(i);
    const audio = await queue.load(batch.job.key);
    if (!audio) return;
    const cut = (draft.cuts[batch.job.key] ?? splitByPauses(audio, batch.texts).cuts)[batch.lines.indexOf(i)];
    setLineAudio({ blob: new Blob([encodeWav(slicePcm(audio, cut))], { type: "audio/wav" }), name: `${i + 1}. ${byId(lines[i].speakerId).name}`, nonce: Date.now() });
  };

  const regenerate = async (i: number) => {
    await queue.forget(solo[i].map((j) => j.key));
    setResult(null);
    await makeLine(i);
  };

  function exportZip(mode: ExportMode) {
    const name = fresh!.item.name;
    downloadBlob(new Blob([buildZip(name, fresh!.lines, mode) as BlobPart], { type: "application/zip" }), `${safeFileName(name)} ${mode}.zip`);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-5">
        <CloudProjects type="multi" data={draft} defaultName={lines[0]?.text.slice(0, 40) || "Proyek dialog"}
          onSync={() => queue.sync([...batches.map((b) => b.job.key), ...solo.flat().map((j) => j.key)])}
          onOpen={(data) => { setResult(null); setTrim(null); setLineAudio(null); setDraft({ ...initial(), characters: {}, script: "", ...(data as Partial<Draft>) }); }} />
        <section className="card space-y-3">
          <label htmlFor="script" className="font-semibold text-slate-900">Naskah dialog</label>
          <p className="text-xs text-slate-500">Contoh: <code className="text-indigo-600">Jaka: teks</code>, <code className="text-indigo-600">[NARATOR] teks</code>, atau <code className="text-indigo-600">[00:05] Ibu: teks</code>.</p>
          <textarea id="script" rows={10} className="field resize-y leading-relaxed" value={draft.script} onChange={(e) => setDraft({ ...draft, script: e.target.value })}
            placeholder={"Narator: Pagi itu desa masih sejuk.\nJaka: Ibu, saya berangkat dulu.\nIbu: Hati-hati di jalan, Nak."} />
          {errors.length > 0 && <ul role="alert" className="space-y-1 text-xs text-rose-600">{errors.slice(0, 4).map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-soft" onClick={() => setDraft({ ...draft, script: SAMPLE })}>Contoh naskah</button>
            <button className="btn btn-soft" onClick={() => setDraft({ ...draft, script: "", cuts: {} })}>Hapus</button>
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
          {!offline && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-indigo-600" checked={draft.batch} onChange={(e) => setDraft({ ...draft, batch: e.target.checked })} />
              <span>Batch per karakter (hemat kuota)<span className="block text-xs text-slate-500">Beberapa dialog dibuat dalam satu permintaan lalu dipotong otomatis.</span></span>
            </label>
          )}
        </section>

        <section className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-900">Suara karakter ({characters.length})</h2>
            <button className="btn btn-soft" disabled={queue.busy || !characters.length}
              onClick={() => setDraft({ ...draft, characters: Object.fromEntries(Object.entries(draft.characters).filter(([, c]) => c.locked)) })}>Atur ulang</button>
          </div>
          {speakers.some((s) => s.id === UNKNOWN) && <p className="text-xs text-amber-700">Ada baris tanpa nama pembicara. Tambahkan &quot;Nama:&quot; di awal baris itu.</p>}
          {!characters.length && <p className="text-xs text-slate-500">Karakter muncul otomatis dari naskah.</p>}
          {characters.map((c, i) => (
            <CharacterCard key={c.id} character={c} open={i === 0} defaultModel={defaultModel} models={models} onChange={(change) => patch(c.id, change)} />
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
        {trim && (
          <section ref={trimBox} className="card space-y-2 border-amber-300">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Cek potongan</h2>
              <button className="btn btn-soft" onClick={() => setTrim(null)}>Tutup</button>
            </div>
            <p className="text-xs text-slate-500">Dengarkan tiap potongan. Geser bila kata terpotong atau masuk ke dialog lain.</p>
            <TrimEditor key={trim.key} pcm={trim.pcm} texts={trim.texts} initial={trim.cuts} onSave={saveCuts} />
          </section>
        )}
        {fresh && <AudioPlayer key={fresh.item.id} blob={fresh.item.blob} name={fresh.item.name} duration={fresh.item.duration} timeline={fresh.item.timeline} seek={seek} />}
        {fresh && (
          <section className="card">
            <h2 className="mb-2 font-semibold text-slate-900">Ekspor ZIP (WAV + metadata JSON)</h2>
            <div className="grid gap-2 sm:grid-cols-3">
              {([["character", "Per karakter"], ["dialog", "Per dialog"], ["multitrack", "Multitrack"]] as const).map(([mode, label]) => (
                <button key={mode} className="btn btn-soft" onClick={() => exportZip(mode)}><Download className="h-4 w-4" /> {label}</button>
              ))}
            </div>
          </section>
        )}
        {result && !fresh && <p className="text-xs text-amber-700">Naskah atau pengaturan berubah. Tekan tombol utama untuk merakit audio baru.</p>}
        {lineAudio && !fresh && !offline && <AudioPlayer key={lineAudio.nonce} blob={lineAudio.blob} name={lineAudio.name} duration={(lineAudio.blob.size - 44) / 48000} autoPlay />}

        <section className="card">
          <h2 className="font-semibold text-slate-900">Timeline dialog</h2>
          <p className="mb-3 text-xs text-slate-500">
            {lines.length ? `${lines.length} giliran · ${fresh ? "durasi" : "perkiraan"} ${formatTime(total)}` : "Isi naskah atau pakai contoh naskah."}
          </p>
          <ol className="max-h-[560px] space-y-2 overflow-y-auto">
            {lines.map((line, i) => (
              <li key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-md border px-2 py-0.5 font-bold ${colorFor(line.speakerId).chip}`}>{byId(line.speakerId).name}</span>
                  <span className="font-mono text-slate-600">{formatTime(times[i].start)} – {formatTime(times[i].end)}</span>
                  {!offline && <span className={lineState(i) === "completed" ? "text-emerald-600" : "text-slate-500"}>{STATE_LABEL[lineState(i)]}</span>}
                  {fresh && line.manualStart !== null && times[i].start - line.manualStart > 0.5 && <span className="text-amber-700">digeser agar tidak bertumpuk</span>}
                </div>
                <p className="mt-1 break-words text-sm leading-relaxed">{line.text}</p>
                <div className="mt-1 flex justify-end gap-1">
                  <button className="icon-btn bg-white text-indigo-600" aria-label={`Putar giliran ${i + 1}`} disabled={queue.busy} onClick={() => playLine(i)}><Volume2 className="h-4 w-4" /></button>
                  {!offline && batchOf.has(i) && !soloDone(i) && queue.done.has(batchOf.get(i)!.job.key) && (
                    <button className="icon-btn bg-white" aria-label={`Atur potongan giliran ${i + 1}`} disabled={queue.busy} onClick={() => editCuts(i)}><Scissors className="h-4 w-4" /></button>
                  )}
                  {!offline && lineState(i) === "completed" && (
                    <button className="icon-btn bg-white" aria-label={`Buat ulang giliran ${i + 1}`} disabled={queue.busy} onClick={() => regenerate(i)}><RotateCcw className="h-4 w-4" /></button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
