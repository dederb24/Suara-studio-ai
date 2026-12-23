import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { cloudEnabled, passwordMode } from "@/lib/cloud/config";
import { requireUser } from "@/lib/security/auth";
import { HttpError, assertSameOrigin, errorResponse, rateLimit } from "@/lib/security/http";
import { passwordOk } from "@/lib/security/session";

async function owner(): Promise<string> {
  if (!passwordMode()) return requireUser();
  if (!(await passwordOk())) throw new HttpError(401, "Masukkan kata sandi aplikasi di Settings.", "login");
  return "pemilik";
}

/** Semua endpoint cloud: asal sama, sudah membuka kunci, dibatasi lajunya. */
export async function withUser(req: NextRequest, work: (email: string) => Promise<Response | object>): Promise<Response> {
  try {
    assertSameOrigin(req);
    rateLimit(req, "cloud", 600);
    if (!cloudEnabled()) throw new HttpError(503, "Penyimpanan cloud belum diaktifkan di server.", "no_cloud");
    const result = await work(await owner());
    return result instanceof Response ? result : NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (!(error instanceof HttpError)) console.error("cloud:", error instanceof Error ? error.message : error);
    return errorResponse(error);
  }
}
