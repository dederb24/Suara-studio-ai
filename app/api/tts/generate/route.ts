import type { NextRequest } from "next/server";
import { handleTts } from "@/lib/gemini/route";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = (req: NextRequest) => handleTts(req);
