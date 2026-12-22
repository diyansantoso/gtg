import { formatDateId, formatRp, invoiceNoLabel, rabNoLabel, receiptNoLabel } from "./utils";
import { waGreeting, type WaRecipient } from "./whatsapp-template";

/**
 * Template email dokumen ke pelanggan GTG COMPUTER (RAB, Invoice,
 * Tanda Terima). Semangatnya sama dengan template WhatsApp
 * (lib/whatsapp-template.ts): salam waktu WITA, sapaan
 * Bapak/Ibu/Kak + nama pelanggan, nama perusahaan/tempat di bawahnya,
 * isi berparagraf, tautan dokumen, PIN tanda tangan terpisah baris
 * sendiri agar mudah disalin, penutup GTG COMPUTER.
 *
 * Tahap awal email berisi tautan dokumen saja, tanpa lampiran PDF.
 * Helper ini hanya menyusun subjek + isi teks; pengiriman SMTP ada
 * di app/api/admin/send-document-email/route.ts (server saja).
 */

export type DocumentEmailKind = "invoice" | "rab" | "receipt";

export interface DocumentEmail {
  subject: string;
  text: string;
  html: string;
}

function joinParagraphs(paragraphs: Array<string | null | undefined>): string {
  return paragraphs
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p))
    .join("\n\n");
}

function detailLines(rows: Array<[string, string | null | undefined]>): string {
  return rows
    .filter(([, value]) => Boolean(value?.trim()))
    .map(([label, value]) => `${label}: ${value!.trim()}`)
    .join("\n");
}

function pinParagraph(instruction: string, pin: string): string {
  return `${instruction}\nPIN tanda tangan:\n${pin}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Versi HTML sederhana dari teks: paragraf + tautan bisa diklik. */
function textToHtml(text: string): string {
  const paragraphs = text.split("\n\n").map((paragraph) => {
    const lines = paragraph.split("\n").map((line) => {
      const url = line.trim();
      if (/^https?:\/\/\S+$/.test(url)) {
        return `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`;
      }
      return escapeHtml(line);
    });
    return `<p style="margin:0 0 14px;line-height:1.6">${lines.join("<br>")}</p>`;
  });
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#0f172a">${paragraphs.join("")}</div>`;
}

function build(subject: string, recipient: WaRecipient, paragraphs: Array<string | null | undefined>): DocumentEmail {
  const text = joinParagraphs([waGreeting(recipient), ...paragraphs, "Terima kasih.\nGTG COMPUTER"]);
  return { subject, text, html: textToHtml(text) };
}

export function invoiceEmail(args: WaRecipient & {
  invoiceNo: number;
  workTitle?: string | null;
  total: number;
  dueDate?: string | null;
  shareUrl: string;
  signPin?: string | null;
}): DocumentEmail {
  return build(`Invoice ${invoiceNoLabel(args.invoiceNo)} dari GTG COMPUTER`, args, [
    "Berikut invoice dari GTG COMPUTER.",
    detailLines([
      ["Nomor invoice", invoiceNoLabel(args.invoiceNo)],
      ["Pekerjaan", args.workTitle],
      ["Total", formatRp(args.total)],
      ["Jatuh tempo", args.dueDate ? formatDateId(args.dueDate) : null],
    ]),
    `Lihat invoice:\n${args.shareUrl}`,
    args.signPin
      ? pinParagraph("Untuk tanda tangan penerimaan, buka tautan di atas lalu masukkan PIN berikut.", args.signPin)
      : null,
  ]);
}

export function rabEmail(args: WaRecipient & {
  rabNo: number;
  title: string;
  total: number;
  validUntil?: string | null;
  shareUrl: string;
  signPin?: string | null;
}): DocumentEmail {
  return build(`Penawaran RAB ${rabNoLabel(args.rabNo)} dari GTG COMPUTER`, args, [
    "Berikut penawaran RAB dari GTG COMPUTER.",
    detailLines([
      ["Nomor RAB", rabNoLabel(args.rabNo)],
      ["Pekerjaan", args.title],
      ["Total penawaran", formatRp(args.total)],
      ["Berlaku sampai", args.validUntil ? formatDateId(args.validUntil) : null],
    ]),
    `Lihat RAB:\n${args.shareUrl}`,
    args.signPin
      ? pinParagraph('Bila setuju, buka tautan di atas, klik "Setujui & Tanda Tangan", lalu masukkan PIN berikut.', args.signPin)
      : null,
  ]);
}

export function receiptEmail(args: WaRecipient & {
  receiptNo: number;
  itemName: string;
  statusSentence: string;
  shareUrl: string;
  signPin?: string | null;
}): DocumentEmail {
  return build(`Tanda Terima ${receiptNoLabel(args.receiptNo)} dari GTG COMPUTER`, args, [
    "Berikut tanda terima dari GTG COMPUTER.",
    detailLines([
      ["Nomor tanda terima", receiptNoLabel(args.receiptNo)],
      ["Barang", args.itemName],
    ]),
    args.statusSentence,
    `Lihat tanda terima:\n${args.shareUrl}`,
    args.signPin
      ? pinParagraph("Untuk tanda tangan penyerah, buka tautan di atas lalu masukkan PIN berikut.", args.signPin)
      : null,
  ]);
}

/** Validasi email sederhana untuk form + API (satu alamat). */
export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
