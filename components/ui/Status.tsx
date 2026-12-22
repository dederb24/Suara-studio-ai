import { Square } from "lucide-react";

/** Menampilkan tahap proses yang nyata, tanpa persentase palsu. */
export function Status({ message, onCancel }: { message: string; onCancel?: () => void }) {
  return (
    <div role="status" className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-5 shrink-0 items-end gap-1">
          {[0, 0.2, 0.4, 0.1].map((d) => <span key={d} className="wave-bar h-full w-1 rounded-full bg-indigo-600" style={{ animationDelay: `${d}s` }} />)}
        </div>
        <span className="text-sm font-medium text-indigo-900">{message}</span>
      </div>
      {onCancel && <button className="btn btn-soft shrink-0" onClick={onCancel}><Square className="h-4 w-4" /> Batal</button>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      <span>{message}</span>
      <button className="btn btn-soft" onClick={onRetry}>Coba lagi</button>
    </div>
  );
}
