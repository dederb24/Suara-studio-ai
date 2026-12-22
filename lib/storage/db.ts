import type { LibraryItem } from "@/types";

const STORE = "audio";
const SEGMENTS = "segments";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("suarastudio", 2);
    req.onupgradeneeded = () => {
      const names = req.result.objectStoreNames;
      if (!names.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
      if (!names.contains(SEGMENTS)) req.result.createObjectStore(SEGMENTS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>, name = STORE): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const req = work(tx.objectStore(name));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveAudio = (item: LibraryItem) => run("readwrite", (s) => s.put(item));
export const deleteAudio = (id: string) => run("readwrite", (s) => s.delete(id));
export const listAudio = async () => ((await run("readonly", (s) => s.getAll())) as LibraryItem[]).sort((a, b) => b.createdAt - a.createdAt);

/** Checkpoint Smart Resume: audio PCM per potongan, kuncinya sidik isi (teks, voice, gaya, bahasa). */
export const putSegment = (key: string, pcm: Int16Array) => run("readwrite", (s) => s.put(pcm, key), SEGMENTS);
export const getSegment = (key: string) => run<Int16Array | undefined>("readonly", (s) => s.get(key), SEGMENTS);
export const deleteSegment = (key: string) => run("readwrite", (s) => s.delete(key), SEGMENTS);
export const segmentKeys = async () => (await run("readonly", (s) => s.getAllKeys(), SEGMENTS)) as string[];
export const clearSegments = () => run("readwrite", (s) => s.clear(), SEGMENTS);
