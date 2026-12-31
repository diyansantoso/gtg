/**
 * Pratinjau Hapus Permanen kartu pekerjaan (khusus admin).
 *
 * Data salah/tes harus bisa dibersihkan permanen, termasuk
 * status Selesai/Invoice Dibuat, tanpa dipaksa Batalkan.
 * Pengaman profesionalnya adalah pratinjau persis sebelum
 * hapus: apa yang ikut terhapus, apa yang dipertahankan, dan
 * aturan uang yang tidak bisa dilanggar:
 * - Invoice boleh dipilih dipertahankan (tautan dilepas,
 *   kembali Belum Terhubung, pembayaran/kas/stok utuh) atau
 *   ikut dihapus HANYA bila belum ada pembayaran/kas sama
 *   sekali. Bila sudah ada pembayaran, invoice wajib
 *   dipertahankan agar kas tidak yatim.
 * - Jadwal, kartu, RAB, dan Tanda Terima terhubung ikut
 *   terhapus; pelanggan dan katalog tidak disentuh.
 * Logika murni di sini dipakai modal pratinjau dan store
 * (validasi ulang saat eksekusi), jadi yang ditampilkan
 * sama persis dengan yang dijalankan.
 */
import type { DB } from "./demo";
import type { Invoice, RabDocument, Receipt, Schedule, WorkRecord } from "./types";
import { linkedInvoiceForWork, linkedRabForWork } from "./durasi-tahap";
import { cashAmount, invoiceNoLabel, rabNoLabel, receiptNoLabel } from "./utils";

export interface WorkDeletePreview {
  work: WorkRecord;
  schedules: Schedule[];
  rab: RabDocument | null;
  invoice: Invoice | null;
  receipts: Receipt[];
  /** Pembayaran invoice tidak dibatalkan (termasuk refund). */
  paymentCount: number;
  /** Kas bersih pembayaran invoice itu. */
  paymentTotal: number;
  /** Invoice hanya boleh ikut dihapus bila belum ada pembayaran. */
  canDeleteInvoice: boolean;
  /** Baris pratinjau "Ikut terhapus permanen". */
  willDelete: string[];
  /** Baris pratinjau "Dipertahankan" bila invoice dipertahankan. */
  willKeepIfInvoiceKept: string[];
}

export function buildWorkDeletePreview(
  db: DB,
  workId: string,
): WorkDeletePreview | null {
  const work = db.work.find((w) => w.id === workId);
  if (!work) return null;
  const schedules = db.schedules
    .filter((s) => s.work_record_id === workId)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const rab = linkedRabForWork(db.rabs, work);
  const invoice = linkedInvoiceForWork(db.invoices, workId);
  const receipts = db.receipts
    .filter((r) => r.work_record_id === workId)
    .sort((a, b) => a.no - b.no);
  const payments = invoice
    ? db.payments.filter((p) => p.invoice_id === invoice.id && !p.voided_at)
    : [];
  const paymentTotal = payments.reduce((sum, p) => sum + cashAmount(p), 0);
  const canDeleteInvoice = Boolean(invoice) && payments.length === 0;

  const willDelete = [
    `Kartu pekerjaan "${work.description}" beserta catatan waktu tahapnya`,
    ...schedules.map((s) => `Jadwal "${s.title}" ${s.scheduled_date} (${s.status})`),
    ...(rab ? [`RAB ${rabNoLabel(rab.no)} beserta itemnya (${rab.status})`] : []),
    ...receipts.map((r) => `Tanda Terima ${receiptNoLabel(r.no)} (${r.status})`),
  ];
  const willKeepIfInvoiceKept = [
    ...(invoice
      ? [`Invoice ${invoiceNoLabel(invoice.no)} tetap utuh, tautannya dilepas menjadi Belum Terhubung; pembayaran, kas, dan stoknya tidak berubah`]
      : []),
    "Data pelanggan, produk/jasa katalog, dan riwayat stok tidak disentuh",
    "Penghapusan tercatat di Audit Log",
  ];

  return {
    work, schedules, rab, invoice, receipts,
    paymentCount: payments.length, paymentTotal, canDeleteInvoice,
    willDelete, willKeepIfInvoiceKept,
  };
}

/** Alasan invoice tidak boleh ikut dihapus, atau null bila boleh. */
export function invoiceDeleteBlockReason(preview: WorkDeletePreview): string | null {
  if (!preview.invoice) return null;
  if (preview.canDeleteInvoice) return null;
  return `Invoice ${invoiceNoLabel(preview.invoice.no)} sudah punya ${preview.paymentCount} pembayaran/kas tercatat, jadi wajib dipertahankan agar kas tidak yatim. Invoice akan dilepas tautannya menjadi Belum Terhubung.`;
}
