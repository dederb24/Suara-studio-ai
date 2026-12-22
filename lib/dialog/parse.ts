import type { DialogLine, Gender } from "@/types";

const TIME = /^[[(]?\s*(\d{1,3}:\d{2}(?::\d{2})?)\s*[\])]?\s*[-–—]?\s*/;
const BRACKET = /^\[\s*([^\]]{1,40}?)\s*\]\s*[:：-]?\s*(.*)$/;
const COLON = /^([^:：]{1,40})[:：](?!\/\/)\s*(.*)$/;

export const UNKNOWN = "tidak dikenal";
export const speakerKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ").replace(/^karakter\s+/, "");

export function parseTime(value: string): number {
  return value.split(":").map(Number).reduce((total, part) => total * 60 + part, 0);
}

/** Nama pembicara: pendek, tanpa tanda baca kalimat, dan diawali huruf besar bila lebih dari satu kata. */
function looksLikeName(label: string): boolean {
  const words = label.trim().split(/\s+/);
  if (!/^\p{L}/u.test(label.trim()) || words.length > 4 || /[,!?;"“”]/.test(label)) return false;
  return words.length === 1 || words.every((w) => /^[\p{Lu}\p{N}(]/u.test(w));
}

export interface ParseResult {
  lines: DialogLine[];
  speakers: { id: string; name: string }[];
  errors: string[];
}

export function parseDialog(raw: string): ParseResult {
  const lines: DialogLine[] = [];
  const speakers = new Map<string, string>();
  const errors: string[] = [];
  let pending: { name: string; manualStart: number | null; row: number } | null = null;
  let afterBlank = true;

  const add = (name: string, text: string, manualStart: number | null) => {
    const id = speakerKey(name);
    if (!speakers.has(id)) speakers.set(id, name.trim());
    lines.push({ index: lines.length, speakerId: id, text, manualStart });
  };

  raw.split(/\r?\n/).forEach((source, i) => {
    let rest = source.trim();
    if (!rest) {
      afterBlank = true;
      return;
    }
    let manualStart: number | null = null;
    const time = rest.match(TIME);
    if (time) {
      manualStart = parseTime(time[1]);
      rest = rest.slice(time[0].length).trim();
    }
    const bracket = rest.match(BRACKET);
    const colon = bracket ? null : rest.match(COLON);
    const match = bracket ?? (colon && looksLikeName(colon[1]) ? colon : null);

    if (match) {
      if (pending) errors.push(`Baris ${pending.row}: dialog ${pending.name} kosong.`);
      pending = null;
      const [, name, text] = match;
      if (text.trim()) add(name, text.trim(), manualStart);
      else pending = { name, manualStart, row: i + 1 };
    } else if (pending) {
      add(pending.name, rest, pending.manualStart ?? manualStart);
      pending = null;
    } else if (lines.length && !afterBlank && !time) {
      lines[lines.length - 1].text += ` ${rest}`;
    } else {
      add("Tidak dikenal", rest, manualStart);
    }
    afterBlank = false;
  });
  const last = pending as { name: string; row: number } | null;
  if (last) errors.push(`Baris ${last.row}: dialog ${last.name} kosong.`);
  return { lines, speakers: [...speakers].map(([id, name]) => ({ id, name })), errors };
}

const FEMALE = /\b(ibu|bu|mama|bunda|umi|nenek|kakak perempuan|mbak|neng|nona|nyonya|putri|siti|dewi|sari)\b/i;
const MALE = /\b(ayah|bapak|pak|papa|abi|kakek|mas|bang|abang|tuan|budi|jaka|joko|andi)\b/i;

export const guessGender = (name: string, fallback: Gender): Gender => (FEMALE.test(name) ? "female" : MALE.test(name) ? "male" : fallback);

/** Pilih voice yang belum dipakai; berulang hanya jika semua voice sejenis sudah terpakai. */
export function pickVoice(name: string, order: number, used: Set<string>, voices: { name: string; gender: Gender }[]) {
  const narrator = /narator|narrator/i.test(name);
  const gender = guessGender(name, narrator || order % 2 ? "male" : "female");
  const preferred = narrator ? ["Charon", "Rasalgethi"] : gender === "female" ? ["Kore", "Aoede", "Leda", "Sulafat"] : ["Puck", "Orus", "Fenrir", "Achird"];
  const pool = [...preferred, ...voices.filter((v) => v.gender === gender).map((v) => v.name)];
  return { gender, voice: pool.find((v) => !used.has(v)) ?? pool[order % pool.length] };
}
