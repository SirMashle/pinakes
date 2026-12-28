import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { AppProviders } from "@/presentation/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "PINAKES · Библиографический Архив",
  description:
    "Личный книжный каталог и скрипторий прочитанных и разыскиваемых фолиантов по заветам Каллимаха Александрийского.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PINAKES",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#090807",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" data-theme="obsidian" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=Forum&family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
        />
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-ink selection:bg-bronze/30 selection:text-ink">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
