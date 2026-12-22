import type { DialogLine } from "@/types";

const TIME = /^[[(]?\s*(\d{1,3}:\d{2}(?::\d{2})?)\s*[\])]?\s*[-–—]?\s*/;
const norm = (s: string) => s.trim().toLowerCase().replace(/^karakter\s+/, "");

export function parseTime(value: string): number {
  return value.split(":").map(Number).reduce((total, part) => total * 60 + part, 0);
}

export interface ParseResult {
  lines: DialogLine[];
  errors: string[];
}

export function parseDialog(raw: string, characters: { id: string; name: string }[]): ParseResult {
  const lines: DialogLine[] = [];
  const errors: string[] = [];
  raw.split(/\r?\n/).forEach((source, i) => {
    let rest = source.trim();
    if (!rest) return;
    let manualStart: number | null = null;
    const time = rest.match(TIME);
    if (time) {
      manualStart = parseTime(time[1]);
      rest = rest.slice(time[0].length).trim();
    }
    const match = rest.match(/^([^:：]{1,40})[:：]\s*(.*)$/);
    const label = match ? norm(match[1]) : "";
    const found = characters.find((c) => label === c.id.toLowerCase()) ?? characters.find((c) => label === norm(c.name));
    if (match && found) {
      const text = match[2].trim();
      if (!text) errors.push(`Baris ${i + 1}: dialog kosong.`);
      else lines.push({ index: lines.length, speakerId: found.id, text, manualStart });
    } else if (match && !time && lines.length && match[1].trim().split(/\s+/).length > 2) {
      // Kalimat lanjutan yang kebetulan mengandung titik dua.
      lines[lines.length - 1].text += ` ${rest}`;
    } else if (match) {
      errors.push(`Baris ${i + 1}: karakter "${match[1].trim()}" tidak dikenal.`);
    } else if (lines.length && !time) {
      lines[lines.length - 1].text += ` ${rest}`;
    } else {
      errors.push(`Baris ${i + 1}: gunakan format "A: teks".`);
    }
  });
  return { lines, errors };
}
