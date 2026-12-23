import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { del, get, put } from "@vercel/blob";

// Blob disimpan privat: hanya bisa diambil lewat API aplikasi setelah login.
const local = () => process.env.BLOB_LOCAL_DIR;
const path = (hash: string) => `segments/${hash}.pcm`;

export async function putBlob(hash: string, data: Buffer): Promise<void> {
  if (local()) {
    const file = join(local()!, path(hash));
    await mkdir(dirname(file), { recursive: true });
    return writeFile(file, data);
  }
  await put(path(hash), data, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/octet-stream" });
}

export async function getBlob(hash: string): Promise<BodyInit | null> {
  if (local()) return (await readFile(join(local()!, path(hash))).catch(() => null)) as BodyInit | null;
  const result = await get(path(hash), { access: "private", useCache: false });
  return result?.statusCode === 200 ? (result.stream as BodyInit) : null;
}

export async function deleteBlobs(hashes: string[]): Promise<void> {
  if (!hashes.length) return;
  if (local()) {
    await Promise.all(hashes.map((h) => rm(join(local()!, path(h)), { force: true })));
    return;
  }
  await del(hashes.map(path));
}
