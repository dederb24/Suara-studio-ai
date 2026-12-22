"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, LayoutDashboard, Library, Mic, Settings, Users } from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "Dashboard", short: "Beranda", icon: LayoutDashboard },
  { href: "/narration", label: "Single Narration", short: "Narasi", icon: Mic },
  { href: "/multi-dialog", label: "Multi-Dialog", short: "Dialog", icon: Users },
  { href: "/library", label: "Audio Library", short: "Library", icon: Library },
  { href: "/settings", label: "Settings", short: "Setelan", icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const title = NAV.find((n) => path.startsWith(n.href))?.label ?? "SuaraStudio AI";
  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
        <Brand />
        <nav className="mt-8 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${path.startsWith(href) ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"}`}>
              <Icon className="h-4 w-4" /> {label}
            </Link>
          ))}
        </nav>
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
        <div className="lg:hidden"><Brand /></div>
        <h1 className="hidden font-semibold text-slate-900 lg:block">{title}</h1>
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">Gemini TTS</span>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 pb-28 lg:px-8 lg:pb-10">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map(({ href, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-2 text-[11px] font-medium ${path.startsWith(href) ? "text-indigo-600" : "text-slate-500"}`}>
            <Icon className="h-5 w-5" /> {short}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5">
      <span className="rounded-xl bg-indigo-600 p-2 text-white"><AudioLines className="h-4 w-4" /></span>
      <span className="font-bold text-slate-900">SuaraStudio <span className="text-indigo-600">AI</span></span>
    </Link>
  );
}
