import { NextRequest, NextResponse } from "next/server";
import { OAUTH_COOKIE, allowedEmails, authReady, connectAccount, dropCookie, readCookie, readSession, writeSession } from "@/lib/security/auth";
import { safeEqual } from "@/lib/security/crypto";
import { appOrigin, exchangeCode } from "@/lib/security/google";
import { errorResponse, rateLimit } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    rateLimit(req, "callback", 20);
    const back = (result: string) => NextResponse.redirect(`${appOrigin(req)}/settings?auth=${result}`);
    const oauth = authReady() ? await readCookie<{ state: string; verifier: string; nonce: string }>(OAUTH_COOKIE) : null;
    const code = req.nextUrl.searchParams.get("code");
    const state = req.nextUrl.searchParams.get("state");
    if (!oauth || !code || !state || !safeEqual(state, oauth.state)) return back("failed");
    await dropCookie(OAUTH_COOKIE);
    const email = await exchangeCode(req, code, oauth.verifier, oauth.nonce);
    if (!email) return back("failed");
    if (!allowedEmails().includes(email)) return back("denied");
    await writeSession(connectAccount(await readSession(), email));
    return back("ok");
  } catch (error) {
    return errorResponse(error);
  }
}
