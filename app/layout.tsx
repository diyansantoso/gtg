import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "../lib/store";

export const metadata: Metadata = {
  title: "GTG Kerja — Catatan Pekerjaan & Nota GTG Computer",
  description: "Aplikasi catatan pekerjaan harian dan nota digital GTG Computer.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap" rel="stylesheet" />
      </head>
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
