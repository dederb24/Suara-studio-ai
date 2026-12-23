import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { withUser } from "@/lib/cloud/route";
import { store } from "@/lib/cloud/store";
import { MAX_PROJECT_BYTES, projectData, projectName, projectType } from "@/lib/cloud/validate";
import { readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: NextRequest) =>
  withUser(req, async () => ({ projects: await store().list(projectType(req.nextUrl.searchParams.get("type"))) }));

export const POST = (req: NextRequest) =>
  withUser(req, async (user) => {
    const body = (await readJson(req, MAX_PROJECT_BYTES)) as Record<string, unknown> | null;
    const id = randomUUID();
    await store().create(id, projectType(body?.type), projectName(body?.name), projectData(body?.data), user);
    return { id };
  });
