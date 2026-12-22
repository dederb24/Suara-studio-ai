import type { NextRequest } from "next/server";
import { handleTts } from "@/lib/gemini/route";

export const runtime = "nodejs";
export const maxDuration = 60;

// Satu giliran dialog per permintaan: multi-speaker Gemini hanya 2 pembicara,
// jadi 3+ karakter dibuat per giliran lalu digabung di browser.
export const POST = (req: NextRequest) => handleTts(req);
