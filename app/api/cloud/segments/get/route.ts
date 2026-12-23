import type { NextRequest } from "next/server";
import { getBlob } from "@/lib/cloud/blob";
import { withUser } from "@/lib/cloud/route";
import { segmentKey } from "@/lib/cloud/validate";
import { HttpError, readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req: NextRequest) =>
  withUser(req, async () => {
    const body = (await readJson(req)) as { key?: unknown } | null;
    const data = await getBlob(segmentKey(body?.key).hash);
    if (!data) throw new HttpError(404, "Audio tidak ada di cloud.", "not_found");
    return new Response(data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  });
