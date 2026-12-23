import type { NextRequest } from "next/server";
import { deleteBlobs, putBlob } from "@/lib/cloud/blob";
import { query } from "@/lib/cloud/db";
import { withUser } from "@/lib/cloud/route";
import { MAX_SEGMENT_BYTES, segmentKey } from "@/lib/cloud/validate";
import { HttpError } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: NextRequest) =>
  withUser(req, async () => {
    const rows = await query<{ key: string; bytes: number }>("SELECT key, bytes FROM ss_segments ORDER BY created_at DESC LIMIT 5000");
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
    await putBlob(hash, Buffer.from(await file.arrayBuffer()));
    await query("INSERT INTO ss_segments (hash, key, bytes) VALUES ($1, $2, $3) ON CONFLICT (hash) DO UPDATE SET bytes = $3, created_at = now()", [hash, key, file.size]);
    return { ok: true };
  });

/** Hapus semua audio cloud (proyek tidak ikut terhapus). */
export const DELETE = (req: NextRequest) =>
  withUser(req, async () => {
    const rows = await query<{ hash: string }>("SELECT hash FROM ss_segments");
    await deleteBlobs(rows.map((r) => r.hash));
    await query("DELETE FROM ss_segments WHERE hash = ANY($1)", [rows.map((r) => r.hash)]);
    return { ok: true, deleted: rows.length };
  });
