import type { Metadata } from "next";

// Judul khusus tautan pelanggan agar pratinjau WhatsApp bersih:
// cukup nama usaha dan dokumennya, tanpa istilah sistem internal.
export const metadata: Metadata = {
  title: { absolute: "GTG COMPUTER — RAB" },
  description: "Rencana Anggaran Biaya GTG Computer — IT Support Canggu, Bali.",
  openGraph: {
    title: "GTG COMPUTER — RAB",
    description: "Rencana Anggaran Biaya GTG Computer — IT Support Canggu, Bali.",
    type: "website",
    locale: "id_ID",
    siteName: "GTG COMPUTER",
  },
  twitter: {
    card: "summary",
    title: "GTG COMPUTER — RAB",
    description: "Rencana Anggaran Biaya GTG Computer — IT Support Canggu, Bali.",
  },
  robots: { index: false, follow: false },
};

export default function RabPublikLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
