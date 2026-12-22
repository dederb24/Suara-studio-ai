import { encodeWav, SAMPLE_RATE } from "@/lib/audio/wav";
import { saveAudio } from "@/lib/storage/db";
import type { LibraryItem, ProjectType, TimelineItem } from "@/types";

/** Bungkus PCM jadi WAV lalu simpan ke Library. Audio tetap dikembalikan walau penyimpanan gagal. */
export async function createProject(type: ProjectType, name: string, pcm: Int16Array, timeline?: TimelineItem[]) {
  const item: LibraryItem = {
    id: crypto.randomUUID(),
    name,
    type,
    createdAt: Date.now(),
    duration: pcm.length / SAMPLE_RATE,
    blob: new Blob([encodeWav(pcm)], { type: "audio/wav" }),
    timeline,
  };
  let saved = true;
  await saveAudio(item).catch(() => (saved = false));
  return { item, saved };
}
