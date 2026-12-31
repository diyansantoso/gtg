/**
 * Dokumen pelanggan untuk bot Telegram (khusus server).
 *
 * Prinsip keamanan:
 * - Kode dokumen = awalan jenis + share_token acak dokumen yang sama
 *   dengan tautan publik (bukan nomor urut, tidak bisa ditebak).
 * - Rincian hanya dibuka setelah PIN tanda tangan dokumen yang sama
 *   dimasukkan benar. Salah PIN memakai penghitung yang sama dengan
 *   tanda tangan: 5 kali salah = terkunci 15 menit.
 * - Ringkasan saja: tanpa nama/alamat/nomor HP pelanggan dan tanpa
 *   data sensitif lain.
 * - Bot hanya MEMBACA tabel dokumen; satu-satunya tulisan adalah
 *   penghitung percobaan PIN (sama seperti cek PIN tanda tangan)
 *   dan tabel sesi bot sendiri.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { APP_BASE_URL } from "./config";
import { normalizeEstimateHistory, normalizeStatusHistory } from "../receipt-flow";
import {
  STATUS_LABEL,
  formatDateId,
  formatRp,
  invoiceNoLabel,
  paymentTransferTerm,
  rabNoLabel,
  receiptNoLabel,
  waNumber,
} from "../utils";

export type BotDocKind = "invoice" | "rab" | "receipt";

const TABLE: Record<BotDocKind, string> = {
  invoice: "invoices",
  rab: "rabs",
  receipt: "receipts",
};

const CODE_PREFIX: Record<BotDocKind, string> = {
  invoice: "inv_",
  rab: "rab_",
  receipt: "tt_",
};

const PUBLIC_PATH: Record<BotDocKind, string> = {
  invoice: "invoice",
  rab: "rab",
  receipt: "tanda-terima",
};

/** Klien Supabase server (service role). Null bila belum dikonfigurasi. */
export function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey.includes("your-")) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Kode yang ditempel di tautan t.me/<bot>?start=KODE. */
export function botCode(kind: BotDocKind, shareToken: string): string {
  return `${CODE_PREFIX[kind]}${shareToken}`;
}

/**
 * Baca kode dari pelanggan: menerima kode berawalan (inv_/rab_/tt_),
 * token polos, atau tautan publik yang ditempel apa adanya.
 * Mengembalikan null bila bentuknya tidak masuk akal.
 */
export function parseBotCode(
  raw: string
): { kind: BotDocKind | null; token: string } | null {
  const text = raw.trim();
  if (!text) return null;
  // Tautan publik ditempel: .../invoice/<token>, /rab/<token>,
  // /tanda-terima/<token>
  const link = text.match(/\/(invoice|rab|tanda-terima)\/([A-Za-z0-9_-]{16,})/);
  if (link) {
    const kind: BotDocKind =
      link[1] === "invoice" ? "invoice" : link[1] === "rab" ? "rab" : "receipt";
    return { kind, token: link[2] };
  }
  const code = text.split(/\s+/)[0];
  for (const kind of Object.keys(CODE_PREFIX) as BotDocKind[]) {
    if (code.startsWith(CODE_PREFIX[kind])) {
      const token = code.slice(CODE_PREFIX[kind].length);
      return token.length >= 16 ? { kind, token } : null;
    }
  }
  // Token polos tanpa awalan: jenisnya dicari ke tiga tabel.
  if (/^[A-Za-z0-9_-]{16,}$/.test(code)) return { kind: null, token: code };
  return null;
}

export interface BotSummary {
  kind: BotDocKind;
  docId: string;
  token: string;
  /** Nomor dokumen, contoh INV/00095. */
  label: string;
  /** Status mentah untuk deteksi perubahan notifikasi. */
  status: string;
  /** Estimasi selesai (tanda terima) untuk deteksi perubahan. */
  estimatedDone: string | null;
  /** Teks ringkasan siap kirim ke pelanggan. */
  text: string;
  /** Teks riwayat (tanda terima) atau rincian tambahan. */
  historyText: string;
  /** Tautan dokumen publik yang sama dengan kiriman WhatsApp. */
  publicUrl: string;
  /** Nomor WhatsApp usaha untuk tombol Hubungi. */
  businessWhatsapp: string | null;
  /** Info pembayaran usaha (invoice), null bila belum diatur. */
  paymentInfo: string | null;
}

interface DocRow {
  id: string;
  no: number;
  status: string;
  share_enabled: boolean;
  sign_pin: string | null;
  sign_attempts: number | null;
  sign_locked_until: string | null;
  [key: string]: unknown;
}

async function findDocument(
  sb: SupabaseClient,
  kind: BotDocKind | null,
  token: string
): Promise<{ kind: BotDocKind; row: DocRow } | null> {
  const kinds: BotDocKind[] = kind ? [kind] : ["receipt", "invoice", "rab"];
  for (const k of kinds) {
    const { data } = await sb
      .from(TABLE[k])
      .select("*")
      .eq("share_token", token)
      .maybeSingle();
    if (data && (data as DocRow).share_enabled) {
      return { kind: k, row: data as DocRow };
    }
  }
  return null;
}

async function businessSettings(
  sb: SupabaseClient
): Promise<{ whatsapp: string | null; paymentInfo: string | null }> {
  const { data } = await sb
    .from("app_settings")
    .select("key, value")
    .in("key", ["whatsapp", "bank_name", "bank_account", "bank_holder", "bank_info"]);
  const map = new Map<string, string>();
  for (const row of (data || []) as Array<{ key: string; value: string }>) {
    if (row.value) map.set(row.key, row.value);
  }
  const paymentInfo = paymentTransferTerm({
    bankName: map.get("bank_name"), bankAccount: map.get("bank_account"),
    bankHolder: map.get("bank_holder"), legacy: map.get("bank_info"),
  });
  return { whatsapp: map.get("whatsapp") || null, paymentInfo };
}

function statusLabel(status: string): string {
  return STATUS_LABEL[status] || status;
}

/** Waktu riwayat dalam WITA (server Vercel berjalan di UTC). */
function formatWita(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d) + " WITA";
}

/** Susun ringkasan aman dari baris dokumen yang sudah ditemukan. */
async function buildSummary(
  sb: SupabaseClient,
  kind: BotDocKind,
  token: string,
  row: DocRow
): Promise<BotSummary> {
  const settings = await businessSettings(sb);
  const base = {
    kind,
    docId: row.id,
    token,
    publicUrl: `${APP_BASE_URL}/${PUBLIC_PATH[kind]}/${token}`,
    businessWhatsapp: settings.whatsapp,
    paymentInfo: settings.paymentInfo,
    estimatedDone: null as string | null,
  };

  if (kind === "receipt") {
    const estimated = (row.estimated_done as string | null) || null;
    const estimateHistory = normalizeEstimateHistory(row.estimate_history);
    const latest = estimateHistory[estimateHistory.length - 1];
    const lines = [
      `Tanda Terima ${receiptNoLabel(row.no)}`,
      `Barang: ${String(row.item_name || "-")}`,
      `Status: ${statusLabel(row.status)}`,
      `Estimasi selesai: ${estimated ? formatDateId(estimated) : "belum ditentukan"}`,
    ];
    if (latest) {
      lines.push(`Berita terakhir: ${latest.reason}${latest.note ? ` — ${latest.note}` : ""}`);
    }
    const statusHistory = normalizeStatusHistory(row.status_history);
    const historyLines = [
      ...statusHistory.map(
        (e) => `${formatWita(e.at)} — ${statusLabel(e.status)}`
      ),
      ...estimateHistory.map(
        (e) =>
          `${formatWita(e.at)} — Estimasi ${e.from ? formatDateId(e.from) : "-"} menjadi ${e.to ? formatDateId(e.to) : "-"} (${e.reason})`
      ),
    ];
    return {
      ...base,
      label: receiptNoLabel(row.no),
      status: row.status,
      estimatedDone: estimated,
      text: lines.join("\n"),
      historyText: historyLines.length
        ? `Riwayat ${receiptNoLabel(row.no)}:\n${historyLines.join("\n")}`
        : "Belum ada riwayat tercatat untuk tanda terima ini.",
    };
  }

  if (kind === "invoice") {
    const [{ data: items }, paymentsRes] = await Promise.all([
      sb.from("invoice_items").select("qty, unit_price").eq("invoice_id", row.id),
      // Bersih refund & tanpa yang dibatalkan; sebelum SQL kas
      // kolom kind belum ada, jadi mundur ke select amount saja.
      sb.from("payments").select("amount,kind,voided_at").eq("invoice_id", row.id),
    ]);
    let paymentRows = (paymentsRes.data || []) as Array<{ amount: number; kind?: string | null; voided_at?: string | null }>;
    if (paymentsRes.error) {
      const fallback = await sb.from("payments").select("amount").eq("invoice_id", row.id);
      paymentRows = (fallback.data || []) as typeof paymentRows;
    }
    const subtotal = ((items || []) as Array<{ qty: number; unit_price: number }>)
      .reduce((s, i) => s + Math.round(Number(i.qty) * Number(i.unit_price)), 0);
    const total = Math.max(subtotal - Number(row.discount || 0), 0);
    const paid = paymentRows
      .filter((p) => !p.voided_at)
      .reduce((s, p) => s + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)), 0);
    const remaining = Math.max(total - paid, 0);
    const status =
      row.status === "batal"
        ? "batal"
        : paid > 0 && paid >= total
          ? "lunas"
          : paid > 0
            ? "dp"
            : "belum_lunas";
    const lines = [
      `Invoice ${invoiceNoLabel(row.no)}`,
      `Total: ${formatRp(total)}`,
      ...(paid > 0 ? [`Sudah dibayar: ${formatRp(paid)}`, `Sisa: ${formatRp(remaining)}`] : []),
      ...(row.due_date ? [`Jatuh tempo: ${formatDateId(String(row.due_date))}`] : []),
      `Status: ${status === "belum_lunas" ? "Menunggu pembayaran" : statusLabel(status)}`,
    ];
    return {
      ...base,
      label: invoiceNoLabel(row.no),
      status,
      text: lines.join("\n"),
      historyText: settings.paymentInfo || "Info pembayaran belum diatur. Hubungi GTG Computer melalui WhatsApp.",
    };
  }

  // RAB
  const { data: items } = await sb
    .from("rab_items")
    .select("volume, unit_price")
    .eq("rab_id", row.id);
  const subtotal = ((items || []) as Array<{ volume: number; unit_price: number }>)
    .reduce((s, i) => s + Math.round(Number(i.volume) * Number(i.unit_price)), 0);
  const afterDiscount = Math.max(subtotal - Number(row.discount || 0), 0);
  const totals = {
    total: afterDiscount + Math.round((afterDiscount * Number(row.tax_percent || 0)) / 100),
  };
  const lines = [
    `RAB ${rabNoLabel(row.no)}`,
    ...(row.title ? [`Perihal: ${String(row.title)}`] : []),
    `Total penawaran: ${formatRp(totals.total)}`,
    ...(Number(row.dp_amount || 0) > 0
      ? [`DP: ${formatRp(Number(row.dp_amount))}`]
      : []),
    ...(row.valid_until
      ? [`Masa berlaku: ${formatDateId(String(row.valid_until))}`]
      : []),
    `Status: ${row.status === "terkirim" ? "Terkirim, menunggu persetujuan" : statusLabel(row.status)}`,
  ];
  return {
    ...base,
    label: rabNoLabel(row.no),
    status: row.status,
    text: lines.join("\n"),
    historyText: "Untuk menyetujui penawaran ini, ketuk tombol Setujui & Tanda Tangan lalu masukkan PIN yang sama.",
  };
}

export type OpenResult =
  | { ok: true; summary: BotSummary }
  | { ok: false; message: string };

/**
 * Buka dokumen dengan kode + PIN tanda tangan yang sama.
 * Salah PIN berkali-kali dikunci sementara (penghitung bersama
 * tanda tangan). Dokumen yang sudah ditandatangani tetap bisa
 * dicek statusnya di bot.
 */
export async function openDocumentWithPin(
  sb: SupabaseClient,
  kind: BotDocKind | null,
  token: string,
  pin: string
): Promise<OpenResult> {
  const found = await findDocument(sb, kind, token);
  if (!found) {
    return {
      ok: false,
      message:
        "Dokumen tidak ditemukan. Periksa lagi kodenya, atau buka tautan dari pesan WhatsApp kami.",
    };
  }
  const { row } = found;
  if (!row.sign_pin) {
    return { ok: false, message: "PIN dokumen ini belum tersedia. Hubungi GTG Computer." };
  }
  const lockedUntil = row.sign_locked_until ? new Date(row.sign_locked_until) : null;
  if (lockedUntil && lockedUntil.getTime() > Date.now()) {
    return {
      ok: false,
      message: "Terlalu banyak PIN salah. Coba lagi setelah 15 menit, atau hubungi GTG Computer untuk PIN baru.",
    };
  }
  if (pin.trim() !== row.sign_pin) {
    const attempts = (row.sign_attempts || 0) + 1;
    const lock = attempts >= 5;
    await sb
      .from(TABLE[found.kind])
      .update({
        sign_attempts: attempts,
        sign_locked_until: lock
          ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
          : null,
      })
      .eq("id", row.id);
    return {
      ok: false,
      message: lock
        ? "PIN salah 5 kali. Akses terkunci 15 menit. Hubungi GTG Computer bila lupa PIN."
        : `PIN salah. Sisa percobaan: ${5 - attempts} kali.`,
    };
  }
  // PIN benar: reset penghitung percobaan.
  if (row.sign_attempts || row.sign_locked_until) {
    await sb
      .from(TABLE[found.kind])
      .update({ sign_attempts: 0, sign_locked_until: null })
      .eq("id", row.id);
  }
  return { ok: true, summary: await buildSummary(sb, found.kind, token, row) };
}

/** Ringkasan terbaru tanpa PIN, hanya untuk sesi yang sudah terverifikasi. */
export async function summaryForSession(
  sb: SupabaseClient,
  kind: BotDocKind,
  token: string
): Promise<BotSummary | null> {
  const found = await findDocument(sb, kind, token);
  if (!found) return null;
  return buildSummary(sb, found.kind, token, found.row);
}

/** Tautan WhatsApp usaha untuk tombol Hubungi. */
export function businessWaUrl(whatsapp: string | null): string | null {
  const number = waNumber(whatsapp);
  return number ? `https://wa.me/${number}` : null;
}
