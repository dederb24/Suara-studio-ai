import { Pause, Square } from "lucide-react";
import type { useQueue } from "@/hooks/useQueue";

export function QueueStatus({ queue, done, total }: { queue: ReturnType<typeof useQueue>; done: number; total: number }) {
  return (
    <>
      {queue.busy && (
        <div role="status" className="space-y-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4">
          <p className="text-sm font-medium text-indigo-900">{queue.pausing ? "Menjeda setelah segmen ini selesai…" : queue.status}</p>
          <div className="h-2 overflow-hidden rounded-full bg-white">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-indigo-700">{done} dari {total} segmen tersimpan</span>
            <span className="flex gap-2">
              <button className="btn btn-soft" disabled={queue.pausing} onClick={queue.pause}><Pause className="h-4 w-4" /> Jeda</button>
              <button className="btn btn-soft" onClick={queue.stop}><Square className="h-4 w-4" /> Stop</button>
            </span>
          </div>
        </div>
      )}
      {queue.error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{queue.error}</div>}
    </>
  );
}

export function generateLabel(done: number, total: number, fresh: string) {
  if (total && done === total) return "Gabungkan audio (tanpa kuota)";
  if (done) return `Lanjutkan (${done}/${total} selesai, sisa ${total - done} permintaan)`;
  return total > 1 ? `${fresh} (${total} permintaan)` : fresh;
}
