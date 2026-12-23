"use client";
import { useEffect, useState } from "react";
import { Cloud, Copy, FolderOpen, Pencil, Save, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useStored } from "@/hooks/useStored";
import { api, getAuth, type AuthInfo } from "@/lib/cloud/client";

interface Row { id: string; name: string; updated_at: string }
interface Props {
  type: "multi" | "narration";
  data: object;
  defaultName: string;
  onOpen: (data: Record<string, unknown>) => void;
  /** Unggah audio yang sudah ada di perangkat ini. */
  onSync: () => Promise<number>;
}

/** Simpan dan buka proyek di cloud. Tidak tampil bila cloud tidak diaktifkan. */
export function CloudProjects({ type, data, defaultName, onOpen, onSync }: Props) {
  const [auth, setAuth] = useState<AuthInfo | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [current, setCurrent] = useStored<{ id: string; name: string }>(`ss-cloud-${type}`, () => ({ id: "", name: "" }));
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    getAuth().then(setAuth).catch(() => {});
  }, []);
  if (!auth?.cloud || !current) return null;
  if (!auth.user) return <p className="card text-sm text-slate-600">{auth.password ? "Masukkan kata sandi aplikasi" : "Masuk dengan Google"} di <a className="font-semibold text-indigo-600 underline" href="/settings">Settings</a> untuk menyimpan proyek ke cloud.</p>;

  async function act(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal.", "error");
    } finally {
      setBusy(false);
    }
  }
  const refresh = async () => setRows((await api<{ projects: Row[] }>(`/api/cloud/projects?type=${type}`)).projects);
  const name = current.name || defaultName;

  const save = (asNew: boolean) => act(async () => {
    let id = asNew ? "" : current.id;
    if (id) await api(`/api/cloud/projects/${id}`, "PUT", { name, data });
    else id = (await api<{ id: string }>("/api/cloud/projects", "POST", { type, name, data })).id;
    setCurrent({ id, name });
    const uploaded = await onSync();
    toast(uploaded ? `Proyek tersimpan, ${uploaded} audio diunggah.` : "Proyek tersimpan di cloud.", "success");
    if (rows) await refresh();
  });

  return (
    <section className="card space-y-2">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Cloud className="h-4 w-4 text-indigo-600" /> Proyek cloud</h2>
      <input className="field" aria-label="Nama proyek" maxLength={100} placeholder={defaultName} value={current.name} onChange={(e) => setCurrent({ ...current, name: e.target.value })} />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={busy} onClick={() => save(false)}><Save className="h-4 w-4" /> {current.id ? "Simpan" : "Simpan ke cloud"}</button>
        {current.id && <button className="btn btn-soft" disabled={busy} onClick={() => save(true)}>Simpan sebagai baru</button>}
        <button className="btn btn-soft" disabled={busy} onClick={() => (rows ? setRows(null) : act(refresh))}><FolderOpen className="h-4 w-4" /> {rows ? "Tutup daftar" : "Buka proyek"}</button>
      </div>
      {rows && !rows.length && <p className="text-xs text-slate-500">Belum ada proyek tersimpan.</p>}
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {rows?.map((r) => (
          <li key={r.id} className="flex items-center gap-1 rounded-xl bg-slate-50 p-2">
            <button className="min-w-0 flex-1 text-left" disabled={busy} onClick={() => act(async () => {
              const project = await api<{ name: string; data: Record<string, unknown> }>(`/api/cloud/projects/${r.id}`);
              onOpen(project.data);
              setCurrent({ id: r.id, name: project.name });
              setRows(null);
              toast(`Proyek "${project.name}" dibuka.`, "success");
            })}>
              <span className="block truncate text-sm font-medium">{r.name}</span>
              <span className="block text-xs text-slate-500">{new Date(r.updated_at).toLocaleString("id-ID")}</span>
            </button>
            <button className="icon-btn" aria-label={`Ganti nama ${r.name}`} disabled={busy} onClick={() => {
              const next = window.prompt("Nama baru", r.name)?.trim();
              if (next) act(async () => { await api(`/api/cloud/projects/${r.id}`, "PUT", { name: next }); if (r.id === current.id) setCurrent({ id: r.id, name: next }); await refresh(); });
            }}><Pencil className="h-4 w-4" /></button>
            <button className="icon-btn" aria-label={`Duplikat ${r.name}`} disabled={busy} onClick={() => act(async () => {
              const project = await api<{ data: object }>(`/api/cloud/projects/${r.id}`);
              await api("/api/cloud/projects", "POST", { type, name: `${r.name} (salinan)`.slice(0, 100), data: project.data });
              await refresh();
            })}><Copy className="h-4 w-4" /></button>
            <button className="icon-btn text-rose-600" aria-label={`Hapus ${r.name}`} disabled={busy} onClick={() => {
              if (window.confirm(`Hapus proyek "${r.name}" dari cloud?`)) act(async () => { await api(`/api/cloud/projects/${r.id}`, "DELETE"); if (r.id === current.id) setCurrent({ id: "", name: "" }); await refresh(); });
            }}><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
