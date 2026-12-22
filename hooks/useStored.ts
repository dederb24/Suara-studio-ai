"use client";
import { useEffect, useState } from "react";
import { loadDraft, saveDraft } from "@/lib/storage/settings";

/** State yang bertahan setelah refresh (teks & preferensi saja, bukan rahasia). */
export function useStored<T>(key: string, initial: () => T) {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    setValue(loadDraft<T>(key, initial()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (value !== null) saveDraft(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}
