/** Hasil pemeriksaan workshop (prototype proses disetujui Diyan 31 Dec 2026).
 * Disimpan sebagai baris penanda di catatan kartu supaya UI aman
 * tanpa SQL baru; label dibaca dari penanda yang sama di semua halaman. */
export type HasilPemeriksaan = "hanya_service" | "ganti_part" | "menunggu_sparepart" | "gagal";
export const HASIL_LABEL: Record<HasilPemeriksaan, string> = {
  hanya_service: "Hanya Service",
  ganti_part: "Perlu Penggantian Part",
  menunggu_sparepart: "Menunggu Sparepart",
  gagal: "Gagal · Tidak Bisa Diservice",
};
const MARK = /^\[Hasil pemeriksaan: (Hanya Service|Perlu Penggantian Part|Menunggu Sparepart|Gagal Tidak Bisa Diservice)\]$/m;
const CAUSE = /^\[Penyebab gagal: (.+)\]$/m;
export function parseHasil(notes?: string | null): { hasil: HasilPemeriksaan; penyebab: string } | null {
  const m = (notes || "").match(MARK); if (!m) return null;
  const hasil = (Object.keys(HASIL_LABEL) as HasilPemeriksaan[])
    .find((k) => HASIL_LABEL[k].replace(" · ", " ") === m[1]) || "hanya_service";
  return { hasil, penyebab: (notes || "").match(CAUSE)?.[1]?.trim() || "" };
}
export function withHasil(notes: string | null | undefined, hasil: HasilPemeriksaan, penyebab = ""): string {
  const clean = (notes || "").replace(MARK, "").replace(CAUSE, "").replace(/\n{3,}/g, "\n\n").trim();
  const lines = [`[Hasil pemeriksaan: ${HASIL_LABEL[hasil].replace(" · ", " ")}]`];
  if (hasil === "gagal" && penyebab.trim()) lines.push(`[Penyebab gagal: ${penyebab.trim()}]`);
  return [clean, ...lines].filter(Boolean).join("\n");
}
/** Teks profesional untuk detail item invoice hasil pemeriksaan. */
export function hasilInvoiceDetail(notes?: string | null): string | null {
  const h = parseHasil(notes); if (!h) return null;
  if (h.hasil === "gagal") return `Hasil pemeriksaan: perangkat tidak dapat diperbaiki. Penyebab: ${h.penyebab || "kerusakan di luar kemampuan perbaikan"}. Perangkat dikembalikan dalam keadaan sama seperti saat diterima.`;
  if (h.hasil === "ganti_part") return "Hasil pemeriksaan: perlu penggantian part sesuai RAB yang disetujui pelanggan.";
  if (h.hasil === "hanya_service") return "Hasil pemeriksaan: hanya service, tanpa penggantian part.";
  return null;
}
