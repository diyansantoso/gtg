import { RECEIPT_STATUS_FLOW, effectiveFlow, type Receipt, type ReceiptEstimateEvent, type ReceiptStatus, type ReceiptStatusEvent, type Schedule, type WorkRecord, type WorkStageEvent } from "./types";
import { formatDateId } from "./utils";
import { receiptEstimateWaText, receiptWaText, waHref } from "./whatsapp-template";
import { telegramWaSentence } from "./telegram-link";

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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Rapikan riwayat estimasi dari database/demo; abaikan entri rusak. */
export function normalizeEstimateHistory(raw: unknown): ReceiptEstimateEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: ReceiptEstimateEvent[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    const from = typeof o.from === "string" && DATE_RE.test(o.from) ? o.from : null;
    const to = typeof o.to === "string" && DATE_RE.test(o.to) ? o.to : null;
    const reason = typeof o.reason === "string" ? o.reason.trim() : "";
    const note = typeof o.note === "string" && o.note.trim() ? o.note.trim() : null;
    const at = typeof o.at === "string" ? o.at : "";
    if (reason && at) out.push({ from, to, reason, note, at });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Catatan estimasi/berita paling baru, atau null bila belum pernah. */
export function latestEstimateEvent(
  r: Pick<Receipt, "estimate_history">,
): ReceiptEstimateEvent | null {
  const history = normalizeEstimateHistory(r.estimate_history);
  return history.length > 0 ? history[history.length - 1] : null;
}

/**
 * Tautan wa.me untuk mengabari pelanggan soal update estimasi/berita
 * terbaru, memakai tautan tanda terima yang sama. Jejak lama -> baru
 * dan alasannya ikut disebut supaya pelanggan tahu ini bukan asal ubah.
 */
export function receiptEstimateWaHref(args: {
  receipt: Pick<Receipt, "no" | "item_name" | "estimated_done" | "estimate_history" | "share_token">;
  clientName?: string | null;
  clientCompanyName?: string | null;
  clientSalutation?: string | null;
  clientWhatsapp?: string | null;
  shareUrl: string;
}): string | null {
  const ev = latestEstimateEvent(args.receipt);
  if (!ev) return null;
  const changed = ev.from !== ev.to;
  const updateParagraphs = [
    changed
      ? `Estimasi selesai berubah dari ${ev.from ? formatDateId(ev.from) : "belum ditentukan"} menjadi ${ev.to ? formatDateId(ev.to) : "belum ditentukan"}.\nAlasan: ${ev.reason}.`
      : `Berita: ${ev.reason}.\nEstimasi selesai tetap ${args.receipt.estimated_done ? formatDateId(args.receipt.estimated_done) : "belum ditentukan"}.`,
  ];
  if (ev.note) updateParagraphs.push(ev.note);
  return waHref(args.clientWhatsapp, receiptEstimateWaText({
    clientName: args.clientName,
    clientCompanyName: args.clientCompanyName,
    clientSalutation: args.clientSalutation,
    receiptNo: args.receipt.no,
    itemName: args.receipt.item_name,
    updateParagraphs,
    shareUrl: args.shareUrl,
    telegramSentence: telegramWaSentence("receipt", args.receipt.share_token),
  }));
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

/** Pesan WhatsApp tahap sekarang + tautan tanda terima yang sama. */
export function receiptWaMessage(args: {
  receipt: Pick<Receipt, "no" | "status" | "item_name" | "estimated_done" | "sign_pin" | "signed_at" | "share_token">;
  clientName?: string | null;
  clientCompanyName?: string | null;
  clientSalutation?: string | null;
  clientWhatsapp?: string | null;
  shareUrl: string;
}): string {
  const { receipt, clientName, clientCompanyName, clientSalutation, shareUrl } = args;
  return receiptWaText({
    clientName,
    clientCompanyName,
    clientSalutation,
    receiptNo: receipt.no,
    itemName: receipt.item_name,
    statusSentence: receiptStatusSentence(receipt),
    shareUrl,
    signPin: receipt.sign_pin && !receipt.signed_at ? receipt.sign_pin : null,
    telegramSentence: telegramWaSentence("receipt", receipt.share_token),
  });
}

/** Tautan wa.me berisi pesan tahap sekarang + tautan tanda terima yang sama. */
export function receiptWaHref(args: Parameters<typeof receiptWaMessage>[0]): string {
  return waHref(args.clientWhatsapp, receiptWaMessage(args));
}

/** Status DB tanda terima yang diturunkan dari tahap kartu (satu kebenaran). */
export function receiptStatusForWorkFlow(flow: string | null | undefined): ReceiptStatus | null {
  if (["barang_workshop", "dikerjakan_workshop", "menunggu_sparepart", "pelanggan_datang"].includes(flow || "")) return "proses";
  if (flow === "siap_diantar" || flow === "siap_diambil") return "siap_diambil";
  if (flow === "selesai" || flow === "invoice_dibuat" || flow === "diambil_pelanggan") return "sudah_diambil";
  return null;
}
/** Label persis kejadian, sama di Jadwal, Pekerjaan, dan detail tanda terima. */
export function receiptSyncLabel(args: {
  receipt: Pick<Receipt, "status">;
  work?: Pick<WorkRecord, "status" | "flow_status"> | null;
  schedules?: Schedule[]; events?: WorkStageEvent[];
}): string {
  const { receipt, work, schedules = [], events = [] } = args;
  if (!work) return receipt.status === "diterima" ? "Barang di Workshop" : receipt.status === "proses" ? "Barang di Workshop"
    : receipt.status === "siap_diambil" ? "Siap Diambil" : "Sudah Dikembalikan";
  const flow = effectiveFlow(work);
  const datang = schedules.some((x) => x.kind === "datang_workshop")
    || events.some((e) => ["pelanggan_datang", "siap_diambil", "diambil_pelanggan"].includes(e.stage))
    || ["pelanggan_datang", "siap_diambil", "diambil_pelanggan"].includes(flow);
  if (["barang_workshop", "dikerjakan_workshop", "menunggu_sparepart", "pelanggan_datang"].includes(flow)) return "Barang di Workshop";
  if (flow === "siap_diambil") return "Siap Diambil";
  if (flow === "diambil_pelanggan") return "Diambil Pelanggan";
  if (flow === "siap_diantar") {
    const antarJalan = events.some((e) => e.stage === "antar_kembali")
      && schedules.some((x) => x.kind === "antar_kembali" && x.status === "terjadwal");
    return antarJalan ? "Sedang Diantar" : "Siap Diantar";
  }
  if (flow === "berangkat" || flow === "terjadwal") {
    return events.some((e) => e.stage === "siap_diantar" || e.stage === "antar_kembali") ? "Sedang Diantar" : "Barang di Workshop";
  }
  if (flow === "selesai" || flow === "invoice_dibuat") return datang ? "Diambil Pelanggan" : "Sudah Dikembalikan";
  return receipt.status === "siap_diambil" ? (datang ? "Siap Diambil" : "Siap Diantar")
    : receipt.status === "sudah_diambil" ? (datang ? "Diambil Pelanggan" : "Sudah Dikembalikan") : "Barang di Workshop";
}
