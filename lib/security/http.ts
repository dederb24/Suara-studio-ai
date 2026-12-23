import { NextRequest, NextResponse } from "next/server";
import { LIMITS } from "@/lib/gemini/config";
import { ValidationError } from "@/lib/validation/tts";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = "error", public retryAfter?: number) {
    super(message);
  }
}

export function errorResponse(error: unknown): NextResponse {
  const e =
    error instanceof HttpError ? error
    : error instanceof ValidationError ? new HttpError(400, error.message, "validation")
    : new HttpError(500, "Terjadi kesalahan di server.", "internal");
  return NextResponse.json(
    { error: e.message, code: e.code, retryAfter: e.retryAfter },
    { status: e.status, headers: { "Cache-Control": "no-store" } },
  );
}

/** Tolak permintaan lintas situs (mencegah situs lain memakai cookie pengguna). */
export function assertSameOrigin(req: NextRequest): void {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {}
  if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && originHost !== host)) {
    throw new HttpError(403, "Permintaan lintas situs ditolak.", "origin");
  }
}

export async function readJson(req: NextRequest, maxBytes: number = LIMITS.maxBodyBytes): Promise<unknown> {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError(415, "Content-Type harus application/json.");
  }
  const reader = req.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "Ukuran permintaan terlalu besar.");
    }
    parts.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    throw new HttpError(400, "JSON tidak valid.");
  }
}

/** Pembatas sederhana per instance server (bukan pengganti rate limit terdistribusi). */
const hits = new Map<string, number[]>();
export function rateLimit(req: NextRequest, bucket: string, max: number, windowMs = 60_000): void {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    throw new HttpError(429, "Terlalu banyak permintaan. Tunggu sebentar.", "rate_limit", Math.ceil((recent[0] + windowMs - now) / 1000));
  }
  if (hits.size > 5000) hits.clear();
  hits.set(key, [...recent, now]);
}
