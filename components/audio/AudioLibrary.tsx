"use client";
import { useEffect, useState } from "react";
import { Pencil, Play, Search, Trash2 } from "lucide-react";
import { AudioPlayer } from "@/components/audio/AudioPlayer";
import { useToast } from "@/components/ui/Toast";
import { formatTime } from "@/lib/audio/text";
import { deleteAudio, listAudio, saveAudio } from "@/lib/storage/db";
import type { LibraryItem, ProjectType } from "@/types";

export function AudioLibrary() {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ProjectType | "all">("all");
  const [open, setOpen] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [confirming, setConfirming] = useState("");
  const toast = useToast();

  const refresh = () => listAudio().then(setItems).catch(() => { setItems([]); toast("Penyimpanan browser tidak bisa dibuka.", "error"); });
  useEffect(() => { refresh(); }, []);

  if (!items) return <p className="text-sm text-slate-500">Memuat…</p>;
  const shown = items.filter((i) => (filter === "all" || i.type === filter) && i.name.toLowerCase().includes(query.toLowerCase()));

  async function rename(item: LibraryItem) {
    const name = editing!.name.trim();
    if (name) await saveAudio({ ...item, name }).catch(() => toast("Gagal mengganti nama.", "error"));
    setEditing(null);
    refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input className="field pl-9" placeholder="Cari nama proyek…" aria-label="Cari" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select className="field sm:w-52" aria-label="Filter jenis" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="all">Semua jenis</option><option value="single">Single Narration</option><option value="multi">Multi-Dialog</option>
        </select>
      </div>
      {!shown.length && <p className="card text-center text-sm text-slate-500">{items.length ? "Tidak ada yang cocok." : "Belum ada audio. Buat dari halaman Narasi atau Dialog."}</p>}
      {shown.map((item) => (
        <article key={item.id} className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {editing?.id === item.id ? (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); rename(item); }}>
                  <input autoFocus aria-label="Nama baru" className="field" maxLength={60} value={editing.name} onChange={(e) => setEditing({ id: item.id, name: e.target.value })} />
                  <button className="btn btn-primary">Simpan</button>
                </form>
              ) : (
                <h2 className="truncate font-semibold text-slate-900">{item.name}</h2>
              )}
              <p className="text-xs text-slate-500">
                {item.type === "single" ? "Single Narration" : "Multi-Dialog"} · {formatTime(item.duration)} · {new Date(item.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
              </p>
            </div>
            <div className="flex gap-1">
              <button className="icon-btn" aria-label="Preview dan unduh" onClick={() => setOpen(open === item.id ? "" : item.id)}><Play className="h-4 w-4" /></button>
              <button className="icon-btn" aria-label="Ganti nama" onClick={() => setEditing({ id: item.id, name: item.name })}><Pencil className="h-4 w-4" /></button>
              {confirming === item.id ? (
                <button className="btn bg-rose-600 text-white" onBlur={() => setConfirming("")}
                  onClick={async () => { await deleteAudio(item.id).catch(() => toast("Gagal menghapus.", "error")); refresh(); }}>Hapus?</button>
              ) : (
                <button className="icon-btn text-rose-600" aria-label="Hapus" onClick={() => setConfirming(item.id)}><Trash2 className="h-4 w-4" /></button>
              )}
            </div>
          </div>
          {open === item.id && <AudioPlayer blob={item.blob} name={item.name} duration={item.duration} timeline={item.timeline} />}
        </article>
      ))}
    </div>
  );
}
