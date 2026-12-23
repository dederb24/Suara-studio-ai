import { SAMPLE_RATE } from "@/lib/audio/wav";

export interface Cut { start: number; end: number }
export interface SplitResult { cuts: Cut[]; ok: boolean }

const HOP = SAMPLE_RATE / 100; // 10 ms
const MIN_PAUSE = 45; // 0,45 dtk; jeda koma sekitar 0,25 dtk
const PAD = 8; // toleransi 80 ms agar kata tidak terpotong

function loudness(pcm: Int16Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < pcm.length; i += HOP) {
    let sum = 0;
    const end = Math.min(pcm.length, i + HOP);
    for (let j = i; j < end; j++) sum += pcm[j] * pcm[j];
    out.push(Math.sqrt(sum / (end - i)));
  }
  return out;
}

const weight = (text: string) => text.replace(/<[^>]*>/g, "").length + 8;

/**
 * Potong audio batch menjadi satu potongan per dialog berdasarkan jeda hening,
 * lalu periksa apakah durasinya sebanding dengan panjang teks.
 * ok = false berarti harus dicek manusia.
 */
export function splitByPauses(pcm: Int16Array, texts: string[]): SplitResult {
  const rms = loudness(pcm);
  const threshold = Math.max(120, rms.reduce((m, v) => Math.max(m, v), 0) * 0.025);
  const first = rms.findIndex((v) => v >= threshold);
  let last = rms.length - 1;
  while (last > 0 && rms[last] < threshold) last--;
  if (first < 0) return { cuts: texts.map(() => ({ start: 0, end: pcm.length / SAMPLE_RATE })), ok: false };

  const pauses: { from: number; to: number; length: number }[] = [];
  for (let i = first, from = -1; i <= last; i++) {
    if (rms[i] < threshold) {
      if (from < 0) from = i;
    } else if (from >= 0) {
      pauses.push({ from, to: i, length: i - from });
      from = -1;
    }
  }

  const need = texts.length - 1;
  const long = pauses.filter((p) => p.length >= MIN_PAUSE).sort((a, b) => b.length - a.length);
  let ok = long.length >= need;
  // Jeda pemisah harus jelas lebih panjang daripada jeda berikutnya.
  if (ok && need > 0 && long[need] && long[need].length > long[need - 1].length * 0.8) ok = false;

  let chosen = long.slice(0, need).sort((a, b) => a.from - b.from);
  if (chosen.length < need) {
    // Tebakan awal untuk diperbaiki manual: bagi sebanding panjang teks.
    const total = texts.reduce((n, t) => n + weight(t), 0);
    let acc = 0;
    chosen = texts.slice(0, -1).map((t) => {
      acc += weight(t);
      const at = Math.round(first + ((last - first) * acc) / total);
      return { from: at, to: at, length: 0 };
    });
  }

  const cuts = texts.map((_, i) => {
    const from = i === 0 ? first : chosen[i - 1].to;
    const to = i === need ? last + 1 : chosen[i].from;
    return {
      start: (Math.max(0, from - PAD) * HOP) / SAMPLE_RATE,
      end: Math.min(pcm.length, (to + PAD) * HOP) / SAMPLE_RATE,
    };
  });

  if (ok && texts.length > 1) {
    const rate = cuts.reduce((n, c) => n + c.end - c.start, 0) / texts.reduce((n, t) => n + weight(t), 0);
    ok = cuts.every((c, i) => {
      const ratio = (c.end - c.start) / (weight(texts[i]) * rate);
      return ratio > 0.5 && ratio < 1.9;
    });
  }
  return { cuts, ok };
}

export const slicePcm = (pcm: Int16Array, cut: Cut) =>
  pcm.slice(Math.max(0, Math.round(cut.start * SAMPLE_RATE)), Math.min(pcm.length, Math.round(cut.end * SAMPLE_RATE)));
