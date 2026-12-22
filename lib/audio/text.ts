export const WORDS_PER_SECOND = 2.3;

export const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** Untuk teks tanpa spasi (mis. Jepang) dipakai perkiraan per karakter. */
export function estimateSeconds(text: string, factor = 1): number {
  const cjk = (text.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) ?? []).length;
  const rest = text.replace(/[\u3040-\u30ff\u4e00-\u9fff]/g, " ");
  return (countWords(rest) / WORDS_PER_SECOND + cjk / 6) / factor;
}

/** Pecah di batas paragraf, lalu kalimat, lalu kata; tag <...> tidak dipotong bila memungkinkan. */
export function chunkText(text: string, max: number): { text: string; paragraphStart: boolean }[] {
  const chunks: { text: string; paragraphStart: boolean }[] = [];
  for (const paragraph of text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    const sentences = paragraph.match(/[\s\S]+?(?:[.!?…؟。！？]+["'”’)]*(?=\s|$)|[。！？]|$)/g) ?? [paragraph];
    let current = "";
    let first = true;
    const push = () => {
      if (current.trim()) {
        chunks.push({ text: current.trim(), paragraphStart: first });
        first = false;
      }
      current = "";
    };
    for (let sentence of sentences) {
      if ((current + sentence).length > max) push();
      while (sentence.length > max) {
        const space = sentence.lastIndexOf(" ", max);
        const cut = space > max / 2 ? space : max;
        current = sentence.slice(0, cut);
        push();
        sentence = sentence.slice(cut);
      }
      current += sentence;
    }
    push();
  }
  return chunks;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
