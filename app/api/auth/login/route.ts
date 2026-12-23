import { NextRequest, NextResponse } from "next/server";
import { OAUTH_COOKIE, authReady, setCookie } from "@/lib/security/auth";
import { appOrigin, authorizeUrl, random } from "@/lib/security/google";
import { errorResponse, rateLimit } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    rateLimit(req, "login", 20);
    if (!authReady()) return NextResponse.redirect(`${appOrigin(req)}/settings?auth=config`);
    const oauth = { state: random(), verifier: random(), nonce: random() };
    await setCookie(OAUTH_COOKIE, oauth, 600);
    return NextResponse.redirect(authorizeUrl(req, oauth.state, oauth.verifier, oauth.nonce));
  } catch (error) {
    return errorResponse(error);
  }
}
