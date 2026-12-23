import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";

/** GOOGLE_OAUTH_BASE_URL hanya untuk pengujian dengan server tiruan. */
const testBase = () => process.env.GOOGLE_OAUTH_BASE_URL;
const authUrl = () => (testBase() ? `${testBase()}/auth` : "https://accounts.google.com/o/oauth2/v2/auth");
const tokenUrl = () => (testBase() ? `${testBase()}/token` : "https://oauth2.googleapis.com/token");

export const random = () => randomBytes(32).toString("base64url");

export function redirectUri(req: NextRequest): string {
  return `${appOrigin(req)}/api/auth/callback`;
}

export function appOrigin(req: NextRequest): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export function authorizeUrl(req: NextRequest, state: string, verifier: string, nonce: string): string {
  const query = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "openid email",
    state,
    nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${authUrl()}?${query}`;
}

/**
 * Tukar kode dengan ID token. Token diterima langsung dari Google lewat TLS, sehingga
 * cukup memeriksa klaimnya. Access token tidak disimpan.
 */
export async function exchangeCode(req: NextRequest, code: string, verifier: string, nonce: string): Promise<string | null> {
  const res = await fetch(tokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const { id_token } = (await res.json()) as { id_token?: string };
  return id_token ? verifiedEmail(id_token, nonce) : null;
}

export function verifiedEmail(idToken: string, nonce: string): string | null {
  try {
    const claims = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    const valid =
      claims.aud === process.env.GOOGLE_CLIENT_ID &&
      ["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) &&
      claims.exp * 1000 > Date.now() &&
      claims.nonce === nonce &&
      claims.email_verified === true &&
      typeof claims.email === "string";
    return valid ? claims.email.toLowerCase() : null;
  } catch {
    return null;
  }
}
