import { createHash } from "node:crypto";
import { HttpError } from "@/lib/security/http";

export const MAX_PROJECT_BYTES = 400_000;
export const MAX_SEGMENT_BYTES = 4_400_000;
const bad = (message: string) => new HttpError(400, message, "validation");

export function projectId(id: string): string {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw bad("ID proyek tidak valid.");
  return id;
}

export function projectName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 100) throw bad("Nama proyek harus 1-100 karakter.");
  return name;
}

export function projectType(value: unknown): "multi" | "narration" {
  if (value !== "multi" && value !== "narration") throw bad("Jenis proyek tidak valid.");
  return value;
}

export function projectData(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw bad("Data proyek tidak valid.");
  return JSON.stringify(value);
}

export function segmentKey(value: unknown): { key: string; hash: string } {
  if (typeof value !== "string" || !value || value.length > 6000) throw bad("Kunci segmen tidak valid.");
  return { key: value, hash: createHash("sha256").update(value).digest("hex") };
}
