import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { requireActiveUser, type ActiveUser } from "../../../../lib/server/require-active-user";
import {
  invoiceEmail,
  isValidEmail,
  rabEmail,
  receiptEmail,
  type DocumentEmail,
  type DocumentEmailKind,
} from "../../../../lib/email-template";
import { receiptStatusSentence } from "../../../../lib/receipt-flow";
import { GTG_LOGO_CID, GTG_LOGO_PNG_BASE64 } from "../../../../lib/email-logo";
import { customLogoExtension, parseCustomLogo } from "../../../../lib/logo";
import type { ReceiptStatus } from "../../../../lib/types";

/**
 * Kirim RAB/Invoice/Tanda Terima via email dari it@gtg.my.id.
 *
 * Keamanan:
 * - Hanya pengguna login aktif (admin/teknisi) yang berhak atas
 *   dokumen itu: admin semua dokumen, teknisi hanya dokumen
 *   buatannya sendiri (created_by). Publik tidak bisa memakai API ini.
 * - Isi email disusun server dari database (nomor, total, tautan,
 *   PIN), bukan dari kiriman browser, agar PIN/tautan tidak bisa
 *   dipalsukan dan tidak bocor ke dokumen orang lain.
 * - SMTP dari env server saja: SMTP_HOST, SMTP_PORT, SMTP_USER,
 *   SMTP_PASSWORD, EMAIL_FROM (bawaan it@gtg.my.id). Mendukung
 *   SMTP Gmail (smtp.gmail.com, App Password, alias Send As
 *   it@gtg.my.id) dan SMTP penyedia email domain. Nilai rahasia
 *   diisi pemilik sendiri di Vercel, tidak pernah lewat chat/log.
 * - Rate limit per pengguna + jeda per dokumen agar tidak spam.
 * - Riwayat kirim dicatat di document_email_sends (SQL
 *   supabase/pelanggan-email.sql); sebelum SQL dijalankan email
 *   tetap terkirim dan riwayat ditandai belum aktif.
 *
 * Tahap awal email berisi tautan dokumen, tanpa lampiran PDF.
 */
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TABLES: Record<DocumentEmailKind, string> = {
  invoice: "invoices",
  rab: "rabs",
  receipt: "receipts",
};
const PATHS: Record<DocumentEmailKind, string> = {
  invoice: "invoice",
  rab: "rab",
  receipt: "tanda-terima",
};
const LABELS: Record<DocumentEmailKind, string> = {
  invoice: "Invoice",
  rab: "RAB",
  receipt: "Tanda terima",
};

// Rate limit di memori proses (rem spam, bukan kunci mutlak di
// serverless): maks 20 email / 10 menit per pengguna, jeda 20
// detik untuk dokumen + tujuan yang sama.
const sendLog = new Map<string, number[]>();
const lastSend = new Map<string, number>();
function rateLimited(userId: string, docKey: string): string | null {
  const now = Date.now();
  const recent = (sendLog.get(userId) || []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 20) return "Terlalu banyak email terkirim. Tunggu beberapa menit lalu coba lagi.";
  const last = lastSend.get(docKey) || 0;
  if (now - last < 20_000) return "Email dokumen ini baru saja dikirim. Tunggu sebentar sebelum mengirim ulang.";
  sendLog.set(userId, recent);
  return null;
}
function recordSend(userId: string, docKey: string) {
  const now = Date.now();
  sendLog.set(userId, [...(sendLog.get(userId) || []), now]);
  lastSend.set(docKey, now);
}

type DocRow = {
  id: string;
  no: number;
  client_id: string | null;
  created_by: string | null;
  share_token: string;
  share_enabled: boolean;
  sign_pin?: string | null;
  signed_at?: string | null;
  signed_company_name?: string | null;
  // invoice
  work_record_id?: string | null;
  issue_date?: string | null;
  due_date?: string | null;
  discount?: number;
  // rab
  title?: string;
  valid_until?: string | null;
  tax_percent?: number;
  // receipt
  item_name?: string;
  received_date?: string | null;
  status?: string;
  estimated_done?: string | null;
};

type ClientRow = {
  name: string;
  company_name?: string | null;
  salutation?: string | null;
  email?: string | null;
};

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function parseKind(value: unknown): DocumentEmailKind | null {
  return value === "invoice" || value === "rab" || value === "receipt" ? value : null;
}

/** Muat dokumen + cek hak: admin semua, teknisi hanya buatannya. */
async function loadDocument(
  admin: SupabaseClient,
  user: ActiveUser,
  kind: DocumentEmailKind,
  id: string,
): Promise<{ doc: DocRow } | { error: NextResponse }> {
  const { data, error } = await admin.from(TABLES[kind]).select("*").eq("id", id).maybeSingle();
  if (error) return { error: json({ error: "Dokumen tidak bisa dimuat. Coba lagi." }, 500) };
  if (!data) return { error: json({ error: `${LABELS[kind]} tidak ditemukan.` }, 404) };
  const doc = data as DocRow;
  if (user.role !== "admin" && doc.created_by !== user.id) {
    return { error: json({ error: "Dokumen ini bukan buatanmu, jadi tidak bisa kamu kirim via email." }, 403) };
  }
  return { doc };
}

async function loadClient(admin: SupabaseClient, clientId: string | null): Promise<ClientRow | null> {
  if (!clientId) return null;
  const full = await admin.from("clients")
    .select("name, company_name, salutation, email").eq("id", clientId).maybeSingle();
  if (!full.error) return (full.data as ClientRow | null) ?? null;
  // Kolom email/sapaan/perusahaan belum ada (SQL belum dijalankan).
  const basic = await admin.from("clients").select("name").eq("id", clientId).maybeSingle();
  return basic.error ? null : ((basic.data as ClientRow | null) ?? null);
}

function originOf(req: Request): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "it.gtg.my.id";
  const proto = req.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function composeEmail(
  admin: SupabaseClient,
  kind: DocumentEmailKind,
  doc: DocRow,
  client: ClientRow | null,
  origin: string,
): Promise<DocumentEmail> {
  const recipient = {
    clientName: client?.name,
    clientCompanyName: doc.signed_at
      ? doc.signed_company_name?.trim() || null
      : client?.company_name?.trim() || null,
    clientSalutation: client?.salutation,
  };
  const shareUrl = `${origin}/${PATHS[kind]}/${doc.share_token}`;
  const signPin = doc.sign_pin && !doc.signed_at ? doc.sign_pin : null;
  if (kind === "invoice") {
    const { data: items } = await admin.from("invoice_items")
      .select("subtotal").eq("invoice_id", doc.id);
    const subtotal = (items || []).reduce((sum, i) => sum + Number(i.subtotal || 0), 0);
    const total = Math.max(subtotal - Number(doc.discount || 0), 0);
    let workTitle: string | null = null;
    if (doc.work_record_id) {
      const { data: work } = await admin.from("work_records")
        .select("job_type").eq("id", doc.work_record_id).maybeSingle();
      workTitle = (work?.job_type as string | undefined) || null;
    }
    return invoiceEmail({
      ...recipient, invoiceNo: doc.no, workTitle, total,
      issueDate: doc.issue_date, dueDate: doc.due_date, shareUrl, signPin,
    });
  }
  if (kind === "rab") {
    const { data: items } = await admin.from("rab_items")
      .select("volume, unit_price").eq("rab_id", doc.id);
    const subtotal = (items || []).reduce(
      (sum, i) => sum + Math.round(Number(i.volume || 0) * Number(i.unit_price || 0)), 0);
    const afterDiscount = Math.max(subtotal - Number(doc.discount || 0), 0);
    const total = afterDiscount + Math.round((afterDiscount * Number(doc.tax_percent || 0)) / 100);
    return rabEmail({
      ...recipient, rabNo: doc.no, title: doc.title || "", total,
      issueDate: doc.issue_date, validUntil: doc.valid_until, shareUrl, signPin,
    });
  }
  return receiptEmail({
    ...recipient,
    receiptNo: doc.no,
    itemName: doc.item_name || "",
    status: doc.status,
    receivedDate: doc.received_date,
    statusSentence: receiptStatusSentence({
      status: (doc.status || "diterima") as ReceiptStatus,
      item_name: doc.item_name || "",
      estimated_done: doc.estimated_done ?? null,
    }),
    shareUrl,
    signPin,
  });
}

/**
 * Logo email: logo usaha unggahan admin di Pengaturan
 * (app_settings.logo_image) bila valid, selain itu logo GTG bawaan.
 * Hanya data URL raster PNG/JPEG/WebP maks 1 MB dengan magic bytes
 * yang cocok yang diterima; SVG tidak pernah dilampirkan/disisipkan
 * ke email. Gagal baca pengaturan tidak menggagalkan email.
 */
async function loadEmailLogo(admin: SupabaseClient) {
  const fallback = {
    filename: "logo-gtg.png",
    content: Buffer.from(GTG_LOGO_PNG_BASE64, "base64"),
    cid: GTG_LOGO_CID,
    contentType: "image/png",
  };
  try {
    const { data, error } = await admin.from("app_settings")
      .select("value").eq("key", "logo_image").maybeSingle();
    if (error) return fallback;
    const custom = parseCustomLogo((data?.value as string | undefined) || "");
    if (!custom) return fallback;
    const content = Buffer.from(custom.base64, "base64");
    const magicOk =
      (custom.mime === "image/png" && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
      || (custom.mime === "image/jpeg" && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff)
      || (custom.mime === "image/webp" && content.subarray(0, 4).toString("ascii") === "RIFF" && content.subarray(8, 12).toString("ascii") === "WEBP");
    if (!magicOk || content.length !== custom.byteLength) return fallback;
    return {
      filename: `logo-usaha.${customLogoExtension(custom.mime)}`,
      content,
      cid: GTG_LOGO_CID,
      contentType: custom.mime,
    };
  } catch {
    return fallback;
  }
}

function smtpConfig() {
  const host = (process.env.SMTP_HOST || "").trim();
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASSWORD || "";
  const port = Number(process.env.SMTP_PORT || 465);
  const from = (process.env.EMAIL_FROM || "it@gtg.my.id").trim();
  if (!host || !user || !pass || !Number.isFinite(port)) return null;
  return { host, user, pass, port, from };
}

/**
 * Nama env SMTP yang belum terisi/valid, untuk notice di dekat
 * tombol Kirim via Email. Hanya NAMA env yang dilaporkan, nilai
 * rahasia tidak pernah keluar dari server.
 */
function missingSmtpEnv(): string[] {
  const missing: string[] = [];
  if (!(process.env.SMTP_HOST || "").trim()) missing.push("SMTP_HOST");
  if (!Number.isFinite(Number(process.env.SMTP_PORT || 465))) missing.push("SMTP_PORT");
  if (!(process.env.SMTP_USER || "").trim()) missing.push("SMTP_USER");
  if (!process.env.SMTP_PASSWORD) missing.push("SMTP_PASSWORD");
  return missing;
}

function setupError(): string {
  const missing = missingSmtpEnv();
  const list = missing.length > 0 ? missing.join(", ") : "SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD";
  return `Kirim email belum aktif: env SMTP belum lengkap di Vercel (${list} belum terisi). Isi SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, dan EMAIL_FROM=it@gtg.my.id di Vercel Environment Variables, lalu redeploy. Nilai rahasia diisi pemilik sendiri, jangan lewat chat.`;
}

async function recordHistory(
  admin: SupabaseClient,
  row: {
    kind: DocumentEmailKind; document_id: string; to_email: string;
    subject: string; status: "terkirim" | "gagal"; error: string | null; sent_by: string;
  },
): Promise<boolean> {
  const { error } = await admin.from("document_email_sends").insert(row);
  return !error;
}

export async function POST(req: Request) {
  const auth = await requireActiveUser(req);
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  const body = (await req.json().catch(() => null)) as
    | { kind?: unknown; id?: unknown; to?: unknown }
    | null;
  const kind = parseKind(body?.kind);
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!kind || !UUID_RE.test(id)) {
    return json({ error: "Dokumen tidak valid." }, 400);
  }

  const loaded = await loadDocument(admin, user, kind, id);
  if ("error" in loaded) return loaded.error;
  const { doc } = loaded;
  if (!doc.share_enabled) {
    return json({ error: "Tautan dokumen sedang nonaktif. Aktifkan tautan dulu sebelum mengirim email." }, 400);
  }

  const client = await loadClient(admin, doc.client_id);
  const to = (typeof body?.to === "string" && body.to.trim()
    ? body.to.trim()
    : client?.email?.trim() || "").toLowerCase();
  if (!isValidEmail(to)) {
    return json({ error: "Alamat email tujuan belum benar. Isi email pelanggan yang valid." }, 400);
  }

  const limited = rateLimited(user.id, `${kind}:${id}:${to}`);
  if (limited) return json({ error: limited }, 429);

  const smtp = smtpConfig();
  if (!smtp) return json({ error: setupError(), setup: true, smtpMissing: missingSmtpEnv() }, 503);

  const email = await composeEmail(admin, kind, doc, client, originOf(req));
  const logoAttachment = await loadEmailLogo(admin);
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.pass },
  });
  try {
    await transporter.sendMail({
      from: `"GTG COMPUTER" <${smtp.from}>`,
      replyTo: smtp.from,
      to,
      subject: email.subject,
      text: email.text,
      html: email.html,
      // Logo usaha Pengaturan (atau bawaan) sebagai lampiran inline
      // CID; HTML merujuk cid:gtg-logo di kop.
      attachments: [logoAttachment],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "SMTP menolak pengiriman.";
    await recordHistory(admin, {
      kind, document_id: id, to_email: to, subject: email.subject,
      status: "gagal", error: message.slice(0, 500), sent_by: user.id,
    });
    return json({
      error: `Email gagal terkirim (${message}). Periksa SMTP_HOST/SMTP_USER/SMTP_PASSWORD di Vercel dan alias Send As ${smtp.from} di Gmail.`,
    }, 502);
  }
  recordSend(user.id, `${kind}:${id}:${to}`);
  const historySaved = await recordHistory(admin, {
    kind, document_id: id, to_email: to, subject: email.subject,
    status: "terkirim", error: null, sent_by: user.id,
  });
  return json({
    ok: true,
    to,
    subject: email.subject,
    ...(historySaved
      ? {}
      : { warning: "Email terkirim, tetapi riwayat belum tercatat. Jalankan supabase/pelanggan-email.sql di Supabase SQL Editor agar riwayat kirim aktif." }),
  });
}

/**
 * Riwayat kirim email dokumen ini (maks 10 terbaru) + status env
 * SMTP (hanya lengkap/belum dan nama env yang kurang, tanpa nilai)
 * agar notice kegagalan env tampil di dekat tombol sebelum kirim.
 */
export async function GET(req: Request) {
  const auth = await requireActiveUser(req);
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const url = new URL(req.url);
  const kind = parseKind(url.searchParams.get("kind"));
  const id = (url.searchParams.get("id") || "").trim();
  if (!kind || !UUID_RE.test(id)) return json({ error: "Dokumen tidak valid." }, 400);
  const loaded = await loadDocument(admin, user, kind, id);
  if ("error" in loaded) return loaded.error;
  const { data, error } = await admin.from("document_email_sends")
    .select("id, to_email, subject, status, error, created_at")
    .eq("kind", kind).eq("document_id", id)
    .order("created_at", { ascending: false }).limit(10);
  const smtpMissing = missingSmtpEnv();
  if (error) {
    // Tabel riwayat belum ada (SQL belum dijalankan): bukan error keras.
    return json({ ok: true, setup: true, sends: [], smtpConfigured: smtpMissing.length === 0, smtpMissing });
  }
  return json({ ok: true, setup: false, sends: data || [], smtpConfigured: smtpMissing.length === 0, smtpMissing });
}
