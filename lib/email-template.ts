import { formatDateId, formatRp, invoiceNoLabel, rabNoLabel, receiptNoLabel } from "./utils";
import { waGreeting, type WaRecipient } from "./whatsapp-template";
import { isNoClientSalutation } from "./client";

/**
 * Template email dokumen ke pelanggan GTG COMPUTER (RAB, Invoice,
 * Tanda Terima). Semangatnya sama dengan template WhatsApp
 * (lib/whatsapp-template.ts): salam waktu WITA, sapaan
 * sapaan master admin + nama pelanggan, nama perusahaan/tempat di bawahnya,
 * isi berparagraf, tautan dokumen, PIN tanda tangan terpisah baris
 * sendiri agar mudah disalin, penutup GTG COMPUTER.
 *
 * Desain HTML mengikuti mockup yang disetujui Diyan 22 Des 2026
 * (~/workspace/proactivity/desain-email-dokumen-gtg/): kop navy-teal
 * dengan logo GTG existing (simbol G geometris yang sama dengan
 * components/Brand.tsx, dikirim sebagai lampiran inline CID
 * cid:gtg-logo dari lib/email-logo.ts karena SVG tidak aman di
 * email), kartu ringkasan, tombol Buka Dokumen, kotak PIN
 * monospace (baris polos "PIN tanda tangan dokumen: 123456"
 * tanpa spasi antar digit agar Gmail mengenali kode utuh,
 * lalu PIN besar terpisah), footer kontak. Struktur tabel + inline style
 * email-safe, lebar maks 600px responsif, tanpa gambar eksternal.
 * Versi teks polos tetap dikirim bersamaan.
 *
 * Tahap awal email berisi tautan dokumen saja, tanpa lampiran PDF.
 * Helper ini hanya menyusun subjek + isi; pengiriman SMTP ada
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
  // Baris polos "PIN tanda tangan dokumen: 123456" agar Gmail
  // mengenali kode utuh seperti kode keamanan; digit tanpa spasi.
  return `${instruction}\nPIN tanda tangan dokumen: ${pin}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

interface SummaryRow {
  label: string;
  value: string;
  /** Nilai tebal navy (nomor dokumen). */
  strong?: boolean;
  /** Nilai oranye lembut (jatuh tempo / masa berlaku). */
  warn?: boolean;
  /** Nilai tampil sebagai lencana status teal. */
  badge?: boolean;
}

interface EmailDesign {
  eyebrow: string;
  title: string;
  intro: string;
  rows: SummaryRow[];
  /** Baris total besar teal di kartu ringkasan (invoice/RAB). */
  total?: { label: string; value: string } | null;
  buttonLabel: string;
  shareUrl: string;
  pinInstruction?: string | null;
  signPin?: string | null;
  note?: { label: string; text: string } | null;
}

/** HTML email desain mockup: tabel + inline style, maks 600px. */
function designHtml(recipient: WaRecipient, design: EmailDesign): string {
  const [greeting, company] = waGreeting(recipient).split("\n");
  const rows = design.rows
    .filter((row) => row.value?.trim())
    .map((row) => {
      const value = row.badge
        ? `<span style="display:inline-block;background:#ccfbf1;color:#0f766e;font-size:12px;font-weight:bold;padding:4px 12px;border-radius:999px">${escapeHtml(row.value)}</span>`
        : escapeHtml(row.value);
      const style = row.strong
        ? "padding:5px 0;font-weight:bold;color:#0a1829"
        : row.warn
          ? "padding:5px 0;font-weight:bold;color:#b45309"
          : "padding:5px 0;color:#0a1829";
      return `<tr><td style="padding:5px 0">${escapeHtml(row.label)}</td><td align="right" style="${style}">${value}</td></tr>`;
    })
    .join("");
  const totalRow = design.total
    ? `<tr><td colspan="2" style="border-top:1px solid #d7e2ee;font-size:0;line-height:0;padding-top:10px">&nbsp;</td></tr>
              <tr><td style="font-size:15px;font-weight:bold;color:#0a1829">${escapeHtml(design.total.label)}</td>
                  <td align="right" style="font-size:22px;font-weight:bold;color:#0d9488">${escapeHtml(design.total.value)}</td></tr>`
    : "";
  const pinBox = design.signPin
    ? `<!-- PIN -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f0fdfa;border:1.5px dashed #14b8a6;border-radius:12px">
          <tr><td align="center" style="padding:18px 20px">
            <div style="font-size:13px;line-height:1.6;color:#334e68">${escapeHtml(design.pinInstruction || "Buka dokumen di atas lalu masukkan PIN berikut:")}</div>
            <div style="font-size:14px;color:#334e68;margin-top:8px">PIN tanda tangan dokumen: ${escapeHtml(design.signPin)}</div>
            <div style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:bold;letter-spacing:10px;color:#0a1829;margin:10px 0 2px">${escapeHtml(design.signPin)}</div>
            <div style="font-size:12px;color:#627d98">Tekan lama angka di atas untuk menyalin PIN</div>
          </td></tr>
        </table>`
    : "";
  const note = design.note
    ? `<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#627d98"><b style="color:#334e68">${escapeHtml(design.note.label)}</b> ${escapeHtml(design.note.text)}</p>`
    : "";
  return `<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#e8eef4">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(design.title)} dari GTG COMPUTER</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#e8eef4">
 <tr><td align="center" style="padding:24px 10px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Arial,Helvetica,sans-serif">
    <!-- Kop -->
    <tr><td bgcolor="#0a1829" style="background:#0a1829;background:linear-gradient(120deg,#0a1829 0%,#142b4a 70%,#0f3d3a 100%);padding:26px 32px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
        <td><img src="cid:gtg-logo" width="52" height="52" alt="GTG" style="display:block;width:52px;height:52px;border:0;border-radius:12px"></td>
        <td style="padding-left:16px">
          <div style="font-size:21px;font-weight:bold;color:#ffffff;letter-spacing:1px">GTG COMPUTER</div>
          <div style="font-size:13px;color:#7dd3c8;margin-top:3px">IT Support Canggu, Bali</div>
        </td>
      </tr></table>
    </td></tr>
    <tr><td style="height:4px;background:#14b8a6;font-size:0;line-height:0">&nbsp;</td></tr>
    <!-- Isi -->
    <tr><td style="padding:30px 32px 8px">
      <div style="font-size:12px;font-weight:bold;letter-spacing:2px;color:#0d9488">${escapeHtml(design.eyebrow)}</div>
      <div style="font-size:24px;font-weight:bold;color:#0a1829;margin:6px 0 18px">${escapeHtml(design.title)}</div>
      <p style="margin:0 0 4px;font-size:15px;line-height:1.65;color:#243b53">${escapeHtml(greeting)}</p>
      ${company ? `<p style="margin:0 0 6px;font-size:13px;color:#627d98">${escapeHtml(company)}</p>` : ""}
      <p style="margin:0 0 20px;font-size:15px;line-height:1.65;color:#243b53">${escapeHtml(design.intro)}</p>
      <!-- Kartu ringkasan -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#eef3f8;border:1px solid #d7e2ee;border-radius:12px">
        <tr><td style="padding:18px 20px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;color:#334e68">
            ${rows}
            ${totalRow}
          </table>
        </td></tr>
      </table>
      <!-- Tombol -->
      <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="border-collapse:collapse;margin:26px auto 6px">
        <tr><td bgcolor="#0d9488" style="background:#0d9488;border-radius:999px">
          <a href="${escapeHtml(design.shareUrl)}" target="_blank" style="display:inline-block;padding:15px 38px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px">${escapeHtml(design.buttonLabel)}</a>
        </td></tr>
      </table>
      <p style="margin:6px 0 22px;text-align:center;font-size:12px;color:#829ab1">Tombol membuka dokumen resmi di it.gtg.my.id</p>
      ${pinBox}
      ${note}
      <p style="margin:18px 0 26px;font-size:15px;line-height:1.65;color:#243b53">Terima kasih.<br><b>GTG COMPUTER</b></p>
    </td></tr>
    <!-- Footer -->
    <tr><td bgcolor="#0a1829" style="background:#0a1829;padding:22px 32px;text-align:center">
      <div style="font-size:14px;font-weight:bold;color:#ffffff">GTG COMPUTER</div>
      <div style="font-size:12px;color:#9fb3c8;margin-top:5px;line-height:1.7">IT Support Canggu, Bali<br>WA: 08561630990 &nbsp;&middot;&nbsp; it@gtg.my.id &nbsp;&middot;&nbsp; gtg.my.id</div>
    </td></tr>
  </table>
 </td></tr>
</table>
</body>
</html>`;
}

function build(
  subject: string,
  recipient: WaRecipient,
  paragraphs: Array<string | null | undefined>,
  design: EmailDesign,
): DocumentEmail {
  const text = joinParagraphs([waGreeting(recipient), ...paragraphs, "Terima kasih.\nGTG COMPUTER"]);
  return { subject, text, html: designHtml(recipient, design) };
}

export function invoiceEmail(args: WaRecipient & {
  invoiceNo: number;
  workTitle?: string | null;
  total: number;
  issueDate?: string | null;
  dueDate?: string | null;
  shareUrl: string;
  signPin?: string | null;
}): DocumentEmail {
  const no = invoiceNoLabel(args.invoiceNo);
  return build(`Invoice ${no} dari GTG COMPUTER`, args, [
    "Berikut invoice dari GTG COMPUTER.",
    detailLines([
      ["Nomor invoice", no],
      ["Pekerjaan", args.workTitle],
      ["Tanggal terbit", args.issueDate ? formatDateId(args.issueDate) : null],
      ["Total", formatRp(args.total)],
      ["Jatuh tempo", args.dueDate ? formatDateId(args.dueDate) : null],
    ]),
    `Lihat invoice:\n${args.shareUrl}`,
    args.signPin
      ? pinParagraph("Untuk tanda tangan penerimaan, buka tautan di atas lalu masukkan PIN berikut.", args.signPin)
      : null,
  ], {
    eyebrow: "INVOICE",
    title: `Invoice ${no}`,
    intro: "Terima kasih atas kepercayaannya. Berikut invoice dari GTG COMPUTER untuk pekerjaan yang telah selesai kami kerjakan.",
    rows: [
      { label: "Nomor invoice", value: no, strong: true },
      { label: "Pekerjaan", value: args.workTitle || "" },
      { label: "Tanggal terbit", value: args.issueDate ? formatDateId(args.issueDate) : "" },
      { label: "Jatuh tempo", value: args.dueDate ? formatDateId(args.dueDate) : "", warn: true },
    ],
    total: { label: "Total pembayaran", value: formatRp(args.total) },
    buttonLabel: "Buka Dokumen Invoice",
    shareUrl: args.shareUrl,
    pinInstruction: "Untuk tanda tangan penerimaan, buka dokumen di atas lalu masukkan PIN berikut:",
    signPin: args.signPin,
    note: {
      label: "Ketentuan pembayaran:",
      text: "pembayaran setelah pekerjaan selesai dan diuji bersama, kecuali ada kesepakatan tertulis lain. Transfer ke rekening yang tercantum pada dokumen, lalu konfirmasi bukti transfer melalui WhatsApp.",
    },
  });
}

export function rabEmail(args: WaRecipient & {
  rabNo: number;
  title: string;
  total: number;
  issueDate?: string | null;
  validUntil?: string | null;
  shareUrl: string;
  signPin?: string | null;
}): DocumentEmail {
  const no = rabNoLabel(args.rabNo);
  return build(`Penawaran RAB ${no} dari GTG COMPUTER`, args, [
    "Berikut penawaran RAB dari GTG COMPUTER.",
    detailLines([
      ["Nomor RAB", no],
      ["Pekerjaan", args.title],
      ["Tanggal penawaran", args.issueDate ? formatDateId(args.issueDate) : null],
      ["Total penawaran", formatRp(args.total)],
      ["Berlaku sampai", args.validUntil ? formatDateId(args.validUntil) : null],
    ]),
    `Lihat RAB:\n${args.shareUrl}`,
    args.signPin
      ? pinParagraph('Bila setuju, buka tautan di atas, klik "Setujui & Tanda Tangan", lalu masukkan PIN berikut.', args.signPin)
      : null,
  ], {
    eyebrow: "PENAWARAN RAB",
    title: `RAB ${no}`,
    intro: isNoClientSalutation(args.clientSalutation)
      ? "Berikut penawaran RAB dari GTG COMPUTER sesuai kebutuhan yang disampaikan. Rincian pekerjaan dan harga dapat dilihat pada dokumen."
      : "Berikut penawaran RAB dari GTG COMPUTER sesuai kebutuhan yang Bapak/Ibu sampaikan. Rincian pekerjaan dan harga dapat dilihat pada dokumen.",
    rows: [
      { label: "Nomor RAB", value: no, strong: true },
      { label: "Pekerjaan", value: args.title || "" },
      { label: "Tanggal penawaran", value: args.issueDate ? formatDateId(args.issueDate) : "" },
      { label: "Berlaku sampai", value: args.validUntil ? formatDateId(args.validUntil) : "", warn: true },
    ],
    total: { label: "Total penawaran", value: formatRp(args.total) },
    buttonLabel: "Buka Dokumen RAB",
    shareUrl: args.shareUrl,
    pinInstruction: "Bila setuju, buka dokumen di atas, klik “Setujui & Tanda Tangan”, lalu masukkan PIN berikut:",
    signPin: args.signPin,
    note: {
      label: "Catatan:",
      text: "harga berlaku sampai tanggal masa berlaku di atas. Pekerjaan dimulai setelah penawaran disetujui dan jadwal disepakati bersama.",
    },
  });
}

const RECEIPT_STATUS_LABELS: Record<string, string> = {
  diterima: "Diterima untuk diperiksa",
  proses: "Sedang diproses",
  siap_diambil: "Siap diambil",
  sudah_diambil: "Sudah diambil",
};

export function receiptEmail(args: WaRecipient & {
  receiptNo: number;
  itemName: string;
  status?: string | null;
  statusSentence: string;
  receivedDate?: string | null;
  shareUrl: string;
  signPin?: string | null;
}): DocumentEmail {
  const no = receiptNoLabel(args.receiptNo);
  const statusLabel = RECEIPT_STATUS_LABELS[args.status || "diterima"] || "";
  return build(`Tanda Terima ${no} dari GTG COMPUTER`, args, [
    "Berikut tanda terima dari GTG COMPUTER.",
    detailLines([
      ["Nomor tanda terima", no],
      ["Barang", args.itemName],
      ["Tanggal", args.receivedDate ? formatDateId(args.receivedDate) : null],
      ["Status", statusLabel || null],
    ]),
    args.statusSentence,
    `Lihat tanda terima:\n${args.shareUrl}`,
    args.signPin
      ? pinParagraph("Untuk tanda tangan penyerah, buka tautan di atas lalu masukkan PIN berikut.", args.signPin)
      : null,
  ], {
    eyebrow: "TANDA TERIMA",
    title: `Tanda Terima ${no}`,
    intro: isNoClientSalutation(args.clientSalutation)
      ? "Berikut tanda terima dari GTG COMPUTER. Barang sudah kami terima dan tercatat dengan aman."
      : "Berikut tanda terima dari GTG COMPUTER. Barang Bapak/Ibu sudah kami terima dan tercatat dengan aman.",
    rows: [
      { label: "Nomor tanda terima", value: no, strong: true },
      { label: "Barang", value: args.itemName || "" },
      { label: "Tanggal", value: args.receivedDate ? formatDateId(args.receivedDate) : "" },
      { label: "Status", value: statusLabel, badge: true },
    ],
    buttonLabel: "Buka Tanda Terima",
    shareUrl: args.shareUrl,
    pinInstruction: "Untuk tanda tangan penyerah, buka dokumen di atas lalu masukkan PIN berikut:",
    signPin: args.signPin,
    note: { label: "Catatan:", text: args.statusSentence },
  });
}

/** Validasi email sederhana untuk form + API (satu alamat). */
export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
