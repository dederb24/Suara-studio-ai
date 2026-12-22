import type { LibraryItem } from "@/types";

const STORE = "audio";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("suarastudio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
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
