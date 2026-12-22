import { cookies } from "next/headers";
import { seal, unseal } from "@/lib/security/crypto";
import { HttpError } from "@/lib/security/http";

export const KEY_COOKIE = "ss_key";
export const PASS_COOKIE = "ss_pass";

const appSecret = () => {
  const s = process.env.APP_SECRET ?? "";
  return s.length >= 32 ? s : null;
};

export async function setSealedCookie(name: string, value: string): Promise<void> {
  const secret = appSecret();
  if (!secret) throw new HttpError(503, "APP_SECRET (minimal 32 karakter) belum diatur di server.", "no_secret");
  (await cookies()).set(name, seal(value, secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearCookie(name: string): Promise<void> {
  (await cookies()).set(name, "", { httpOnly: true, path: "/api", maxAge: 0 });
}

async function readSealed(name: string): Promise<string | null> {
  const secret = appSecret();
  const token = (await cookies()).get(name)?.value;
  return secret && token ? unseal(token, secret) : null;
}

export async function keyStatus() {
  const userKey = await readSealed(KEY_COOKIE);
  const serverKey = !!process.env.GEMINI_API_KEY;
  const locked = serverKey && !!process.env.APP_PASSWORD && (await readSealed(PASS_COOKIE)) !== process.env.APP_PASSWORD;
  return {
    source: userKey ? ("user" as const) : serverKey ? ("server" as const) : ("none" as const),
    locked: !userKey && locked,
    canStoreKey: !!appSecret(),
  };
}

/** Key milik pengguna diutamakan; key server hanya jika tidak terkunci kata sandi. */
export async function resolveApiKey(): Promise<string> {
  const userKey = await readSealed(KEY_COOKIE);
  if (userKey) return userKey;
  const serverKey = process.env.GEMINI_API_KEY;
  if (!serverKey) throw new HttpError(401, "API Key belum diatur. Buka halaman Pengaturan.", "no_key");
  if ((await keyStatus()).locked) throw new HttpError(401, "Masukkan kata sandi aplikasi di Pengaturan.", "locked");
  return serverKey;
}
