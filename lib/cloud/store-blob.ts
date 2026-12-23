import "server-only";
import { deleteBlobs, readBlob, writeBlob } from "@/lib/cloud/blob";
import type { ProjectType, Store } from "@/lib/cloud/store";

/**
 * Tanpa database: dua berkas indeks JSON di Blob. Cukup untuk satu pemilik.
 * Tiap penulisan memakai satu "advanced operation" Blob.
 */
const PROJECTS = "index/projects.json";
const SEGMENTS = "index/segments.json";
const file = (id: string) => `projects/${id}.json`;

interface Meta { id: string; type: ProjectType; name: string; updated_at: string }
type Segments = Record<string, { key: string; bytes: number }>;

async function readJsonBlob<T>(path: string, empty: T): Promise<T> {
  const found = await readBlob(path);
  return found ? (JSON.parse(found.data.toString("utf8")) as T) : empty;
}

/** Baca-ubah-tulis; diulang bila berkas berubah di tengah jalan (dua perangkat bersamaan). */
async function change<T>(path: string, empty: T, edit: (value: T) => T): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const found = await readBlob(path);
    const value = found ? (JSON.parse(found.data.toString("utf8")) as T) : empty;
    try {
      return await writeBlob(path, Buffer.from(JSON.stringify(edit(value))), found?.etag);
    } catch (error) {
      if (attempt >= 3 || !(error instanceof Error) || !/precondition/i.test(`${error.name} ${error.message}`)) throw error;
    }
  }
}

const projects = () => readJsonBlob<Meta[]>(PROJECTS, []);

export const blobStore: Store = {
  async list(type) {
    return (await projects()).filter((p) => p.type === type).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 200);
  },
  async create(id, type, name, data) {
    await writeBlob(file(id), Buffer.from(data));
    await change<Meta[]>(PROJECTS, [], (all) => [...all, { id, type, name, updated_at: new Date().toISOString() }]);
  },
  async get(id) {
    const meta = (await projects()).find((p) => p.id === id);
    const found = meta && (await readBlob(file(id)));
    return meta && found ? { id, type: meta.type, name: meta.name, data: JSON.parse(found.data.toString("utf8")) } : null;
  },
  async update(id, name, data) {
    if (!(await projects()).some((p) => p.id === id)) return false;
    if (data !== null) await writeBlob(file(id), Buffer.from(data));
    await change<Meta[]>(PROJECTS, [], (all) => all.map((p) => (p.id === id ? { ...p, name: name ?? p.name, updated_at: new Date().toISOString() } : p)));
    return true;
  },
  async remove(id) {
    if (!(await projects()).some((p) => p.id === id)) return false;
    await change<Meta[]>(PROJECTS, [], (all) => all.filter((p) => p.id !== id));
    await deleteBlobs([file(id)]);
    return true;
  },
  async segments() {
    return Object.entries(await readJsonBlob<Segments>(SEGMENTS, {})).map(([hash, v]) => ({ hash, ...v }));
  },
  addSegment: (hash, key, bytes) => change<Segments>(SEGMENTS, {}, (all) => ({ ...all, [hash]: { key, bytes } })),
  removeSegments: (hashes) => change<Segments>(SEGMENTS, {}, (all) => Object.fromEntries(Object.entries(all).filter(([h]) => !hashes.includes(h)))),
};
