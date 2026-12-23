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
    setCuts((list) => list.map((c, j) => (j !== i ? c : key === "start" ? { ...c, start: Math.min(value, c.end - 0.1) } : { ...c, end: Math.max(value, c.start + 0.1) })));

  return (
    <div className="space-y-3">
      <canvas ref={canvas} width={800} height={70} className="h-16 w-full rounded-lg bg-slate-100" />
      {cuts.map((c, i) => (
        <div key={i} className="rounded-xl border border-slate-200 p-2">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm">{texts[i]}</p>
            <button className="icon-btn" aria-label={`Dengarkan potongan ${i + 1}`} onClick={() => play(c)}><Play className="h-4 w-4" /></button>
          </div>
          {(["start", "end"] as const).map((key) => (
            <label key={key} className="flex items-center gap-2 text-xs text-slate-500">
              <span className="w-10">{key === "start" ? "Awal" : "Akhir"}</span>
              <input type="range" className="min-w-0 flex-1 accent-indigo-600" min={0} max={duration} step={0.02} value={c[key]} onChange={(e) => set(i, key, Number(e.target.value))} />
              <span className="w-12 text-right font-mono">{c[key].toFixed(2)}</span>
            </label>
          ))}
        </div>
      ))}
      <button className="btn btn-primary w-full" onClick={() => onSave(cuts)}><Check className="h-4 w-4" /> Potongan sudah benar</button>
    </div>
  );
}
