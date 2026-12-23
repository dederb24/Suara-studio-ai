import { NextRequest, NextResponse } from "next/server";
import { cloudEnabled, passwordMode } from "@/lib/cloud/config";
import { passwordOk } from "@/lib/security/session";
import { authConfigured, authReady, currentUser, readSession, writeSession } from "@/lib/security/auth";
import { HttpError, assertSameOrigin, errorResponse, rateLimit, readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { accounts, active } = await readSession();
    const password = passwordMode();
    const user = password ? ((await passwordOk()) ? "pemilik" : null) : await currentUser();
    return NextResponse.json(
      {
        configured: authConfigured(),
        ready: authReady(),
        cloud: cloudEnabled(),
        password,
        user,
        accounts: accounts.map((a) => ({
          email: a.email,
          connectedAt: a.connectedAt,
          lastUsedAt: a.lastUsedAt,
          active: a.email === active,
          status: a.expiresAt > Date.now() ? "connected" : "expired",
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimit(req, "account", 30);
    const body = (await readJson(req)) as { action?: unknown; email?: unknown } | null;
    const session = await readSession();
    const target = session.accounts.find((a) => a.email === body?.email);
    if (body?.action === "logout") {
      await writeSession({ accounts: [], active: null });
    } else if (body?.action === "disconnect" && target) {
      const accounts = session.accounts.filter((a) => a !== target);
      await writeSession({ accounts, active: session.active === target.email ? null : session.active });
    } else if (body?.action === "switch" && target) {
      if (target.expiresAt <= Date.now()) throw new HttpError(401, "Sesi akun ini habis. Sambungkan ulang.", "login");
      target.lastUsedAt = Date.now();
      await writeSession({ accounts: session.accounts, active: target.email });
    } else {
      throw new HttpError(400, "Permintaan akun tidak valid.", "validation");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
