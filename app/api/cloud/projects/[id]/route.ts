import type { NextRequest } from "next/server";
import { query } from "@/lib/cloud/db";
import { withUser } from "@/lib/cloud/route";
import { MAX_PROJECT_BYTES, projectData, projectId, projectName } from "@/lib/cloud/validate";
import { HttpError, readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const missing = () => new HttpError(404, "Proyek tidak ditemukan.", "not_found");

export const GET = (req: NextRequest, { params }: Context) =>
  withUser(req, async () => {
    const [project] = await query("SELECT id, type, name, data FROM ss_projects WHERE id = $1", [projectId((await params).id)]);
    if (!project) throw missing();
    return project;
  });

/** Ubah nama dan/atau isi proyek. */
export const PUT = (req: NextRequest, { params }: Context) =>
  withUser(req, async (email) => {
    const id = projectId((await params).id);
    const body = (await readJson(req, MAX_PROJECT_BYTES)) as Record<string, unknown> | null;
    const rows = await query(
      "UPDATE ss_projects SET name = COALESCE($2, name), data = COALESCE($3::jsonb, data), updated_by = $4, updated_at = now() WHERE id = $1 RETURNING id",
      [id, body?.name === undefined ? null : projectName(body.name), body?.data === undefined ? null : projectData(body.data), email],
    );
    if (!rows.length) throw missing();
    return { id };
  });

export const DELETE = (req: NextRequest, { params }: Context) =>
  withUser(req, async () => {
    const rows = await query("DELETE FROM ss_projects WHERE id = $1 RETURNING id", [projectId((await params).id)]);
    if (!rows.length) throw missing();
    return { ok: true };
  });
