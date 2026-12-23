import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { del, get, put } from "@vercel/blob";

// Blob disimpan privat: hanya bisa diambil lewat API aplikasi setelah membuka kunci.
const local = () => process.env.BLOB_LOCAL_DIR;
const tag = (data: Buffer) => createHash("sha1").update(data).digest("hex");

export async function writeBlob(path: string, data: Buffer, ifMatch?: string): Promise<void> {
  if (local()) {
    const file = join(local()!, path);
    await mkdir(dirname(file), { recursive: true });
    return writeFile(file, data);
  }
  await put(path, data, {
    access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/octet-stream",
    ...(ifMatch ? { ifMatch } : {}),
  });
}

export async function readBlob(path: string): Promise<{ data: Buffer; etag: string } | null> {
  if (local()) {
    const data = await readFile(join(local()!, path)).catch(() => null);
    return data && { data, etag: tag(data) };
  }
  const result = await get(path, { access: "private", useCache: false });
  if (result?.statusCode !== 200) return null;
  return { data: Buffer.from(await new Response(result.stream).arrayBuffer()), etag: result.blob.etag };
}

export async function deleteBlobs(paths: string[]): Promise<void> {
  if (!paths.length) return;
  if (local()) {
    await Promise.all(paths.map((p) => rm(join(local()!, p), { force: true })));
    return;
  }
  await del(paths);
}

export const segmentPath = (hash: string) => `segments/${hash}.pcm`;
