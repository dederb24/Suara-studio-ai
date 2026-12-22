import { NextRequest, NextResponse } from "next/server";
import { availableModels, testConnection } from "@/lib/gemini/server";
import { safeEqual } from "@/lib/security/crypto";
import { HttpError, assertSameOrigin, errorResponse, rateLimit, readJson } from "@/lib/security/http";
import { KEY_COOKIE, PASS_COOKIE, clearCookie, keyStatus, setSealedCookie } from "@/lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hanya status; key tidak pernah dikirim balik. */
export async function GET() {
  return NextResponse.json(await keyStatus(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimit(req, "key", 10);
    const body = (await readJson(req)) as { apiKey?: unknown; password?: unknown } | null;
    if (typeof body?.password === "string") {
      const expected = process.env.APP_PASSWORD;
      if (!expected || !safeEqual(body.password, expected)) throw new HttpError(401, "Kata sandi salah.", "password");
      await setSealedCookie(PASS_COOKIE, expected);
    } else {
      const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
      if (!/^[\x21-\x7e]{20,200}$/.test(apiKey)) throw new HttpError(400, "Format API Key tidak valid.", "validation");
      await testConnection(apiKey, availableModels()[0]);
      await setSealedCookie(KEY_COOKIE, apiKey);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await clearCookie(KEY_COOKIE);
    await clearCookie(PASS_COOKIE);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
