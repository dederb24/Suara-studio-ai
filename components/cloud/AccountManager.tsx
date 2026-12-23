"use client";
import { useCallback, useEffect, useState } from "react";
import { LogIn, LogOut, UserPlus } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { api, getAuth, type AuthInfo } from "@/lib/cloud/client";

const RESULT: Record<string, [string, "success" | "error"]> = {
  ok: ["Akun Google tersambung.", "success"],
  denied: ["Akun itu tidak ada di daftar yang diizinkan.", "error"],
  failed: ["Login Google gagal. Coba lagi.", "error"],
  config: ["Login belum lengkap: periksa ALLOWED_EMAILS dan APP_SECRET.", "error"],
};
const date = (t: number) => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

export function AccountManager({ onChange }: { onChange: () => void }) {
  const [auth, setAuth] = useState<AuthInfo | null>(null);
  const [usage, setUsage] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const refresh = useCallback(async () => {
    const next = await getAuth();
    setAuth(next);
    setUsage("");
    if (next.cloud && next.user) {
      const { keys, bytes } = await api<{ keys: string[]; bytes: number }>("/api/cloud/segments");
      setUsage(`${keys.length} audio, ${(bytes / 1_048_576).toFixed(1)} MB`);
    }
  }, []);

  useEffect(() => {
    const result = RESULT[new URLSearchParams(location.search).get("auth") ?? ""];
    if (result) {
      toast(...result);
      history.replaceState(null, "", "/settings");
    }
    refresh().catch((e) => toast(e.message, "error"));
  }, [refresh, toast]);

  async function act(task: () => Promise<unknown>) {
    setBusy(true);
    try {
      await task();
      await refresh();
      onChange();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal.", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!auth) return null;
  const cloudUsage = usage && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>Audio di cloud: {usage}</span>
          <button className="btn btn-soft" disabled={busy} onClick={() => { if (window.confirm("Hapus semua audio di cloud? Proyek tetap ada, audionya harus dibuat ulang bila tidak ada di perangkat.")) act(() => api("/api/cloud/segments", "DELETE")); }}>Hapus audio cloud</button>
        </div>
  );

  if (auth.password && auth.cloud) {
    return (
      <section className="card space-y-2">
        <h2 className="font-semibold text-slate-900">Cloud</h2>
        <p className="text-sm text-slate-600">{auth.user ? "Aktif. Proyek bisa disimpan dan dibuka dari perangkat lain." : "Masukkan kata sandi aplikasi di bawah untuk membuka proyek cloud."}</p>
        {cloudUsage}
      </section>
    );
  }
  if (!auth.configured) {
    return (
      <section className="card">
        <h2 className="font-semibold text-slate-900">Akun & Cloud</h2>
        <p className="mt-1 text-sm text-slate-500">Belum diaktifkan. Data tersimpan di browser ini saja. Langkah mengaktifkannya ada di README.</p>
      </section>
    );
  }
  return (
    <section className="card space-y-3">
      <h2 className="font-semibold text-slate-900">Account Manager</h2>
      <ul className="space-y-2">
        {auth.accounts.map((a) => (
          <li key={a.email} className={`rounded-xl border p-3 ${a.active ? "border-indigo-300 bg-indigo-50" : "border-slate-200"}`}>
            <p className="break-all text-sm font-semibold">{a.email}</p>
            <p className="text-xs text-slate-500">
              {a.status === "expired" ? "Perlu masuk ulang" : a.active ? "Aktif" : "Tersambung"} · tersambung {date(a.connectedAt)} · terakhir dipilih {date(a.lastUsedAt)}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {a.status === "expired" ? <a className="btn btn-soft" href="/api/auth/login">Sambungkan ulang</a>
                : !a.active && <button className="btn btn-soft" disabled={busy} onClick={() => act(() => api("/api/auth", "POST", { action: "switch", email: a.email }))}>Pakai akun ini</button>}
              <button className="btn btn-soft" disabled={busy} onClick={() => act(() => api("/api/auth", "POST", { action: "disconnect", email: a.email }))}>Putuskan</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <a className="btn btn-primary" href="/api/auth/login">
          {auth.accounts.length ? <><UserPlus className="h-4 w-4" /> Tambah akun</> : <><LogIn className="h-4 w-4" /> Masuk dengan Google</>}
        </a>
        {auth.accounts.length > 0 && <button className="btn btn-soft" disabled={busy} onClick={() => act(() => api("/api/auth", "POST", { action: "logout" }))}><LogOut className="h-4 w-4" /> Keluar semua</button>}
      </div>
      {!auth.ready && <p className="text-xs text-amber-700">Pengaturan login belum lengkap (ALLOWED_EMAILS atau APP_SECRET).</p>}
      {auth.ready && !auth.cloud && <p className="text-xs text-amber-700">Database atau penyimpanan audio belum dipasang, jadi proyek belum bisa disimpan ke cloud.</p>}
      {cloudUsage}
      <p className="text-xs text-slate-500">Semua akun yang diizinkan berbagi proyek yang sama. Akun ini hanya untuk masuk dan menyimpan data; berganti akun tidak menambah atau mengganti kuota Gemini. Password Google tidak pernah diminta oleh aplikasi.</p>
    </section>
  );
}
