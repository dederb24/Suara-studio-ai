export const COLORS = [
  { chip: "bg-indigo-100 text-indigo-700 border-indigo-200", bar: "bg-indigo-500", card: "bg-indigo-50/60 border-indigo-100" },
  { chip: "bg-emerald-100 text-emerald-700 border-emerald-200", bar: "bg-emerald-500", card: "bg-emerald-50/60 border-emerald-100" },
  { chip: "bg-amber-100 text-amber-800 border-amber-200", bar: "bg-amber-500", card: "bg-amber-50/60 border-amber-100" },
  { chip: "bg-rose-100 text-rose-700 border-rose-200", bar: "bg-rose-500", card: "bg-rose-50/60 border-rose-100" },
  { chip: "bg-sky-100 text-sky-700 border-sky-200", bar: "bg-sky-500", card: "bg-sky-50/60 border-sky-100" },
  { chip: "bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200", bar: "bg-fuchsia-500", card: "bg-fuchsia-50/60 border-fuchsia-100" },
];
export const colorFor = (speakerId: string) => COLORS[[...speakerId].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
