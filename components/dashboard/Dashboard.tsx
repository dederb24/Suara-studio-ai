"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, Mic, Users } from "lucide-react";
import { formatTime } from "@/lib/audio/text";
import { listAudio } from "@/lib/storage/db";
import type { LibraryItem } from "@/types";

export function Dashboard() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [key, setKey] = useState<{ source: string; locked: boolean } | null>(null);
  useEffect(() => {
    listAudio().then(setItems).catch(() => {});
    fetch("/api/settings/api-key").then((r) => r.json()).then(setKey).catch(() => {});
  }, []);
  const needsKey = key && (key.source === "none" || key.locked);
  const stats = [
    ["Total audio", items.length],
    ["Multi-Dialog", items.filter((i) => i.type === "multi").length],
    ["Total durasi", formatTime(items.reduce((n, i) => n + i.duration, 0))],
  ];
  return (
    <div className="space-y-4">
      {needsKey && (
        <Link href="/settings" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
          <KeyRound className="h-5 w-5 shrink-0" /> {key.locked ? "Masukkan kata sandi aplikasi" : "Pasang Gemini API Key"} di Pengaturan untuk mulai.
        </Link>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["/narration", Mic, "Single Narration", "Ubah teks panjang menjadi narasi."],
          ["/multi-dialog", Users, "Multi-Dialog", "Percakapan beberapa karakter dalam satu file."],
        ].map(([href, Icon, title, desc]) => {
          const I = Icon as typeof Mic;
          return (
            <Link key={href as string} href={href as string} className="card transition hover:border-indigo-300 hover:shadow-md">
              <I className="mb-3 h-6 w-6 text-indigo-600" />
              <h2 className="font-semibold text-slate-900">{title as string}</h2>
              <p className="text-sm text-slate-500">{desc as string}</p>
            </Link>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {stats.map(([label, value]) => (
          <div key={label} className="card"><p className="text-xs text-slate-500">{label}</p><p className="text-xl font-bold text-slate-900">{value}</p></div>
        ))}
      </div>
      <section className="card">
        <div className="mb-2 flex justify-between"><h2 className="font-semibold text-slate-900">Audio terbaru</h2><Link href="/library" className="text-sm font-medium text-indigo-600">Lihat semua</Link></div>
        {!items.length && <p className="text-sm text-slate-500">Belum ada audio.</p>}
        <ul className="divide-y divide-slate-100">
          {items.slice(0, 5).map((i) => (
            <li key={i.id} className="flex justify-between gap-3 py-2 text-sm"><span className="truncate">{i.name}</span><span className="shrink-0 font-mono text-slate-500">{formatTime(i.duration)}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
