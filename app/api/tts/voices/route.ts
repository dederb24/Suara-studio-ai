import { NextResponse } from "next/server";
import { LANGUAGES, VOICES } from "@/lib/gemini/config";
import { availableModels } from "@/lib/gemini/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ voices: VOICES, models: availableModels(), languages: LANGUAGES });
}
