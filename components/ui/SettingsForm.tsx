"use client";
import { useCallback, useEffect, useState } from "react";
import { AccountManager } from "@/components/cloud/AccountManager";
import { Field, StyleSelect, VoiceSelect } from "@/components/ui/fields";
import { useToast } from "@/components/ui/Toast";
import { LANGUAGES } from "@/lib/gemini/config";
import { clearSegments } from "@/lib/storage/db";
import { loadSettings, saveSettings } from "@/lib/storage/settings";
import type { AppSettings } from "@/types";

interface KeyStatus { source: "user" | "server" | "none"; locked: boolean; canStoreKey: boolean; loginRequired: boolean }

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data;
}

export function SettingsForm() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState("");
  const toast = useToast();

  const refresh = useCallback(() => call("/api/settings/api-key", "GET").then(setStatus).catch(() => {}), []);
  useEffect(() => {
    setSettings(loadSettings());
    refresh();
    call("/api/tts/voices", "GET").then((d) => {
      setModels(d.models);
      setSettings((s) => s && (d.models.includes(s.model) ? s : { ...s, model: d.models[0] }));
    }).catch(() => {});
  }, [refresh]);
  if (!settings) return null;

  const update = (change: Partial<AppSettings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    saveSettings(next);
  };

  async function act(label: string, task: () => Promise<unknown>, success: string) {
    setBusy(label);
    try {
      await task();
      toast(success, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal.", "error");
    } finally {
      setBusy("");
      refresh();
    }
  }

  const label = !status ? "Memeriksa…" : status.source === "user" ? "Memakai key Anda (terenkripsi)" : status.source === "server" ? (status.locked ? (status.loginRequired ? "Masuk dengan Google untuk memakai key server" : "Key server terkunci kata sandi") : "Memakai key server") : "Belum ada key";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <AccountManager key={String(status?.locked)} onChange={refresh} />
      <section className="card space-y-3">
        <h2 className="font-semibold text-slate-900">Gemini API Key</h2>
        <p className="text-sm font-medium text-indigo-700">{label}</p>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); act("key", async () => { await call("/api/settings/api-key", "POST", { apiKey }); setApiKey(""); }, "API Key diperiksa dan disimpan."); }}>
          <input type="password" autoComplete="off" spellCheck={false} aria-label="API Key" className="field" placeholder="Tempel API Key dari aistudio.google.com/apikey" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          <button className="btn btn-primary w-full" disabled={!apiKey || !!busy || status?.canStoreKey === false}>{busy === "key" ? "Memeriksa…" : "Simpan key"}</button>
        </form>
        {status?.canStoreKey === false && <p className="text-xs text-amber-700">APP_SECRET belum diatur di server, jadi key tidak bisa disimpan. Lihat README.</p>}
        {status?.locked && !status.loginRequired && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act("pass", async () => { await call("/api/settings/api-key", "POST", { password }); setPassword(""); }, "Terbuka."); }}>
            <input type="password" aria-label="Kata sandi aplikasi" className="field" placeholder="Kata sandi aplikasi" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="btn btn-soft" disabled={!password || !!busy}>Buka</button>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-soft" disabled={!!busy} onClick={() => act("test", () => call("/api/settings/test-connection", "POST", { model: settings.model }), "Koneksi ke Gemini berhasil.")}>{busy === "test" ? "Menguji…" : "Tes koneksi"}</button>
          <button className="btn btn-soft" disabled={!!busy} onClick={() => act("del", () => call("/api/settings/api-key", "DELETE"), "Key di browser ini dihapus.")}>Hapus key</button>
        </div>
        <p className="text-xs text-slate-500">Key dikirim ke server, lalu disimpan terenkripsi di cookie yang tidak bisa dibaca JavaScript. Tidak pernah disimpan di localStorage atau IndexedDB.</p>
      </section>

      <section className="card grid gap-3 sm:grid-cols-2">
        <h2 className="font-semibold text-slate-900 sm:col-span-2">Default</h2>
        <Field label="Model TTS">
          <select className="field" value={settings.model} onChange={(e) => update({ model: e.target.value })}>
            {(models.length ? models : [settings.model]).map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Voice"><VoiceSelect value={settings.voice} onChange={(voice) => update({ voice })} /></Field>
        <Field label="Bahasa">
          <select className="field" value={settings.language} onChange={(e) => update({ language: e.target.value })}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </Field>
        <Field label="Gaya bicara"><StyleSelect value={settings.style} onChange={(style) => update({ style })} /></Field>
        <Field label="Kualitas MP3">
          <select className="field" value={settings.mp3Kbps} onChange={(e) => update({ mp3Kbps: Number(e.target.value) })}>
            {[64, 128, 192].map((k) => <option key={k} value={k}>{k} kbps</option>)}
          </select>
        </Field>
        <p className="self-end text-xs text-slate-500">WAV selalu 24 kHz, 16-bit, mono.</p>
        <button className="btn btn-soft sm:col-span-2" onClick={() => { try { localStorage.removeItem("ss-narration"); } catch {} toast("Halaman Narasi akan memakai default ini (teks draf dikosongkan).", "success"); }}>Terapkan ke halaman Narasi</button>
        <button className="btn btn-soft sm:col-span-2" onClick={() => clearSegments().then(() => toast("Checkpoint dihapus. Audio di Library tetap ada.", "success")).catch(() => toast("Gagal menghapus checkpoint.", "error"))}>Hapus checkpoint Smart Resume</button>
      </section>
    </div>
  );
}
