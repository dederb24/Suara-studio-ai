import "server-only";
import { query } from "@/lib/cloud/db";
import type { ProjectRow, ProjectType, Store } from "@/lib/cloud/store";

export const dbStore: Store = {
  list: (type) => query<ProjectRow>("SELECT id, name, updated_at FROM ss_projects WHERE type = $1 ORDER BY updated_at DESC LIMIT 200", [type]),
  async create(id, type, name, data, by) {
    await query("INSERT INTO ss_projects (id, type, name, data, updated_by) VALUES ($1, $2, $3, $4, $5)", [id, type, name, data, by]);
  },
  async get(id) {
    const [row] = await query<{ id: string; type: ProjectType; name: string; data: unknown }>("SELECT id, type, name, data FROM ss_projects WHERE id = $1", [id]);
    return row ?? null;
  },
  async update(id, name, data, by) {
    const rows = await query(
      "UPDATE ss_projects SET name = COALESCE($2, name), data = COALESCE($3::jsonb, data), updated_by = $4, updated_at = now() WHERE id = $1 RETURNING id",
      [id, name, data, by],
    );
    return rows.length > 0;
  },
  remove: async (id) => (await query("DELETE FROM ss_projects WHERE id = $1 RETURNING id", [id])).length > 0,
  segments: () => query<{ hash: string; key: string; bytes: number }>("SELECT hash, key, bytes FROM ss_segments ORDER BY created_at DESC LIMIT 5000"),
  async addSegment(hash, key, bytes) {
    await query("INSERT INTO ss_segments (hash, key, bytes) VALUES ($1, $2, $3) ON CONFLICT (hash) DO UPDATE SET bytes = $3, created_at = now()", [hash, key, bytes]);
  },
  async removeSegments(hashes) {
    await query("DELETE FROM ss_segments WHERE hash = ANY($1)", [hashes]);
  },
};
