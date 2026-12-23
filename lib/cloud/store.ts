import "server-only";
import { databaseUrl } from "@/lib/cloud/config";
import { blobStore } from "@/lib/cloud/store-blob";
import { dbStore } from "@/lib/cloud/store-db";

export type ProjectType = "multi" | "narration";
export interface ProjectRow { id: string; name: string; updated_at: string }
export interface Store {
  list(type: ProjectType): Promise<ProjectRow[]>;
  create(id: string, type: ProjectType, name: string, data: string, by: string): Promise<void>;
  get(id: string): Promise<{ id: string; type: ProjectType; name: string; data: unknown } | null>;
  update(id: string, name: string | null, data: string | null, by: string): Promise<boolean>;
  remove(id: string): Promise<boolean>;
  segments(): Promise<{ hash: string; key: string; bytes: number }[]>;
  addSegment(hash: string, key: string, bytes: number): Promise<void>;
  removeSegments(hashes: string[]): Promise<void>;
}

/** Postgres bila dipasang; selain itu cukup Vercel Blob. */
export const store = (): Store => (databaseUrl() ? dbStore : blobStore);
