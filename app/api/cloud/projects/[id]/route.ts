import type { NextRequest } from "next/server";
import { withUser } from "@/lib/cloud/route";
import { store } from "@/lib/cloud/store";
import { MAX_PROJECT_BYTES, projectData, projectId, projectName } from "@/lib/cloud/validate";
import { HttpError, readJson } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const missing = () => new HttpError(404, "Proyek tidak ditemukan.", "not_found");

export const GET = (req: NextRequest, { params }: Context) =>
  withUser(req, async () => {
    const project = await store().get(projectId((await params).id));
    if (!project) throw missing();
    return project;
  });

/** Ubah nama dan/atau isi proyek. */
export const PUT = (req: NextRequest, { params }: Context) =>
  withUser(req, async (user) => {
    const id = projectId((await params).id);
    const body = (await readJson(req, MAX_PROJECT_BYTES)) as Record<string, unknown> | null;
    const found = await store().update(id, body?.name === undefined ? null : projectName(body.name), body?.data === undefined ? null : projectData(body.data), user);
    if (!found) throw missing();
    return { id };
  });

export const DELETE = (req: NextRequest, { params }: Context) =>
  withUser(req, async () => {
    if (!(await store().remove(projectId((await params).id)))) throw missing();
    return { ok: true };
  });
