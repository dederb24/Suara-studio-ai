import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { Shell } from "@/components/layout/Shell";
import { ToastProvider } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: "SuaraStudio AI",
  description: "Text-to-Speech dan Multi-Dialog Studio dengan Google Gemini TTS",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <ToastProvider>
          <Shell>{children}</Shell>
        </ToastProvider>
      </body>
    </html>
  );
}
