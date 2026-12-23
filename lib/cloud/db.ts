import "server-only";
import { Pool } from "pg";
import { databaseUrl } from "@/lib/cloud/config";

let pool: Pool | undefined;
let ready: Promise<unknown> | undefined;

/** Hanya menambah tabel bila belum ada; data lama tidak pernah diubah atau dihapus. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS ss_projects (
  id uuid PRIMARY KEY,
  type text NOT NULL,
  name text NOT NULL,
  data jsonb NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ss_segments (
  hash text PRIMARY KEY,
  key text NOT NULL,
  bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);`;

export async function query<T extends object>(sql: string, params: unknown[] = []): Promise<T[]> {
  pool ??= new Pool({ connectionString: databaseUrl(), max: 3, connectionTimeoutMillis: 10_000 });
  ready ??= pool.query(SCHEMA).catch((e) => {
    ready = undefined;
    throw e;
  });
  await ready;
  return (await pool.query(sql, params)).rows as T[];
}
