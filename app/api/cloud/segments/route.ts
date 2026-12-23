import type { NextRequest } from "next/server";
import { deleteBlobs, segmentPath, writeBlob } from "@/lib/cloud/blob";
import { withUser } from "@/lib/cloud/route";
import { store } from "@/lib/cloud/store";
import { MAX_SEGMENT_BYTES, segmentKey } from "@/lib/cloud/validate";
import { HttpError } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: NextRequest) =>
  withUser(req, async () => {
    const rows = await store().segments();
    return { keys: rows.map((r) => r.key), bytes: rows.reduce((n, r) => n + r.bytes, 0) };
  });

export const POST = (req: NextRequest) =>
  withUser(req, async () => {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_SEGMENT_BYTES + 20_000) throw new HttpError(413, "Audio terlalu besar.");
    const form = await req.formData().catch(() => null);
    const { key, hash } = segmentKey(form?.get("key"));
    const file = form?.get("audio");
    if (!(file instanceof Blob) || !file.size || file.size % 2 || file.size > MAX_SEGMENT_BYTES) {
      throw new HttpError(400, "Audio tidak valid.", "validation");
    }
    await writeBlob(segmentPath(hash), Buffer.from(await file.arrayBuffer()));
    await store().addSegment(hash, key, file.size);
    return { ok: true };
  });

/** Hapus semua audio cloud (proyek tidak ikut terhapus). */
export const DELETE = (req: NextRequest) =>
  withUser(req, async () => {
    const hashes = (await store().segments()).map((r) => r.hash);
    await deleteBlobs(hashes.map(segmentPath));
    await store().removeSegments(hashes);
    return { ok: true, deleted: hashes.length };
  });
