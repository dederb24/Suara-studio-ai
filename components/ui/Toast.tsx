"use client";
import { createContext, useCallback, useContext, useState } from "react";

type Kind = "info" | "success" | "error";
const Ctx = createContext<(message: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(Ctx);
const COLORS = { info: "bg-slate-900", success: "bg-emerald-600", error: "bg-rose-600" };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<{ id: number; message: string; kind: Kind }[]>([]);
  const push = useCallback((message: string, kind: Kind = "info") => {
    const id = Date.now() + Math.random();
    setItems((list) => [...list, { id, message, kind }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-end gap-2 lg:bottom-5">
        {items.map((t) => (
          <div key={t.id} className={`max-w-sm rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${COLORS[t.kind]}`}>{t.message}</div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
