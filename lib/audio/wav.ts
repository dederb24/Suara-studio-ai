export const SAMPLE_RATE = 24000;

export function bytesToPcm(bytes: ArrayBuffer): Int16Array {
  const view = new DataView(bytes);
  const out = new Int16Array(Math.floor(bytes.byteLength / 2));
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true);
  return out;
}

export function encodeWav(pcm: Int16Array, sampleRate = SAMPLE_RATE): ArrayBuffer {
  const dataLength = pcm.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataLength, true);
  pcm.forEach((s, i) => view.setInt16(44 + i * 2, s, true));
  return buffer;
}

/** Membaca WAV buatan aplikasi ini (header 44 byte, mono 16-bit). */
export const decodeOwnWav = (wav: ArrayBuffer) => bytesToPcm(wav.slice(44));

export interface Segment {
  pcm: Int16Array;
  /** Jeda hening sebelum segmen, dalam detik. */
  gapBefore: number;
}

export function joinSegments(segments: Segment[], sampleRate = SAMPLE_RATE) {
  const gaps = segments.map((s) => Math.round(Math.max(0, s.gapBefore) * sampleRate));
  const total = segments.reduce((n, s, i) => n + gaps[i] + s.pcm.length, 0);
  const pcm = new Int16Array(total);
  const spans: { start: number; end: number }[] = [];
  let offset = 0;
  segments.forEach((s, i) => {
    offset += gaps[i];
    pcm.set(s.pcm, offset);
    spans.push({ start: offset / sampleRate, end: (offset + s.pcm.length) / sampleRate });
    offset += s.pcm.length;
  });
  return { pcm, spans };
}

export const MAX_SILENCE = 60;

/** Waktu manual ditepati jika bisa; jika audio sebelumnya masih berjalan, giliran digeser (tidak ditumpuk). */
export function gapFor(manualStart: number | null, previousEnd: number, defaultGap: number, isFirst: boolean): number {
  const minimum = isFirst ? 0 : defaultGap;
  if (manualStart === null) return minimum;
  return Math.min(MAX_SILENCE, Math.max(manualStart - previousEnd, minimum));
}
