import { cookies } from "next/headers";
import { authConfigured, currentUser } from "@/lib/security/auth";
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

/** Sudah memasukkan kata sandi aplikasi yang berlaku. */
export async function passwordOk(): Promise<boolean> {
  return !!process.env.APP_PASSWORD && (await readSealed(PASS_COOKIE)) === process.env.APP_PASSWORD;
}

export async function keyStatus() {
  const userKey = await readSealed(KEY_COOKIE);
  const serverKey = !!process.env.GEMINI_API_KEY;
  // Bila login Google dipasang, key server hanya untuk yang sudah masuk; kata sandi tidak dipakai lagi.
  const loginRequired = authConfigured();
  const locked = serverKey && (loginRequired
    ? !(await currentUser())
    : !!process.env.APP_PASSWORD && !(await passwordOk()));
  return {
    source: userKey ? ("user" as const) : serverKey ? ("server" as const) : ("none" as const),
    locked: !userKey && locked,
    loginRequired,
    canStoreKey: !!appSecret(),
  };
}

/** Key milik pengguna diutamakan; key server hanya jika tidak terkunci kata sandi. */
export async function resolveApiKey(): Promise<string> {
  const userKey = await readSealed(KEY_COOKIE);
  if (userKey) return userKey;
  const serverKey = process.env.GEMINI_API_KEY;
  if (!serverKey) throw new HttpError(401, "API Key belum diatur. Buka halaman Pengaturan.", "no_key");
  const { locked, loginRequired } = await keyStatus();
  if (locked) throw new HttpError(401, loginRequired ? "Masuk dengan Google di halaman Settings." : "Masukkan kata sandi aplikasi di Pengaturan.", "locked");
  return serverKey;
}
