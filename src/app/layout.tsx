import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Morning",
  description: "Bedroom morning board for the TV, with a JSON API for bots and a future Roku channel.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Morning", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#05070b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <link rel="preload" href="/tvos-backdrop.jpg" as="image" />
      </head>
      <body>{children}</body>
    </html>
  );
}
