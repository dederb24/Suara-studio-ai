import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { query } from "@/lib/cloud/db";
import { withUser } from "@/lib/cloud/route";
import { MAX_PROJECT_BYTES, projectData, projectName, projectType } from "@/lib/cloud/validate";
import { readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: NextRequest) =>
  withUser(req, async () => ({
    projects: await query("SELECT id, name, updated_at FROM ss_projects WHERE type = $1 ORDER BY updated_at DESC LIMIT 200", [
      projectType(req.nextUrl.searchParams.get("type")),
    ]),
  }));

export const POST = (req: NextRequest) =>
  withUser(req, async (email) => {
    const body = (await readJson(req, MAX_PROJECT_BYTES)) as Record<string, unknown> | null;
    const id = randomUUID();
    await query("INSERT INTO ss_projects (id, type, name, data, updated_by) VALUES ($1, $2, $3, $4, $5)", [
      id, projectType(body?.type), projectName(body?.name), projectData(body?.data), email,
    ]);
    return { id };
  });
