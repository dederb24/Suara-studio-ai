import { encodeMp3 } from "@/lib/audio/mp3";
import { decodeOwnWav } from "@/lib/audio/wav";

export const safeFileName = (name: string) => name.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 60) || "SuaraStudio";

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadAudio(wav: Blob, name: string, format: "wav" | "mp3", kbps: number) {
  const file = `${safeFileName(name)}.${format}`;
  if (format === "wav") return downloadBlob(wav, file);
  const parts = await encodeMp3(decodeOwnWav(await wav.arrayBuffer()), kbps);
  downloadBlob(new Blob(parts as BlobPart[], { type: "audio/mpeg" }), file);
}
