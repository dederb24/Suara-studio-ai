import { zipSync, strToU8 } from "fflate";
import { encodeWav, joinSegments, SAMPLE_RATE } from "@/lib/audio/wav";
import type { TimelineItem } from "@/types";

export type ExportMode = "character" | "dialog" | "multitrack";

export interface ExportLine extends TimelineItem {
  pcm: Int16Array;
  voice: string;
  model: string;
}

const clean = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().replace(/\s+/g, "_").slice(0, 30) || "Karakter";

/** ZIP berisi WAV (per karakter, per dialog, atau multitrack sepanjang timeline) dan metadata.json. */
export function buildZip(project: string, lines: ExportLine[], mode: ExportMode): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const fileOf: string[] = [];
  const speakers = [...new Set(lines.map((l) => l.speakerId))];
  const total = Math.ceil(Math.max(...lines.map((l) => l.end)) * SAMPLE_RATE);
  const add = (name: string, pcm: Int16Array) => (files[name] = new Uint8Array(encodeWav(pcm)));

  if (mode === "dialog") {
    lines.forEach((l, i) => {
      fileOf[i] = `${String(i + 1).padStart(3, "0")}_${clean(l.speakerName)}.wav`;
      add(fileOf[i], l.pcm);
    });
  } else {
    speakers.forEach((id, n) => {
      const own = lines.flatMap((l, i) => (l.speakerId === id ? [i] : []));
      // Nomor di depan hanya bila dua nama menghasilkan nama file yang sama.
      let name = `${clean(lines[own[0]].speakerName)}.wav`;
      if (files[name]) name = `${n + 1}_${name}`;
      own.forEach((i) => (fileOf[i] = name));
      if (mode === "character") {
        add(name, joinSegments(own.map((i, k) => ({ pcm: lines[i].pcm, gapBefore: k ? 0.6 : 0 }))).pcm);
      } else {
        const track = new Int16Array(total);
        own.forEach((i) => {
          const at = Math.round(lines[i].start * SAMPLE_RATE);
          track.set(lines[i].pcm.subarray(0, total - at), at);
        });
        add(name, track);
      }
    });
  }

  const metadata = {
    project,
    mode,
    sampleRate: SAMPLE_RATE,
    characters: speakers.map((id) => lines.find((l) => l.speakerId === id)!.speakerName),
    dialogues: lines.map(({ pcm, speakerId, ...l }, i) => ({ order: i + 1, ...l, duration: pcm.length / SAMPLE_RATE, file: fileOf[i] })),
  };
  files["metadata.json"] = strToU8(JSON.stringify(metadata, null, 2));
  return zipSync(files, { level: 0 });
}
