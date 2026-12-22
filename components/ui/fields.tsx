"use client";
import { PACES, STYLES, VOICES } from "@/lib/gemini/config";
import type { Gender, PaceId, SpeechStyleId } from "@/types";

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="label">{label}</span>{children}</label>;
}

export function GenderToggle({ value, onChange }: { value: Gender; onChange: (g: Gender) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(["female", "male"] as const).map((g) => (
        <button type="button" key={g} aria-pressed={value === g} onClick={() => onChange(g)}
          className={`btn border ${value === g ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600"}`}>
          {g === "female" ? "Wanita" : "Pria"}
        </button>
      ))}
    </div>
  );
}

export function VoiceSelect({ value, gender, onChange }: { value: string; gender?: Gender; onChange: (v: string) => void }) {
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      {VOICES.filter((v) => !gender || v.gender === gender).map((v) => (
        <option key={v.name} value={v.name}>{v.name} · {v.tone}{gender ? "" : v.gender === "female" ? " (wanita)" : " (pria)"}</option>
      ))}
    </select>
  );
}

export const StyleSelect = ({ value, onChange }: { value: SpeechStyleId; onChange: (v: SpeechStyleId) => void }) => (
  <select className="field" value={value} onChange={(e) => onChange(e.target.value as SpeechStyleId)}>
    {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
  </select>
);

export const PaceSelect = ({ value, onChange }: { value: PaceId; onChange: (v: PaceId) => void }) => (
  <select className="field" value={value} onChange={(e) => onChange(e.target.value as PaceId)}>
    {PACES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
  </select>
);
