"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Pause, Play, SkipBack, SkipForward, Square, Volume2 } from "lucide-react";
import { colorFor } from "@/components/audio/colors";
import { useToast } from "@/components/ui/Toast";
import { downloadAudio } from "@/lib/audio/download";
import { formatTime } from "@/lib/audio/text";
import { loadSettings } from "@/lib/storage/settings";
import type { TimelineItem } from "@/types";

interface Props {
  blob: Blob;
  name: string;
  duration: number;
  timeline?: TimelineItem[];
  autoPlay?: boolean;
  seek?: { time: number; nonce: number } | null;
}

export function AudioPlayer({ blob, name, duration, timeline, autoPlay, seek }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string>();
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [encoding, setEncoding] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    setTime(0);
    setPlaying(false);
    return () => URL.revokeObjectURL(next);
  }, [blob]);

  useEffect(() => {
    if (audio.current) {
      audio.current.volume = volume;
      audio.current.playbackRate = rate;
    }
  }, [volume, rate, url]);

  const play = () => audio.current?.play().catch(() => setPlaying(false));
  const jump = (t: number) => {
    if (!audio.current) return;
    audio.current.currentTime = t;
    setTime(t);
  };

  useEffect(() => {
    if (seek && url) {
      jump(seek.time);
      play();
    }
  }, [seek, url]);

  const current = timeline?.reduce((found, item, i) => (time + 0.05 >= item.start ? i : found), 0) ?? 0;
  const goto = (i: number) => {
    const item = timeline?.[i];
    if (item) jump(item.start);
  };

  async function download(format: "wav" | "mp3") {
    try {
      if (format === "mp3") setEncoding(true);
      await downloadAudio(blob, name, format, loadSettings().mp3Kbps);
    } catch {
      toast("Gagal menyiapkan unduhan.", "error");
    } finally {
      setEncoding(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <audio ref={audio} src={url} autoPlay={autoPlay} preload="auto"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
      <p className="truncate text-sm font-semibold text-slate-900">{name}</p>

      {timeline && duration > 0 && (
        <div className="relative h-7 overflow-hidden rounded-lg bg-slate-100" aria-label="Timeline percakapan">
          {timeline.map((item, i) => (
            <button key={i} onClick={() => { jump(item.start); play(); }} title={`${item.speakerName}: ${item.text}`}
              aria-label={`Putar giliran ${i + 1}, ${item.speakerName}`}
              className={`absolute inset-y-0 ${colorFor(item.speakerId).bar} ${i === current ? "opacity-100" : "opacity-50"}`}
              style={{ left: `${(item.start / duration) * 100}%`, width: `${((item.end - item.start) / duration) * 100}%` }} />
          ))}
          <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-slate-900" style={{ left: `${(time / duration) * 100}%` }} />
        </div>
      )}

      <input type="range" aria-label="Posisi audio" className="w-full accent-indigo-600" min={0} max={duration || 1} step={0.01}
        value={Math.min(time, duration)} onChange={(e) => jump(Number(e.target.value))} />
      <div className="flex justify-between font-mono text-xs text-slate-500"><span>{formatTime(time)}</span><span>{formatTime(duration)}</span></div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {timeline && <button className="icon-btn" aria-label="Dialog sebelumnya" onClick={() => goto(Math.max(0, current - 1))}><SkipBack className="h-4 w-4" /></button>}
          <button className="btn btn-primary" onClick={() => (playing ? audio.current?.pause() : play())}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {playing ? "Jeda" : "Putar"}
          </button>
          <button className="icon-btn" aria-label="Stop" onClick={() => { audio.current?.pause(); jump(0); }}><Square className="h-4 w-4" /></button>
          {timeline && <button className="icon-btn" aria-label="Dialog berikutnya" disabled={current >= timeline.length - 1} onClick={() => goto(current + 1)}><SkipForward className="h-4 w-4" /></button>}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-slate-500" />
            <input type="range" aria-label="Volume" className="w-20 accent-indigo-600" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
          </label>
          <select aria-label="Kecepatan pemutaran" className="field w-auto py-1.5" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            {[0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-green" onClick={() => download("wav")}><Download className="h-4 w-4" /> WAV</button>
        <button className="btn btn-soft" disabled={encoding} onClick={() => download("mp3")}>
          {encoding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} MP3
        </button>
      </div>
    </div>
  );
}
