import { isNoClientSalutation } from "./client";
import { reportNoLabel } from "./catatan-masalah";
import {
  formatDateId,
  formatDateLongId,
  formatDurationMinutes,
  formatRp,
  invoiceNoLabel,
  rabNoLabel,
  receiptNoLabel,
  waNumber,
} from "./utils";

/**
 * Template pesan WhatsApp ke pelanggan GTG COMPUTER.
 *
 * Satu format untuk invoice, RAB, tanda terima, update estimasi,
 * dan pengingat jadwal:
 *
 *   Selamat pagi/siang/sore/malam, <Sapaan> <Nama Pelanggan>,
 *   <Nama Perusahaan/Tempat>          (hanya bila ada)
 *
 *   <isi berparagraf rapi>
 *
 *   Terima kasih.
 *   GTG COMPUTER
 *
 * Aturan tetap:
 * - Sapaan dari data pelanggan (master sapaan admin, bawaan
 *   Bapak/Ibu). Nama kosong cukup "Selamat ..., Bapak/Ibu,";
 *   perusahaan/tempat
 *   kosong tidak ditampilkan dan tidak meninggalkan baris kosong.
 * - Pesan invoice TIDAK menyebut status pembayaran.
 * - Tanda terima memakai tautan + PIN yang sama di setiap status.
 * - PIN tampil terpisah baris sendiri dalam format monospace
 *   WhatsApp (tiga backtick) agar mudah ditekan lama dan disalin.
 * - Helper ini hanya menyusun teks; nomor tujuan, tautan, dan PIN
 *   diteruskan apa adanya dari pemanggil.
 */

export interface WaRecipient {
  clientName?: string | null;
  clientCompanyName?: string | null;
  /** Sapaan tersimpan pelanggan; kosong -> Bapak/Ibu. */
  clientSalutation?: string | null;
}

const CLOSING = "Terima kasih.\nGTG COMPUTER";

/**
 * Salam waktu mengikuti jam kirim Asia/Makassar (WITA) dari
 * perangkat pengirim, apa pun zona waktu perangkatnya:
 * 04.00-10.59 pagi, 11.00-14.59 siang, 15.00-18.59 sore,
 * 19.00-03.59 malam.
 */
export function waTimeGreeting(now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 19) return "Selamat sore";
  return "Selamat malam";
}

/** Sapaan pembuka: salam waktu + nama pelanggan, lalu perusahaan/tempat bila ada. */
export function waGreeting(recipient: WaRecipient, now: Date = new Date()): string {
  const name = recipient.clientName?.trim();
  const company = recipient.clientCompanyName?.trim();
  const salutation = recipient.clientSalutation?.trim().replace(/\s+/g, " ").slice(0, 60).trim() || "Bapak/Ibu";
  const greeting = name
    ? isNoClientSalutation(salutation)
      ? `${waTimeGreeting(now)}, ${name},`
      : `${waTimeGreeting(now)}, ${salutation} ${name},`
    : isNoClientSalutation(salutation)
      ? `${waTimeGreeting(now)},`
      : `${waTimeGreeting(now)}, Bapak/Ibu,`;
  return company ? `${greeting}\n${company}` : greeting;
}

/** Gabungkan paragraf; paragraf kosong dibuang agar tidak ada baris kosong ganda. */
function joinParagraphs(paragraphs: Array<string | null | undefined>): string {
  return paragraphs
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p))
    .join("\n\n");
}

/** Susun pesan lengkap: sapaan + isi + penutup. */
export function waMessage(recipient: WaRecipient, paragraphs: Array<string | null | undefined>): string {
  return joinParagraphs([waGreeting(recipient), ...paragraphs, CLOSING]);
}

/** Tautan wa.me; nomor kosong = pelanggan dipilih manual di WhatsApp. */
export function waHref(clientWhatsapp: string | null | undefined, text: string): string {
  const encoded = encodeURIComponent(text);
  const number = waNumber(clientWhatsapp);
  return number ? `https://wa.me/${number}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/** Baris rincian "Label: nilai"; nilai kosong tidak ditampilkan. */
function detailLines(rows: Array<[string, string | null | undefined]>): string {
  return rows
    .filter(([, value]) => Boolean(value?.trim()))
    .map(([label, value]) => `${label}: ${value!.trim()}`)
    .join("\n");
}

/**
 * Paragraf PIN tanda tangan: kalimat instruksi, label jelas, lalu
 * PIN sendiri dalam format monospace WhatsApp (tiga backtick)
 * agar pelanggan mudah menekan lama dan menyalin PIN-nya saja.
 */
function signPinParagraph(instruction: string, pin: string): string {
  return `${instruction}\nPIN tanda tangan:\n\`\`\`\n${pin}\n\`\`\``;
}

export function invoiceWaText(args: WaRecipient & {
  invoiceNo: number;
  /** Judul/jenis pekerjaan bila ada; kosong tidak ditampilkan. */
  workTitle?: string | null;
  total: number;
  dueDate?: string | null;
  shareUrl: string;
  /** PIN tanda tangan; hanya diisi pemanggil bila belum ditandatangani. */
  signPin?: string | null;
  telegramSentence?: string;
}): string {
  return waMessage(args, [
    "Berikut invoice dari GTG COMPUTER.",
    detailLines([
      ["Nomor invoice", invoiceNoLabel(args.invoiceNo)],
      ["Pekerjaan", args.workTitle],
      ["Total", formatRp(args.total)],
      ["Jatuh tempo", args.dueDate ? formatDateId(args.dueDate) : null],
    ]),
    `Lihat invoice:\n${args.shareUrl}`,
    args.signPin
      ? signPinParagraph("Untuk tanda tangan penerimaan, buka tautan di atas lalu masukkan PIN berikut.", args.signPin)
      : null,
    args.telegramSentence,
  ]);
}

export function rabWaText(args: WaRecipient & {
  rabNo: number;
  title: string;
  total: number;
  validUntil?: string | null;
  shareUrl: string;
  /** PIN persetujuan; hanya diisi pemanggil bila belum ditandatangani. */
  signPin?: string | null;
  telegramSentence?: string;
}): string {
  return waMessage(args, [
    "Berikut penawaran RAB dari GTG COMPUTER.",
    detailLines([
      ["Nomor RAB", rabNoLabel(args.rabNo)],
      ["Pekerjaan", args.title],
      ["Total penawaran", formatRp(args.total)],
      ["Berlaku sampai", args.validUntil ? formatDateId(args.validUntil) : null],
    ]),
    `Lihat RAB:\n${args.shareUrl}`,
    args.signPin
      ? signPinParagraph('Bila setuju, buka tautan di atas, klik "Setujui & Tanda Tangan", lalu masukkan PIN berikut.', args.signPin)
      : null,
    args.telegramSentence,
  ]);
}

export function receiptWaText(args: WaRecipient & {
  receiptNo: number;
  itemName: string;
  /** Kalimat status tahap barang dari lib/receipt-flow.ts. */
  statusSentence: string;
  shareUrl: string;
  /** PIN tanda tangan; hanya diisi pemanggil bila belum ditandatangani. */
  signPin?: string | null;
  telegramSentence?: string;
}): string {
  return waMessage(args, [
    "Berikut tanda terima dari GTG COMPUTER.",
    detailLines([
      ["Nomor tanda terima", receiptNoLabel(args.receiptNo)],
      ["Barang", args.itemName],
    ]),
    args.statusSentence,
    `Lihat tanda terima:\n${args.shareUrl}`,
    args.signPin
      ? signPinParagraph("Untuk tanda tangan penyerah, buka tautan di atas lalu masukkan PIN berikut.", args.signPin)
      : null,
    args.telegramSentence,
  ]);
}

export function receiptEstimateWaText(args: WaRecipient & {
  receiptNo: number;
  itemName: string;
  /** Paragraf perubahan estimasi/berita dari lib/receipt-flow.ts. */
  updateParagraphs: string[];
  shareUrl: string;
  telegramSentence?: string;
}): string {
  return waMessage(args, [
    "Ada update tanda terima dari GTG COMPUTER.",
    detailLines([
      ["Nomor tanda terima", receiptNoLabel(args.receiptNo)],
      ["Barang", args.itemName],
    ]),
    ...args.updateParagraphs,
    `Riwayat lengkapnya tercatat di tanda terima yang sama:\n${args.shareUrl}`,
    args.telegramSentence,
  ]);
}

export function scheduleWaText(args: WaRecipient & {
  title: string;
  scheduledDate: string;
  startTime?: string | null;
  durationMinutes?: number | null;
  location?: string | null;
  description?: string | null;
}): string {
  const duration = formatDurationMinutes(args.durationMinutes);
  return waMessage(args, [
    "Ini pengingat jadwal dari GTG COMPUTER.",
    detailLines([
      ["Jadwal", args.title],
      ["Tanggal", formatDateLongId(args.scheduledDate)],
      ["Waktu", args.startTime ? `pukul ${args.startTime.slice(0, 5)}` : "sepanjang hari"],
      ["Durasi", duration],
      ["Lokasi", args.location],
      ["Keterangan", args.description],
    ]),
    "Mohon konfirmasi bila ada perubahan.",
  ]);
}

/** Laporan Hasil Pekerjaan: tautan + PIN buka laporan (PIN terpisah). */
export function workReportWaText(args: WaRecipient & {
  reportNo: number;
  workDescription: string;
  shareUrl: string;
  signPin?: string | null;
}): string {
  return waMessage(args, [
    "Berikut laporan hasil pekerjaan dari GTG COMPUTER.",
    detailLines([
      ["Nomor laporan", reportNoLabel(args.reportNo)],
      ["Pekerjaan", args.workDescription],
    ]),
    `Lihat laporan hasil:\n${args.shareUrl}`,
    args.signPin
      ? signPinParagraph("Untuk membuka laporan, masukkan PIN berikut sesudah membuka tautan di atas.", args.signPin)
      : null,
  ]);
}
