import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "@/styles/globals.css";
import { AppProviders } from "@/components/layout/app-providers";
import { Sidebar } from "@/components/layout/sidebar";
import { ThemeScript } from "@/components/layout/theme-script";
import { APP_NAME, APP_TAGLINE, SITE_URL } from "@/constants/app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${APP_NAME} · ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "دستیار هوشمند مشاوره املاک: بودجه و هدفت را بگو، محله‌ها و سناریوها را مقایسه کن.",
  openGraph: { type: "website", locale: "fa_IR", siteName: APP_NAME, title: APP_NAME, description: APP_TAGLINE },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6fa" },
    { media: "(prefers-color-scheme: dark)", color: "#111827" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-white">
          رفتن به محتوای اصلی
        </a>
        <div className="flex min-h-dvh">
          <Sidebar />
          <main id="main" className="min-w-0 flex-1">
            {children}
          </main>
        </div>
        <AppProviders />
      </body>
    </html>
  );
}
