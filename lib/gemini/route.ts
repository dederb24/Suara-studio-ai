import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { availableModels, synthesize } from "@/lib/gemini/server";
import { assertSameOrigin, errorResponse, rateLimit, readJson } from "@/lib/security/http";
import { resolveApiKey } from "@/lib/security/session";
import { parseTtsInput } from "@/lib/validation/tts";

export async function handleTts(req: NextRequest): Promise<Response> {
  try {
    assertSameOrigin(req);
    rateLimit(req, "tts", 60);
    const input = parseTtsInput(await readJson(req), availableModels());
    const pcm = await synthesize(await resolveApiKey(), input);
    if (pcm.byteLength > 4_400_000) {
      return NextResponse.json({ error: "Audio terlalu panjang untuk satu permintaan. Pendekkan kalimatnya.", code: "too_long" }, { status: 413 });
    }
    return new Response(pcm as BodyInit, {
      headers: { "Content-Type": "audio/l16;rate=24000;channels=1", "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
