import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "../lib/store";
import { AppShell } from "../components/Shell";
import { ServiceWorker } from "../components/ServiceWorker";
import { RowHoverEnhancer } from "../components/RowHoverEnhancer";

export const metadata: Metadata = {
  title: {
    default: "GTG COMPUTER",
    template: "%s — GTG COMPUTER",
  },
  description: "Sistem operasional GTG Computer: pekerjaan, RAB, invoice, dan katalog.",
  manifest: "/manifest.webmanifest",
  // Nama file berversi agar favicon lama di cache browser tidak bertahan.
  icons: {
    icon: [{ url: "/favicon-gtg-20261229.svg", type: "image/svg+xml" }],
    shortcut: ["/favicon-gtg-20261229.svg"],
    apple: [{ url: "/apple-icon?v=20261229", sizes: "180x180", type: "image/png" }],
  },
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

// Font rekomendasi GTG: Inter bawaan, Plus Jakarta Sans dan
// IBM Plex Sans sebagai pilihan personal di Pengaturan > Profil akun.
// next/font mengunduh dan menyajikan font dari domain sendiri
// (tanpa permintaan ke Google saat runtime) dengan fallback sistem.
const fontInter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-inter", display: "swap" });
const fontJakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-jakarta", display: "swap" });
const fontPlex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex", display: "swap" });

// Terapkan tema sebelum halaman digambar agar tidak berkedip:
// pilihan tersimpan di localStorage, bila belum ada ikuti sistem.
const themeInit = `(function(){try{var t=localStorage.getItem("gtg-theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark");}var p=localStorage.getItem("gtg-palette");if(p){document.documentElement.dataset.palette=p;}var f=localStorage.getItem("gtg-font");if(f){document.documentElement.dataset.font=f;}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${fontInter.variable} ${fontJakarta.variable} ${fontPlex.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <StoreProvider><AppShell>{children}</AppShell></StoreProvider>
        <ServiceWorker />
        <RowHoverEnhancer />
      </body>
    </html>
  );
}
