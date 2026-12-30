import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "@/styles/globals.css";
import { AppProviders } from "@/components/layout/app-providers";
import { ThemeScript } from "@/components/layout/theme-script";
import { MiniAppProvider } from "@/components/mini-app/mini-app-provider";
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
  themeColor: "#ffc501",
  userScalable: false,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <ThemeScript />
        {/* Telegram Mini App: tells the client SDK about our light/dark scheme BEFORE it boots.
            Loading the SDK itself is deferred to MiniAppProvider so the web stays a plain web app. */}
        <meta name="telegram-capable" content="true" />
        <meta name="telegram-web-app-capable" content="true" />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-ink">
          رفتن به محتوای اصلی
        </a>
        <MiniAppProvider>
          {children}
          <AppProviders />
        </MiniAppProvider>
      </body>
    </html>
  );
}
