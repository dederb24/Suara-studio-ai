export const PAUSE = " <long pause> ";
export const MAX_BATCH_LINES = 8;

export interface Batch {
  speakerId: string;
  /** Indeks dialog asli, berurutan. */
  lines: number[];
  text: string;
}

/**
 * Kelompokkan dialog per karakter. Pengisian dimulai dari awal, sehingga menambah
 * dialog di akhir naskah tidak mengubah batch yang sudah jadi.
 * Dialog yang terlalu panjang tidak ikut batch (dibuat sendiri).
 */
export function planBatches(lines: { speakerId: string; text: string }[], maxChars: number, maxLines = MAX_BATCH_LINES): Batch[] {
  const batches: Batch[] = [];
  const open = new Map<string, Batch>();
  lines.forEach((line, i) => {
    if (line.text.length > maxChars) {
      open.delete(line.speakerId);
      return;
    }
    const current = open.get(line.speakerId);
    if (current && current.lines.length < maxLines && current.text.length + PAUSE.length + line.text.length <= maxChars) {
      current.lines.push(i);
      current.text += PAUSE + line.text;
    } else {
      const batch = { speakerId: line.speakerId, lines: [i], text: line.text };
      open.set(line.speakerId, batch);
      batches.push(batch);
    }
  });
  return batches;
}
