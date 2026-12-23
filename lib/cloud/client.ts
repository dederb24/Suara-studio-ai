export interface AccountInfo { email: string; connectedAt: number; lastUsedAt: number; active: boolean; status: "connected" | "expired" }
export interface AuthInfo { configured: boolean; ready: boolean; cloud: boolean; password: boolean; user: string | null; accounts: AccountInfo[] }

export async function api<T = Record<string, unknown>>(url: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(url, {
    method,
    headers: body && !form ? { "Content-Type": "application/json" } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data as T;
}

export const getAuth = () => api<AuthInfo>("/api/auth");

export async function cloudSegments(): Promise<{ enabled: boolean; keys: string[] }> {
  const auth = await getAuth();
  if (!auth.cloud || !auth.user) return { enabled: false, keys: [] };
  return { enabled: true, keys: (await api<{ keys: string[] }>("/api/cloud/segments")).keys };
}

/** undefined bila memang tidak ada; gangguan jaringan dilempar agar kuota tidak terpakai sia-sia. */
export async function downloadSegment(key: string): Promise<Int16Array | undefined> {
  const res = await fetch("/api/cloud/segments/get", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error("Gagal mengambil audio dari cloud. Coba lagi.");
  return new Int16Array(await res.arrayBuffer());
}

export async function uploadSegment(key: string, pcm: Int16Array): Promise<void> {
  const form = new FormData();
  form.set("key", key);
  form.set("audio", new Blob([pcm as BlobPart]));
  await api("/api/cloud/segments", "POST", form);
}
