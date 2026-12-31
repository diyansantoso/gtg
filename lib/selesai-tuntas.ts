import { effectiveFlow, type Invoice, type InvoiceItem, type Payment, type Receipt, type Schedule, type WorkRecord } from "./types";
import { deriveStatus } from "./utils";

/**
 * Label Selesai Tuntas (pilihan Diyan 31 Dec 2026): hanya bila
 * semua benar-benar selesai — pekerjaan selesai, device sudah
 * diantar/diambil bila relevan, invoice terbit, pembayaran
 * lunas, tidak menunggu sparepart/kunjungan/jadwal aktif.
 * Kurang satu: label menyebut kekurangannya, netral jelas.
 * Tanpa kartu pekerjaan (invoice Belum Terhubung) -> null,
 * tidak diklaim tuntas karena riwayat belum ada.
 */
export interface SelesaiTuntasInfo { label: string; tuntas: boolean; }

export function selesaiTuntasInfo(input: {
  work?: WorkRecord | null;
  invoice?: Invoice | null;
  items?: InvoiceItem[];
  payments?: Payment[];
  schedules?: Schedule[];
  receipts?: Receipt[];
}): SelesaiTuntasInfo | null {
  const w = input.work;
  if (!w || w.status === "batal") return null;
  const flow = effectiveFlow(w);
  if (flow === "menunggu_sparepart") return { label: "Menunggu Sparepart", tuntas: false };
  if (flow === "kunjungan_lagi") return { label: "Menunggu Kunjungan Lagi", tuntas: false };
  if (flow === "siap_diantar") return { label: "Selesai · Belum Diantar", tuntas: false };
  if (flow === "siap_diambil") return { label: "Selesai · Belum Diambil", tuntas: false };
  const done = flow === "selesai" || flow === "invoice_dibuat" || flow === "diambil_pelanggan" || w.status === "selesai";
  if (!done) return null;
  const activeSchedule = (input.schedules || []).some((s) => s.work_record_id === w.id && s.status === "terjadwal");
  if (activeSchedule) return { label: "Selesai · Menunggu Jadwal", tuntas: false };
  const receipt = (input.receipts || []).find((r) => r.work_record_id === w.id);
  if (receipt && receipt.status !== "sudah_diambil") return { label: "Selesai · Belum Diambil/Diantar", tuntas: false };
  const inv = input.invoice;
  if (!inv || inv.status === "batal") return { label: "Selesai · Belum Invoice", tuntas: false };
  // Sumber lunas sama persis dengan invoiceSummary/status Lunas:
  // item DAN pembayaran disaring milik invoice ini saja. Tanpa
  // saring item, total membengkak oleh item invoice lain sehingga
  // invoice lunas salah terbaca Menunggu Pembayaran (31 Dec 15:20).
  const status = deriveStatus(
    inv,
    (input.items || []).filter((i) => i.invoice_id === inv.id),
    (input.payments || []).filter((p) => p.invoice_id === inv.id),
  );
  if (status !== "lunas") return { label: "Selesai · Menunggu Pembayaran", tuntas: false };
  return { label: "Selesai Tuntas", tuntas: true };
}
