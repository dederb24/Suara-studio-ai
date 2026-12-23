import { cookies } from "next/headers";
import { seal, unseal } from "@/lib/security/crypto";
import { HttpError } from "@/lib/security/http";

export const SESSION_COOKIE = "ss_session";
export const OAUTH_COOKIE = "ss_oauth";
const DAY = 86_400_000;
export const SESSION_DAYS = 30;
export const MAX_ACCOUNTS = 5;

export interface Account {
  email: string;
  connectedAt: number;
  lastUsedAt: number;
  expiresAt: number;
}
export interface Session {
  accounts: Account[];
  active: string | null;
}

export const allowedEmails = () =>
  (process.env.ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/** Login Google diminta (server key wajib sesi), walau pengaturannya belum lengkap. */
export const authConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const authReady = () => authConfigured() && allowedEmails().length > 0 && (process.env.APP_SECRET?.length ?? 0) >= 32;

export async function setCookie(name: string, value: object, maxAge: number): Promise<void> {
  // "lax" agar cookie tetap terkirim saat Google mengarahkan kembali ke aplikasi.
  (await cookies()).set(name, seal(JSON.stringify(value), process.env.APP_SECRET!), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api",
    maxAge,
  });
}

export async function dropCookie(name: string): Promise<void> {
  (await cookies()).set(name, "", { httpOnly: true, path: "/api", maxAge: 0 });
}

export async function readCookie<T>(name: string): Promise<T | null> {
  const token = (await cookies()).get(name)?.value;
  const secret = process.env.APP_SECRET;
  const plain = token && secret ? unseal(token, secret) : null;
  return plain ? (JSON.parse(plain) as T) : null;
}

export async function readSession(): Promise<Session> {
  const empty: Session = { accounts: [], active: null };
  if (!authReady()) return empty;
  const session = (await readCookie<Session>(SESSION_COOKIE)) ?? empty;
  // Daftar izin diperiksa di setiap permintaan, jadi email yang dicabut langsung kehilangan akses.
  const accounts = session.accounts.filter((a) => allowedEmails().includes(a.email));
  return { accounts, active: accounts.some((a) => a.email === session.active) ? session.active : null };
}

export const writeSession = (session: Session) =>
  session.accounts.length ? setCookie(SESSION_COOKIE, session, (SESSION_DAYS * DAY) / 1000) : dropCookie(SESSION_COOKIE);

export async function currentUser(): Promise<string | null> {
  const { accounts, active } = await readSession();
  return accounts.find((a) => a.email === active && a.expiresAt > Date.now())?.email ?? null;
}

export async function requireUser(): Promise<string> {
  const email = await currentUser();
  if (!email) throw new HttpError(401, "Masuk dengan Google dulu di halaman Settings.", "login");
  return email;
}

export function connectAccount(session: Session, email: string): Session {
  const now = Date.now();
  const old = session.accounts.find((a) => a.email === email);
  const account = { email, connectedAt: old?.connectedAt ?? now, lastUsedAt: now, expiresAt: now + SESSION_DAYS * DAY };
  return { accounts: [account, ...session.accounts.filter((a) => a.email !== email)].slice(0, MAX_ACCOUNTS), active: email };
}
