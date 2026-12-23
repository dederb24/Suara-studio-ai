"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Play } from "lucide-react";
import { slicePcm, type Cut } from "@/lib/audio/segment";
import { encodeWav, SAMPLE_RATE } from "@/lib/audio/wav";

interface Props {
  pcm: Int16Array;
  texts: string[];
  initial: Cut[];
  onSave: (cuts: Cut[]) => void;
}

const STEP = 0.05;

/** Kotak detik yang bisa diketik; koma atau titik sama-sama diterima. */
function TimeInput({ value, label, onChange }: { value: number; label: string; onChange: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  function commit() {
    const next = Number((text ?? "").replace(",", ".").trim());
    if (text?.trim() && Number.isFinite(next)) onChange(next);
    setText(null);
  }
  return (
    <input className="field w-24 text-center font-mono" type="text" inputMode="decimal" aria-label={label}
      value={text ?? value.toFixed(2)} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)}
      onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
  );
}

/** Potong manual: geser awal/akhir tiap dialog pada audio batch. Tidak memakai kuota. */
export function TrimEditor({ pcm, texts, initial, onSave }: Props) {
  const [cuts, setCuts] = useState(initial);
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const duration = pcm.length / SAMPLE_RATE;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    cuts.forEach((c, i) => {
      ctx.fillStyle = i % 2 ? "#d1fae5" : "#e0e7ff";
      ctx.fillRect((c.start / duration) * el.width, 0, ((c.end - c.start) / duration) * el.width, el.height);
    });
    ctx.fillStyle = "#4f46e5";
    const step = Math.ceil(pcm.length / el.width);
    for (let x = 0; x < el.width; x++) {
      let peak = 0;
      for (let i = x * step; i < Math.min(pcm.length, (x + 1) * step); i += 8) peak = Math.max(peak, Math.abs(pcm[i]));
      const h = (peak / 32768) * el.height;
      ctx.fillRect(x, (el.height - h) / 2, 1, Math.max(1, h));
    }
  }, [pcm, cuts, duration]);

  useEffect(() => () => audio.current?.pause(), []);

  function play(cut: Cut) {
    audio.current?.pause();
    const url = URL.createObjectURL(new Blob([encodeWav(slicePcm(pcm, cut))], { type: "audio/wav" }));
    const player = new Audio(url);
    player.onended = () => URL.revokeObjectURL(url);
    audio.current = player;
    player.play().catch(() => {});
  }

  const set = (i: number, key: keyof Cut, value: number) =>
    setCuts((list) => list.map((c, j) => {
      if (j !== i) return c;
      const v = Math.min(duration, Math.max(0, value));
      return key === "start" ? { ...c, start: Math.min(v, c.end - 0.1) } : { ...c, end: Math.max(v, c.start + 0.1) };
    }));

  return (
    <div className="space-y-3">
      <canvas ref={canvas} width={800} height={70} className="h-16 w-full rounded-lg bg-slate-100" />
      <p className="text-xs text-slate-500">Panjang audio: {duration.toFixed(2)} detik. Ketik angkanya, atau tekan − / + untuk geser {STEP.toFixed(2)} detik.</p>
      {cuts.map((c, i) => (
        <div key={i} className="rounded-xl border border-slate-200 p-2">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 break-words text-sm leading-relaxed text-slate-800">
              <span className="font-semibold text-indigo-600">{i + 1}. </span>{texts[i]}
              <span className="block text-xs text-slate-500">Durasi potongan {(c.end - c.start).toFixed(2)} detik</span>
            </p>
            <button className="icon-btn shrink-0 bg-indigo-50 text-indigo-600" aria-label={`Dengarkan potongan ${i + 1}`} onClick={() => play(c)}><Play className="h-4 w-4" /></button>
          </div>
          {(["start", "end"] as const).map((key) => {
            const name = key === "start" ? "Awal" : "Akhir";
            return (
              <div key={key} className="mt-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="w-10">{name}</span>
                  <button className="btn btn-soft" aria-label={`${name} ${i + 1} mundur`} onClick={() => set(i, key, c[key] - STEP)}>−</button>
                  <TimeInput value={c[key]} label={`${name} potongan ${i + 1} (detik)`} onChange={(v) => set(i, key, v)} />
                  <button className="btn btn-soft" aria-label={`${name} ${i + 1} maju`} onClick={() => set(i, key, c[key] + STEP)}>+</button>
                  <span>detik</span>
                </div>
                <input type="range" className="mt-1 w-full accent-indigo-600" aria-label={`${name} potongan ${i + 1} (geser)`} min={0} max={duration} step={0.01} value={c[key]} onChange={(e) => set(i, key, Number(e.target.value))} />
              </div>
            );
          })}
        </div>
      ))}
      <button className="btn btn-primary w-full" onClick={() => onSave(cuts)}><Check className="h-4 w-4" /> Potongan sudah benar</button>
    </div>
  );
}
