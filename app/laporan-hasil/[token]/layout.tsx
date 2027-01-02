import type { Metadata } from "next";

// Judul khusus tautan pelanggan agar pratinjau WhatsApp bersih.
export const metadata: Metadata = {
  title: { absolute: "GTG COMPUTER — Laporan Hasil Pekerjaan" },
  description: "Laporan hasil pekerjaan GTG Computer — IT Support Canggu, Bali.",
  openGraph: {
    title: "GTG COMPUTER — Laporan Hasil Pekerjaan",
    description: "Laporan hasil pekerjaan GTG Computer — IT Support Canggu, Bali.",
    type: "website",
    locale: "id_ID",
    siteName: "GTG COMPUTER",
  },
  twitter: {
    card: "summary",
    title: "GTG COMPUTER — Laporan Hasil Pekerjaan",
    description: "Laporan hasil pekerjaan GTG Computer — IT Support Canggu, Bali.",
  },
  robots: { index: false, follow: false },
};

export default function LaporanHasilPublikLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
