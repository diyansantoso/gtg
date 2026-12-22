import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "../lib/store";
import { AppShell } from "../components/Shell";
import { ServiceWorker } from "../components/ServiceWorker";

export const metadata: Metadata = {
  title: {
    default: "GTG COMPUTER",
    template: "%s — GTG COMPUTER",
  },
  description: "Sistem operasional GTG Computer: pekerjaan, RAB, invoice, dan katalog.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "GTG COMPUTER", statusBarStyle: "default" },
  openGraph: {
    title: "GTG COMPUTER",
    description: "IT Support Canggu, Bali.",
    type: "website",
    locale: "id_ID",
    siteName: "GTG COMPUTER",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#142b4a" },
    { media: "(prefers-color-scheme: dark)", color: "#060f1c" },
  ],
};

// Terapkan tema sebelum halaman digambar agar tidak berkedip:
// pilihan tersimpan di localStorage, bila belum ada ikuti sistem.
const themeInit = `(function(){try{var t=localStorage.getItem("gtg-theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark");}var p=localStorage.getItem("gtg-palette");if(p){document.documentElement.dataset.palette=p;}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <StoreProvider><AppShell>{children}</AppShell></StoreProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
