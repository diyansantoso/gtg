import { RECEIPT_STATUS_FLOW, type Receipt, type ReceiptStatus, type ReceiptStatusEvent } from "./types";
import { formatDateId, receiptNoLabel, waNumber } from "./utils";

/**
 * Alur perjalanan barang tanda terima:
 * Diterima -> Proses -> Siap Diambil/Diantar -> Sudah Diambil.
 * Mendukung pelanggan mengambil sendiri maupun GTG Computer
 * mengambil/mengantar barang di lokasi pelanggan; satu tautan
 * yang sama dikirim ulang tiap tahap, isinya selalu terbaru.
 */

export function nextReceiptStatus(status: ReceiptStatus): ReceiptStatus | null {
  const i = RECEIPT_STATUS_FLOW.indexOf(status);
  return i >= 0 && i < RECEIPT_STATUS_FLOW.length - 1 ? RECEIPT_STATUS_FLOW[i + 1] : null;
}

const VALID = new Set<string>(RECEIPT_STATUS_FLOW);

/** Rapikan riwayat dari database/demo; abaikan entri rusak. */
export function normalizeStatusHistory(raw: unknown): ReceiptStatusEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: ReceiptStatusEvent[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const status = (e as { status?: unknown }).status;
    const at = (e as { at?: unknown }).at;
    if (typeof status === "string" && VALID.has(status) && typeof at === "string" && at) {
      out.push({ status: status as ReceiptStatus, at });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Riwayat untuk ditampilkan. Tanda terima lama (sebelum riwayat
 * tercatat) disintesis dari waktu dibuat + status sekarang supaya
 * dokumen tetap menunjukkan perjalanan barang apa adanya.
 */
export function receiptHistoryForDisplay(
  r: Pick<Receipt, "status" | "status_history" | "created_at">,
): ReceiptStatusEvent[] {
  const history = normalizeStatusHistory(r.status_history);
  if (history.length > 0) return history;
  return r.created_at ? [{ status: r.status, at: r.created_at }] : [];
}

/** Tambah catatan waktu saat status berubah (tanpa duplikat berurutan). */
export function appendStatusHistory(
  r: Pick<Receipt, "status" | "status_history" | "created_at">,
  status: ReceiptStatus,
  at = new Date().toISOString(),
): ReceiptStatusEvent[] {
  const history = receiptHistoryForDisplay(r);
  if (history.length > 0 && history[history.length - 1].status === status) return history;
  return [...history, { status, at }];
}

/** Kalimat status untuk pesan WhatsApp, menyesuaikan tahap barang. */
export function receiptStatusSentence(
  r: Pick<Receipt, "status" | "item_name" | "estimated_done">,
): string {
  switch (r.status) {
    case "proses":
      return `Barang ${r.item_name} sedang kami proses${r.estimated_done ? `, estimasi selesai ${formatDateId(r.estimated_done)}` : ""}. Kami kabari lagi begitu selesai.`;
    case "siap_diambil":
      return `Barang ${r.item_name} sudah selesai dan siap diambil di GTG Computer, atau kami antarkan ke lokasi Anda. Silakan kabari kami untuk pengambilan/pengantaran.`;
    case "sudah_diambil":
      return `Barang ${r.item_name} sudah diambil/diserahkan kembali. Tautan berikut adalah bukti selesai tanda terima ini. Terima kasih atas kepercayaan Anda.`;
    default:
      return `Barang ${r.item_name} sudah kami terima (atau kami ambil di lokasi Anda) untuk pemeriksaan/perbaikan${r.estimated_done ? `, estimasi selesai ${formatDateId(r.estimated_done)}` : ""}.`;
  }
}

/** Tautan wa.me berisi pesan tahap sekarang + tautan tanda terima yang sama. */
export function receiptWaHref(args: {
  receipt: Pick<Receipt, "no" | "status" | "item_name" | "estimated_done" | "sign_pin" | "signed_at">;
  clientName?: string | null;
  clientWhatsapp?: string | null;
  shareUrl: string;
}): string {
  const { receipt, clientName, clientWhatsapp, shareUrl } = args;
  const text =
    `Halo ${clientName || ""}, berikut tanda terima ${receiptNoLabel(receipt.no)} dari GTG Computer. ` +
    `${receiptStatusSentence(receipt)} Lihat tanda terima: ${shareUrl}` +
    (receipt.sign_pin && !receipt.signed_at
      ? `\n\nUntuk tanda tangan penyerah, buka tautan di atas lalu masukkan PIN: ${receipt.sign_pin}`
      : "");
  const encoded = encodeURIComponent(text);
  return clientWhatsapp ? `https://wa.me/${waNumber(clientWhatsapp)}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
