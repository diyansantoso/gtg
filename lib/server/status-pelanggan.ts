/**
 * Status pelanggan kode + PIN (Tahap E, khusus server).
 *
 * Fondasi yang dipakai ulang (audit Tahap E): dokumen Invoice/RAB/
 * Tanda Terima sudah punya share_token acak + sign_pin dan penghitung
 * PIN salah bersama tanda tangan/bot (5x salah = terkunci 15 menit).
 * Kartu pekerjaan belum punya kode/PIN sendiri, jadi pelanggan masuk
 * dengan kode + PIN dokumen terhubung, lalu server menampilkan tahap
 * kartu pekerjaannya dan dokumen terkait yang tautannya aktif.
 * Tidak ada SQL baru; UI aman sebelum SQL workflow/sparepart karena
 * kolom opsional yang belum ada hanya membuat bagian itu kosong.
 *
 * Keamanan:
 * - Semua kegagalan (kode tidak ada, tautan nonaktif, PIN belum ada,
 *   PIN salah, terkunci) mengembalikan null yang sama; route menjawab
 *   satu pesan generik, tidak membocorkan ada/tidaknya kode.
 * - PIN hanya dibandingkan di server, tidak pernah masuk URL, log,
 *   atau muatan jawaban.
 * - Muatan jawaban daftar putih: tahap pekerjaan, estimasi, jadwal
 *   berikutnya (tanggal/jam saja), dan ringkasan dokumen terkait.
 *   Tanpa modal, catatan rahasia/umum, audit, IP, nama/alamat/nomor
 *   HP pelanggan, dan harga internal.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient, parseBotCode, type BotDocKind } from "../telegram/documents";
import { APP_BASE_URL } from "../telegram/config";
import { normalizeEstimateHistory } from "../receipt-flow";
import { SCHEDULE_KIND_LABEL, SPAREPART_STATUS_LABEL, WORK_FLOW_LABEL, effectiveFlow } from "../types";
import { STATUS_LABEL, formatDateId, formatRp, invoiceNoLabel, rabNoLabel, receiptNoLabel, waNumber } from "../utils";

const TABLE: Record<BotDocKind, string> = {
  invoice: "invoices",
  rab: "rabs",
  receipt: "receipts",
};
const PUBLIC_PATH: Record<BotDocKind, string> = {
  invoice: "invoice",
  rab: "rab",
  receipt: "tanda-terima",
};
const DOC_LABEL: Record<BotDocKind, string> = {
  invoice: "Invoice",
  rab: "RAB",
  receipt: "Tanda Terima",
};

/** Wording tahap untuk pelanggan, lebih ramah dari label internal. */
const TAHAP_PELANGGAN: Record<string, string> = {
  booking: "Booking diterima",
  survey: "Survey",
  rab_dibuat: "Penawaran (RAB) dibuat",
  menunggu_persetujuan_rab: "Menunggu persetujuan RAB Anda",
  rab_disetujui: "RAB disetujui",
  terjadwal: "Terjadwal kunjungan",
  berangkat: "Teknisi berangkat",
  dikerjakan_lokasi: "Dikerjakan di lokasi",
  barang_workshop: "Barang dikerjakan di workshop",
  menunggu_sparepart: "Menunggu sparepart",
  siap_diantar: "Siap diantar kembali",
  kunjungan_lagi: "Perlu kunjungan lagi",
  ditunda: "Ditunda",
  selesai: "Selesai",
  invoice_dibuat: "Selesai — invoice diterbitkan",
};

/** 4 tahap besar yang sama dengan kartu Pekerjaan. */
export const TAHAP_BESAR = ["Booking / RAB", "Terjadwal", "Dikerjakan", "Selesai"];
function tahapBesarIndex(flow: string): number {
  if (flow === "selesai" || flow === "invoice_dibuat") return 3;
  if (["dikerjakan_lokasi", "barang_workshop", "menunggu_sparepart", "siap_diantar"].includes(flow)) return 2;
  if (["terjadwal", "berangkat", "kunjungan_lagi"].includes(flow)) return 1;
  return 0;
}

export interface StatusDokumenTerkait {
  kind: BotDocKind;
  label: string;
  statusLabel: string;
  ringkasan: string;
  url: string;
}

export interface StatusPelanggan {
  dokumen: { kind: BotDocKind; label: string; statusLabel: string; url: string };
  pekerjaan: {
    jenis: string;
    perangkat: string | null;
    tahapLabel: string;
    tahapBesar: string[];
    tahapBesarIndex: number;
    estimasiSelesai: string | null;
    sparepart: { nama: string; statusLabel: string; estimasiDatang: string | null } | null;
    jadwalBerikutnya: { tanggal: string; jam: string | null; jenisLabel: string } | null;
  } | null;
  /** Estimasi selesai terbaik yang diketahui (kartu/tanda terima). */
  estimasiSelesai: string | null;
  beritaTerakhir: string | null;
  dokumenTerkait: StatusDokumenTerkait[];
  whatsappUrl: string | null;
}

type Row = Record<string, unknown> & {
  id: string;
  no: number;
  status: string;
  share_enabled: boolean;
  share_token: string;
  sign_pin: string | null;
  sign_attempts: number | null;
  sign_locked_until: string | null;
};

async function findDocument(
  sb: SupabaseClient,
  kind: BotDocKind | null,
  token: string,
): Promise<{ kind: BotDocKind; row: Row } | null> {
  const kinds: BotDocKind[] = kind ? [kind] : ["receipt", "invoice", "rab"];
  for (const k of kinds) {
    const { data } = await sb.from(TABLE[k]).select("*").eq("share_token", token).maybeSingle();
    if (data && (data as Row).share_enabled) return { kind: k, row: data as Row };
  }
  return null;
}

function docLabel(kind: BotDocKind, no: number): string {
  const label = kind === "invoice" ? invoiceNoLabel(no) : kind === "rab" ? rabNoLabel(no) : receiptNoLabel(no);
  return `${DOC_LABEL[kind]} ${label}`;
}

async function invoiceTotals(sb: SupabaseClient, row: Row) {
  const [{ data: items }, paymentsRes] = await Promise.all([
    sb.from("invoice_items").select("qty, unit_price").eq("invoice_id", row.id),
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
  const status = row.status === "batal" ? "batal"
    : paid > 0 && paid >= total ? "lunas"
    : paid > 0 ? "dp" : "belum_lunas";
  return { total, paid, remaining: Math.max(total - paid, 0), status };
}

async function summarizeDoc(sb: SupabaseClient, kind: BotDocKind, row: Row): Promise<StatusDokumenTerkait> {
  const url = `${APP_BASE_URL}/${PUBLIC_PATH[kind]}/${row.share_token}`;
  if (kind === "invoice") {
    const t = await invoiceTotals(sb, row);
    const parts = [`Total ${formatRp(t.total)}`];
    if (t.paid > 0 && t.remaining > 0) parts.push(`sisa ${formatRp(t.remaining)}`);
    if (row.due_date) parts.push(`jatuh tempo ${formatDateId(String(row.due_date))}`);
    return {
      kind, label: docLabel(kind, row.no), url,
      statusLabel: t.status === "belum_lunas" ? "Menunggu pembayaran" : STATUS_LABEL[t.status] || t.status,
      ringkasan: parts.join(" · "),
    };
  }
  if (kind === "rab") {
    const { data: items } = await sb.from("rab_items").select("volume, unit_price").eq("rab_id", row.id);
    const subtotal = ((items || []) as Array<{ volume: number; unit_price: number }>)
      .reduce((s, i) => s + Math.round(Number(i.volume) * Number(i.unit_price)), 0);
    const afterDiscount = Math.max(subtotal - Number(row.discount || 0), 0);
    const total = afterDiscount + Math.round((afterDiscount * Number(row.tax_percent || 0)) / 100);
    const parts = [`Total penawaran ${formatRp(total)}`];
    if (row.valid_until) parts.push(`berlaku sampai ${formatDateId(String(row.valid_until))}`);
    return {
      kind, label: docLabel(kind, row.no), url,
      statusLabel: row.status === "terkirim" ? "Terkirim, menunggu persetujuan" : STATUS_LABEL[row.status] || row.status,
      ringkasan: parts.join(" · "),
    };
  }
  const parts = [String(row.item_name || "Barang")];
  if (row.estimated_done) parts.push(`estimasi selesai ${formatDateId(String(row.estimated_done))}`);
  return {
    kind, label: docLabel(kind, row.no), url,
    statusLabel: STATUS_LABEL[row.status] || row.status,
    ringkasan: parts.join(" · "),
  };
}

/** Dokumen terkait lewat kartu pekerjaan, hanya yang tautannya aktif. */
async function relatedDocuments(
  sb: SupabaseClient,
  opened: { kind: BotDocKind; row: Row },
  workId: string | null,
): Promise<StatusDokumenTerkait[]> {
  const found = new Map<string, { kind: BotDocKind; row: Row }>();
  const add = (kind: BotDocKind, row: Row | null | undefined) => {
    if (row && row.share_enabled) found.set(`${kind}:${row.id}`, { kind, row });
  };
  add(opened.kind, opened.row);
  if (workId) {
    for (const kind of ["invoice", "rab", "receipt"] as BotDocKind[]) {
      const { data, error } = await sb.from(TABLE[kind]).select("*").eq("work_record_id", workId);
      if (!error) for (const row of (data || []) as Row[]) add(kind, row);
    }
  }
  // Tanpa kartu: RAB <-> invoice yang terhubung langsung.
  if (opened.kind === "rab" && opened.row.invoice_id) {
    const { data } = await sb.from("invoices").select("*").eq("id", String(opened.row.invoice_id)).maybeSingle();
    add("invoice", data as Row | null);
  }
  if (opened.kind === "invoice") {
    const { data } = await sb.from("rabs").select("*").eq("invoice_id", opened.row.id);
    for (const row of (data || []) as Row[]) add("rab", row);
  }
  const order: Record<BotDocKind, number> = { receipt: 0, rab: 1, invoice: 2 };
  const list = [...found.values()].sort((a, b) => order[a.kind] - order[b.kind] || a.row.no - b.row.no);
  return Promise.all(list.map(({ kind, row }) => summarizeDoc(sb, kind, row)));
}

async function businessWhatsappUrl(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.from("app_settings").select("key, value").eq("key", "whatsapp").maybeSingle();
  const number = waNumber((data as { value?: string } | null)?.value);
  return number ? `https://wa.me/${number}` : null;
}

/**
 * Buka status dengan kode + PIN dokumen terhubung.
 * Null untuk SEMUA kegagalan autentikasi (pesan generik di route).
 * "belum_aktif" bila kunci server belum dikonfigurasi.
 */
export async function openCustomerStatus(
  code: string,
  pin: string,
): Promise<StatusPelanggan | null | "belum_aktif"> {
  const sb = getServiceClient();
  if (!sb) return "belum_aktif";
  const parsed = parseBotCode(code);
  if (!parsed || !/^\d{4,8}$/.test(pin.trim())) return null;
  const found = await findDocument(sb, parsed.kind, parsed.token);
  if (!found) return null;
  const { kind, row } = found;
  if (!row.sign_pin) return null;
  const lockedUntil = row.sign_locked_until ? new Date(row.sign_locked_until) : null;
  if (lockedUntil && lockedUntil.getTime() > Date.now()) return null;
  if (pin.trim() !== row.sign_pin) {
    const attempts = (row.sign_attempts || 0) + 1;
    await sb.from(TABLE[kind]).update({
      sign_attempts: attempts,
      sign_locked_until: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
    }).eq("id", row.id);
    return null;
  }
  if (row.sign_attempts || row.sign_locked_until) {
    await sb.from(TABLE[kind]).update({ sign_attempts: 0, sign_locked_until: null }).eq("id", row.id);
  }

  const workId = row.work_record_id ? String(row.work_record_id) : null;
  let pekerjaan: StatusPelanggan["pekerjaan"] = null;
  let estimasiSelesai: string | null =
    kind === "receipt" && row.estimated_done ? String(row.estimated_done) : null;
  if (workId) {
    const { data: work } = await sb.from("work_records").select("*").eq("id", workId).maybeSingle();
    if (work) {
      const w = work as Record<string, unknown>;
      const flow = effectiveFlow({
        status: String(w.status || "menunggu") as never,
        flow_status: (w.flow_status as never) || null,
      });
      const { data: schedules } = await sb
        .from("schedules")
        .select("scheduled_date, start_time, kind, status")
        .eq("work_record_id", workId)
        .eq("status", "terjadwal")
        .order("scheduled_date", { ascending: true });
      const next = ((schedules || []) as Array<Record<string, unknown>>)[0];
      pekerjaan = {
        jenis: String(w.job_type || "Pekerjaan"),
        perangkat: w.device ? String(w.device) : null,
        tahapLabel: TAHAP_PELANGGAN[flow] || WORK_FLOW_LABEL[flow] || flow,
        tahapBesar: TAHAP_BESAR,
        tahapBesarIndex: tahapBesarIndex(flow),
        estimasiSelesai: w.estimated_done ? String(w.estimated_done) : null,
        sparepart: flow === "menunggu_sparepart"
          ? {
              nama: String(w.sparepart_name || "Sparepart"),
              statusLabel: SPAREPART_STATUS_LABEL[String(w.sparepart_status || "")] || "Menunggu sparepart",
              estimasiDatang: w.sparepart_eta ? String(w.sparepart_eta) : null,
            }
          : null,
        jadwalBerikutnya: next
          ? {
              tanggal: String(next.scheduled_date),
              jam: next.start_time ? String(next.start_time).slice(0, 5).replace(":", ".") : null,
              jenisLabel: SCHEDULE_KIND_LABEL[String(next.kind || "")] || "Jadwal kunjungan",
            }
          : null,
      };
      if (pekerjaan.estimasiSelesai) estimasiSelesai = pekerjaan.estimasiSelesai;
    }
  }

  let beritaTerakhir: string | null = null;
  if (kind === "receipt") {
    const history = normalizeEstimateHistory(row.estimate_history);
    const latest = history[history.length - 1];
    if (latest) beritaTerakhir = `${latest.reason}${latest.note ? ` — ${latest.note}` : ""}`;
  }

  const [dokumenTerkait, whatsappUrl, openedSummary] = await Promise.all([
    relatedDocuments(sb, found, workId),
    businessWhatsappUrl(sb),
    summarizeDoc(sb, kind, row),
  ]);
  return {
    dokumen: { kind, label: openedSummary.label, statusLabel: openedSummary.statusLabel, url: openedSummary.url },
    pekerjaan,
    estimasiSelesai,
    beritaTerakhir,
    dokumenTerkait,
    whatsappUrl,
  };
}
