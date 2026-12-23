"use client";
import { Lock, Unlock } from "lucide-react";
import { colorFor } from "@/components/audio/colors";
import { Field, PaceSelect, StyleSelect, VoiceSelect } from "@/components/ui/fields";
import { LANGUAGES } from "@/lib/gemini/config";
import type { CharacterSettings, Gender } from "@/types";

interface Props {
  character: CharacterSettings;
  open: boolean;
  defaultModel: string;
  models: string[];
  onChange: (change: Partial<CharacterSettings>) => void;
}

export function CharacterCard({ character: c, open, defaultModel, models, onChange }: Props) {
  const unavailable = models.length > 0 && !models.includes(c.model);
  const differs = c.model !== defaultModel;
  return (
    <details open={open} className={`rounded-xl border p-3 ${colorFor(c.id).card}`}>
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">
        <span className={`mr-2 rounded-md border px-2 py-0.5 text-xs ${colorFor(c.id).chip}`}>{c.name}</span>
        {c.voice}
        {c.locked && <Lock className="ml-1.5 inline h-3.5 w-3.5 text-slate-500" />}
      </summary>
      <fieldset disabled={c.locked} className="mt-3 grid grid-cols-2 gap-2">
        <Field label="Jenis suara">
          <select className="field" value={c.gender} onChange={(e) => { const gender = e.target.value as Gender; onChange({ gender, voice: gender === "female" ? "Kore" : "Puck" }); }}>
            <option value="female">Wanita</option><option value="male">Pria</option>
          </select>
        </Field>
        <Field label="Voice"><VoiceSelect value={c.voice} gender={c.gender} onChange={(voice) => onChange({ voice })} /></Field>
        <Field label="Bahasa">
          <select className="field" value={c.language} onChange={(e) => onChange({ language: e.target.value })}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </Field>
        <Field label="Gaya"><StyleSelect value={c.style} onChange={(style) => onChange({ style })} /></Field>
        <Field label="Kecepatan"><PaceSelect value={c.pace} onChange={(pace) => onChange({ pace })} /></Field>
        <Field label="Instruksi emosi"><input className="field" maxLength={200} value={c.emotion} placeholder="opsional" onChange={(e) => onChange({ emotion: e.target.value })} /></Field>
        <div className="col-span-2">
          <Field label="Model">
            <select className="field" value={c.model} onChange={(e) => onChange({ model: e.target.value })}>
              {[...new Set([c.model, ...models])].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>
      <p className={`mt-2 text-xs ${unavailable || differs ? "text-amber-700" : "text-emerald-700"}`}>
        {unavailable ? "Model tidak tersedia." : differs ? `Model berbeda dari Settings (${defaultModel}); suara bisa sedikit berbeda.` : "Konfigurasi cocok dengan Settings."}
        {differs && !c.locked && <button className="ml-2 font-semibold underline" onClick={() => onChange({ model: defaultModel })}>Pakai model Settings</button>}
      </p>
      <button className="btn btn-soft mt-2" onClick={() => onChange({ locked: !c.locked })}>
        {c.locked ? <><Unlock className="h-4 w-4" /> Buka kunci</> : <><Lock className="h-4 w-4" /> Kunci suara</>}
      </button>
    </details>
  );
}
