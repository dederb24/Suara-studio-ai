import type { NextRequest } from "next/server";
import { readBlob, segmentPath } from "@/lib/cloud/blob";
import { withUser } from "@/lib/cloud/route";
import { segmentKey } from "@/lib/cloud/validate";
import { HttpError, readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req: NextRequest) =>
  withUser(req, async () => {
    const body = (await readJson(req)) as { key?: unknown } | null;
    const found = await readBlob(segmentPath(segmentKey(body?.key).hash));
    if (!found) throw new HttpError(404, "Audio tidak ada di cloud.", "not_found");
    return new Response(found.data as BodyInit, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  });
