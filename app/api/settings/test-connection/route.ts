import { NextRequest, NextResponse } from "next/server";
import { availableModels, testConnection } from "@/lib/gemini/server";
import { assertSameOrigin, errorResponse, rateLimit, readJson } from "@/lib/security/http";
import { resolveApiKey } from "@/lib/security/session";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimit(req, "test", 10);
    const body = (await readJson(req)) as { model?: unknown } | null;
    const models = availableModels();
    const model = typeof body?.model === "string" && models.includes(body.model) ? body.model : models[0];
    await testConnection(await resolveApiKey(), model);
    return NextResponse.json({ ok: true, model });
  } catch (error) {
    return errorResponse(error);
  }
}
