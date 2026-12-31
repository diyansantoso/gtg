import type { Invoice, Payment, RabDocument, Receipt, Schedule, ScheduleKind, WorkRecord, WorkStageEvent, WorkStageKey } from "./types";
import { cashAmount } from "./utils";

/**
 * Analisa durasi tahap pekerjaan (Tahap I).
 *
 * Waktu tiap tahap dicatat otomatis oleh store ke tabel
 * work_stage_events setiap transisi terjadi; Diyan tidak mengisi
 * apa pun untuk analisa ini. Berkas ini hanya logika murni:
 * garis waktu satu kartu, lama tiap tahap, rata-rata/tercepat/
 * terlama, dan daftar pekerjaan yang masih berjalan.
 *
 * Aturan kejujuran angka:
 * - Data lama tanpa catatan tahap tidak dikarang waktunya.
 * - Kartu "dicatat belakangan" (Lengkapi Riwayat) bawaan TIDAK
 *   ikut rata-rata; hanya ikut bila dipilih.
 * - Pekerjaan belum selesai tidak dihitung nol: tampil terpisah
 *   sebagai "sedang berjalan", tidak masuk rata-rata tahap yang
 *   belum berakhir.
 * - Total Booking sampai Lunas hanya dihitung untuk kartu yang
 *   invoice-nya sekarang benar-benar lunas.
 */

export const STAGE_LABEL: Record<WorkStageKey, string> = {
  booking: "Booking Masuk",
  survey: "Survey",
  rab_dibuat: "RAB Dibuat",
  menunggu_persetujuan_rab: "Menunggu Persetujuan RAB",
  rab_disetujui: "RAB Disetujui",
  terjadwal: "Terjadwal Keluar",
  berangkat: "Berangkat",
  dikerjakan_lokasi: "Dikerjakan di Lokasi",
  selesai_lokasi: "Selesai di Lokasi",
  barang_workshop: "Barang Dibawa ke Workshop",
  menunggu_sparepart: "Menunggu Sparepart",
  sparepart_datang: "Sparepart Datang",
  siap_diantar: "Siap Diantar",
  antar_kembali: "Antar Kembali",
  pelanggan_datang: "Pelanggan Datang",
  dikerjakan_workshop: "Dikerjakan di Workshop",
  siap_diambil: "Siap Diambil",
  diambil_pelanggan: "Diambil Pelanggan",
  kunjungan_lagi: "Kunjungan Lagi",
  ditunda: "Ditunda",
  selesai: "Selesai",
  invoice_dibuat: "Invoice Dibuat",
  pembayaran_pertama: "Pembayaran Pertama",
  belum_lunas: "Kembali Belum Lunas",
  lunas: "Lunas",
};

/** Urutan tampil baris analisa per tahap. */
export const STAGE_ORDER: WorkStageKey[] = [
  "booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab",
  "rab_disetujui", "terjadwal", "berangkat", "dikerjakan_lokasi",
  "barang_workshop", "menunggu_sparepart", "sparepart_datang",
  "siap_diantar", "antar_kembali", "kunjungan_lagi", "ditunda",
  "selesai_lokasi", "selesai", "invoice_dibuat",
  "pembayaran_pertama", "belum_lunas",
];

/** Format durasi bahasa sederhana: menit / jam / hari. */
export function formatDurasi(ms: number | null | undefined): string {
  if (ms == null || !isFinite(ms) || ms < 0) return "-";
  const menit = Math.round(ms / 60000);
  if (menit < 1) return "kurang dari 1 menit";
  if (menit < 60) return `${menit} menit`;
  const jam = Math.floor(menit / 60);
  const sisaMenit = menit % 60;
  if (jam < 24) return sisaMenit ? `${jam} jam ${sisaMenit} menit` : `${jam} jam`;
  const hari = Math.floor(jam / 24);
  const sisaJam = jam % 24;
  return sisaJam ? `${hari} hari ${sisaJam} jam` : `${hari} hari`;
}

const waktu = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return isNaN(t) ? null : t;
};

/** Kartu dicatat belakangan? Kolom resmi, label cadangan, atau
 *  catatan tahapnya sendiri yang menandai. */
export function isBackfilledWork(
  work: Pick<WorkRecord, "backfilled_at" | "notes">,
  events: WorkStageEvent[] = [],
): boolean {
  if (work.backfilled_at) return true;
  if ((work.notes || "").includes("[Dicatat belakangan")) return true;
  return events.some((e) => e.is_backfilled);
}

/** Catatan tahap satu kartu, urut waktu; tahap sama berurutan
 *  (dobel dari dua jalur tombol) digabung jadi yang pertama. */
export function sortStageEvents(events: WorkStageEvent[]): WorkStageEvent[] {
  const sorted = [...events]
    .filter((e) => waktu(e.occurred_at) != null)
    .sort((a, b) =>
      (waktu(a.occurred_at) as number) - (waktu(b.occurred_at) as number)
      || String(a.created_at).localeCompare(String(b.created_at)));
  return sorted.filter((e, i) => i === 0 || e.stage !== sorted[i - 1].stage);
}

export interface TimelinePoint {
  stage: WorkStageKey;
  label: string;
  at: string;
  /** Lama dari titik ini sampai titik berikutnya (null = terakhir). */
  durationMs: number | null;
  /** True = dari data lama yang sudah ada (bukan catatan tahap). */
  derived: boolean;
  backfilled: boolean;
  /** Akun yang menekan tahap ini (catatan tahap sungguhan). */
  createdBy: string | null;
  note?: string | null;
}

export interface CardTimeline {
  points: TimelinePoint[];
  /** Ada catatan tahap sungguhan (bukan hanya data lama). */
  hasStageEvents: boolean;
  backfilled: boolean;
  /** Total Booking sampai Lunas; null bila belum lunas/belum tercatat. */
  totalBookingToLunasMs: number | null;
  /** Total Booking sampai Selesai; null bila belum tercatat. */
  totalBookingToSelesaiMs: number | null;
  /** Sedang berjalan sejak tahap terakhir; null bila sudah lunas/batal. */
  runningMs: number | null;
  runningStageLabel: string | null;
}

/** Tanggal bayar pilihan pengguna; jam persisnya tidak dicatat di
 *  baris pembayaran, jadi tengah hari WITA dipakai sebagai penanda
 *  tanggalnya (bukan karangan jam transaksi). */
function paymentTime(p: Payment): string {
  const paid = String(p.paid_at || "");
  return paid.length <= 10 ? `${paid}T05:00:00.000Z` : paid;
}

/** Waktu pembayaran pertama & lunas dari baris pembayaran nyata. */
export function paymentStageTimes(
  invoice: Pick<Invoice, "id" | "status"> | null | undefined,
  payments: Payment[],
  invoiceTotal: number,
): { firstAt: string | null; lunasAt: string | null; isLunas: boolean } {
  if (!invoice || invoice.status === "batal") {
    return { firstAt: null, lunasAt: null, isLunas: false };
  }
  const rows = payments
    .filter((p) => p.invoice_id === invoice.id && !p.voided_at)
    .sort((a, b) =>
      String(a.paid_at).localeCompare(String(b.paid_at))
      || String(a.created_at).localeCompare(String(b.created_at)));
  let running = 0;
  let firstAt: string | null = null;
  let lunasAt: string | null = null;
  for (const p of rows) {
    const amount = cashAmount(p);
    running += amount;
    if (!firstAt && amount > 0 && running > 0) firstAt = paymentTime(p);
    if (invoiceTotal > 0 && running >= invoiceTotal) {
      if (!lunasAt) lunasAt = paymentTime(p);
    } else if (running < invoiceTotal) {
      lunasAt = null;
    }
  }
  const isLunas = invoiceTotal > 0 ? running >= invoiceTotal && running > 0 : false;
  return { firstAt, lunasAt: isLunas ? lunasAt : null, isLunas };
}

/**
 * Garis waktu satu kartu untuk detail Pekerjaan.
 * Titik utama dari catatan tahap; invoice/pembayaran lama yang
 * belum punya catatan tahap dilengkapi dari data nyata yang sudah
 * ada dan ditandai "dari data lama" — tidak pernah dikarang.
 */
export function buildCardTimeline(input: {
  work: WorkRecord;
  events: WorkStageEvent[];
  invoice?: Invoice | null;
  payments?: Payment[];
  invoiceTotal?: number;
  now?: number;
}): CardTimeline {
  const { work } = input;
  const now = input.now ?? Date.now();
  const events = sortStageEvents(input.events.filter((e) => e.work_record_id === work.id));
  const backfilled = isBackfilledWork(work, events);
  const pay = paymentStageTimes(input.invoice, input.payments || [], input.invoiceTotal || 0);

  type Raw = { stage: WorkStageKey; at: string; derived: boolean; backfilled: boolean; createdBy: string | null; note?: string | null };
  const raw: Raw[] = events.map((e) => ({
    stage: e.stage, at: e.occurred_at, derived: false, backfilled: e.is_backfilled, createdBy: e.created_by ?? null, note: e.note ?? null,
  }));
  const has = (stage: WorkStageKey) => raw.some((r) => r.stage === stage);

  if (events.length === 0) {
    // Data lama: tampilkan hanya waktu nyata yang memang sudah ada.
    if (!backfilled && work.created_at) {
      raw.push({ stage: "booking", at: work.created_at, derived: true, backfilled: false, createdBy: work.created_by ?? null });
    }
    if (work.started_at) {
      raw.push({ stage: "berangkat", at: work.started_at, derived: true, backfilled, createdBy: null });
    }
    if (work.completed_at) {
      raw.push({ stage: "selesai", at: work.completed_at, derived: true, backfilled, createdBy: null });
    }
  }
  if (input.invoice && input.invoice.status !== "batal" && !has("invoice_dibuat")) {
    raw.push({ stage: "invoice_dibuat", at: input.invoice.created_at, derived: true, backfilled, createdBy: input.invoice.created_by ?? null });
  }
  if (pay.firstAt && !has("pembayaran_pertama")) {
    raw.push({ stage: "pembayaran_pertama", at: pay.firstAt, derived: true, backfilled, createdBy: null });
  }
  if (pay.isLunas && pay.lunasAt && !has("lunas")) {
    raw.push({ stage: "lunas", at: pay.lunasAt, derived: true, backfilled, createdBy: null });
  }

  const ordered = raw
    .filter((r) => waktu(r.at) != null)
    .sort((a, b) => (waktu(a.at) as number) - (waktu(b.at) as number))
    .filter((r, i, arr) => i === 0 || r.stage !== arr[i - 1].stage);

  const points: TimelinePoint[] = ordered.map((r, i) => {
    const next = ordered[i + 1];
    const durationMs = next ? (waktu(next.at) as number) - (waktu(r.at) as number) : null;
    return {
      stage: r.stage,
      label: STAGE_LABEL[r.stage] || r.stage,
      at: r.at,
      durationMs: durationMs != null && durationMs >= 0 ? durationMs : null,
      derived: r.derived,
      backfilled: r.backfilled,
      createdBy: r.createdBy,
      note: r.note ?? null,
    };
  });

  const booking = points.find((p) => p.stage === "booking");
  const selesai = points.find((p) => p.stage === "selesai" || p.stage === "selesai_lokasi");
  const lunas = [...points].reverse().find((p) => p.stage === "lunas");
  const diff = (a?: TimelinePoint, b?: TimelinePoint) =>
    a && b && (waktu(b.at) as number) >= (waktu(a.at) as number)
      ? (waktu(b.at) as number) - (waktu(a.at) as number)
      : null;

  const last = points[points.length - 1];
  const isDone = pay.isLunas || last?.stage === "lunas";
  const running = !isDone && work.status !== "batal" && last
    ? { ms: Math.max(now - (waktu(last.at) as number), 0), label: last.label }
    : null;

  return {
    points,
    hasStageEvents: events.length > 0,
    backfilled,
    totalBookingToLunasMs: isDone ? diff(booking, lunas) : null,
    totalBookingToSelesaiMs: diff(booking, selesai),
    runningMs: running?.ms ?? null,
    runningStageLabel: running?.label ?? null,
  };
}

/* ================= Analisa banyak kartu ================= */

export interface DurationStat {
  key: string;
  label: string;
  count: number;
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  /** Kartu penyumbang angka ini (tertelusur), lama terpanjang dulu. */
  contributors: Array<{ workId: string; durationMs: number }>;
}

export interface RunningWork {
  workId: string;
  stageLabel: string;
  /** Lama di tahap sekarang. */
  stageMs: number;
  /** Lama sejak Booking Masuk (atau catatan pertama). */
  totalMs: number;
  backfilled: boolean;
}

export interface DurationAnalysis {
  perStage: DurationStat[];
  totalBookingToLunas: DurationStat;
  totalBookingToSelesai: DurationStat;
  running: RunningWork[];
  /** Kartu tanpa catatan tahap sama sekali (data lama). */
  withoutEvents: number;
  /** Kartu dicatat belakangan yang tidak ikut hitungan. */
  backfilledExcluded: number;
  /** Jenis pekerjaan & bulan yang tersedia untuk pilihan saringan. */
  jobTypes: string[];
  months: string[];
}

const monthKeyWita = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar", year: "numeric", month: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value || "";
  const m = parts.find((p) => p.type === "month")?.value || "";
  return `${y}-${m}`;
};

function makeStat(
  key: string,
  label: string,
  rows: Array<{ workId: string; durationMs: number }>,
): DurationStat {
  const clean = rows.filter((r) => isFinite(r.durationMs) && r.durationMs >= 0);
  if (clean.length === 0) {
    return { key, label, count: 0, avgMs: null, minMs: null, maxMs: null, contributors: [] };
  }
  const values = clean.map((r) => r.durationMs);
  return {
    key,
    label,
    count: clean.length,
    avgMs: values.reduce((s, v) => s + v, 0) / clean.length,
    minMs: Math.min(...values),
    maxMs: Math.max(...values),
    contributors: [...clean].sort((a, b) => b.durationMs - a.durationMs),
  };
}

/**
 * Analisa durasi dari catatan tahap sungguhan saja.
 * Saringan jenis pekerjaan & bulan (bulan Booking Masuk, WITA)
 * dan pilihan mengikutkan kartu dicatat belakangan.
 */
export function analyzeDurations(input: {
  work: WorkRecord[];
  events: WorkStageEvent[];
  invoices: Invoice[];
  payments: Payment[];
  invoiceTotals: Record<string, number>;
  jobType?: string;
  month?: string;
  includeBackfilled?: boolean;
  now?: number;
}): DurationAnalysis {
  const now = input.now ?? Date.now();
  const eventsByWork = new Map<string, WorkStageEvent[]>();
  input.events.forEach((e) => {
    const arr = eventsByWork.get(e.work_record_id) || [];
    arr.push(e);
    eventsByWork.set(e.work_record_id, arr);
  });
  const invoiceByWork = new Map<string, Invoice>();
  input.invoices.forEach((inv) => {
    if (inv.work_record_id && inv.status !== "batal") invoiceByWork.set(inv.work_record_id, inv);
  });

  const jobTypes = [...new Set(input.work.map((w) => w.job_type).filter(Boolean))].sort();
  const months = [...new Set(
    input.work.flatMap((w) => {
      const evs = sortStageEvents(eventsByWork.get(w.id) || []);
      const booking = evs.find((e) => e.stage === "booking") || evs[0];
      return booking ? [monthKeyWita(booking.occurred_at)] : [];
    }).filter(Boolean),
  )].sort().reverse();

  const segmentRows = new Map<WorkStageKey, Array<{ workId: string; durationMs: number }>>();
  const totalLunasRows: Array<{ workId: string; durationMs: number }> = [];
  const totalSelesaiRows: Array<{ workId: string; durationMs: number }> = [];
  const running: RunningWork[] = [];
  let withoutEvents = 0;
  let backfilledExcluded = 0;

  for (const work of input.work) {
    if (work.status === "batal") continue;
    const events = sortStageEvents(eventsByWork.get(work.id) || []);
    if (events.length === 0) { withoutEvents += 1; continue; }
    const backfilled = isBackfilledWork(work, events);
    if (backfilled && !input.includeBackfilled) { backfilledExcluded += 1; continue; }
    if (input.jobType && work.job_type !== input.jobType) continue;
    const booking = events.find((e) => e.stage === "booking");
    const anchor = booking || events[0];
    if (input.month && monthKeyWita(anchor.occurred_at) !== input.month) continue;

    const invoice = invoiceByWork.get(work.id);
    const pay = paymentStageTimes(invoice, input.payments, invoice ? input.invoiceTotals[invoice.id] || 0 : 0);
    const lunasEvents = events.filter((e) => e.stage === "lunas");
    const lastLunas = lunasEvents[lunasEvents.length - 1];
    const isLunas = pay.isLunas || (!invoice && Boolean(lastLunas));

    // Lama tiap tahap = dari tahap itu sampai catatan berikutnya.
    // Tahap terakhir yang belum berakhir tidak dihitung (bukan nol).
    events.forEach((e, i) => {
      const next = events[i + 1];
      if (!next) return;
      if (e.stage === "lunas") return;
      const durationMs = (waktu(next.occurred_at) as number) - (waktu(e.occurred_at) as number);
      // Di bawah 1 detik = dua catatan dari satu aksi yang sama,
      // bukan lama tahap sungguhan.
      if (durationMs < 1000) return;
      const arr = segmentRows.get(e.stage) || [];
      arr.push({ workId: work.id, durationMs });
      segmentRows.set(e.stage, arr);
    });

    if (booking && isLunas && lastLunas) {
      const total = (waktu(lastLunas.occurred_at) as number) - (waktu(booking.occurred_at) as number);
      if (total >= 0) totalLunasRows.push({ workId: work.id, durationMs: total });
    }
    const selesai = events.find((e) => e.stage === "selesai" || e.stage === "selesai_lokasi");
    if (booking && selesai) {
      const total = (waktu(selesai.occurred_at) as number) - (waktu(booking.occurred_at) as number);
      if (total >= 0) totalSelesaiRows.push({ workId: work.id, durationMs: total });
    }

    if (!isLunas) {
      const last = events[events.length - 1];
      running.push({
        workId: work.id,
        stageLabel: STAGE_LABEL[last.stage] || last.stage,
        stageMs: Math.max(now - (waktu(last.occurred_at) as number), 0),
        totalMs: Math.max(now - (waktu(anchor.occurred_at) as number), 0),
        backfilled,
      });
    }
  }

  return {
    perStage: STAGE_ORDER
      .filter((stage) => (segmentRows.get(stage) || []).length > 0)
      .map((stage) => makeStat(stage, STAGE_LABEL[stage], segmentRows.get(stage) || [])),
    totalBookingToLunas: makeStat("total_lunas", "Total Booking sampai Lunas", totalLunasRows),
    totalBookingToSelesai: makeStat("total_selesai", "Total Booking sampai Selesai", totalSelesaiRows),
    running: running.sort((a, b) => b.stageMs - a.stageMs),
    withoutEvents,
    backfilledExcluded,
    jobTypes,
    months,
  };
}

/** Invoice aktif yang terhubung ke satu kartu (terbaru bila data
 *  lama terlanjur punya lebih dari satu). Dipakai tombol
 *  "Lihat Invoice INV/..." dan penjaga invoice dobel. */
export function linkedInvoiceForWork(
  invoices: Invoice[],
  workId: string | null | undefined,
): Invoice | null {
  if (!workId) return null;
  return invoices
    .filter((i) => i.work_record_id === workId && i.status !== "batal")
    .sort((a, b) => b.no - a.no)[0] || null;
}

/**
 * Aturan satu-satu (penegasan Diyan 31 Des 2026): satu kartu
 * Pekerjaan hanya punya satu RAB aktif, satu Invoice aktif, satu
 * Tanda Terima aktif, dan satu Jadwal aktif per jenis. Dokumen
 * batal/arsip (invoice/RAB batal, tanda terima sudah diambil,
 * jadwal selesai/batal) tidak menghalangi pengganti.
 */
export function linkedRabForWork(
  rabs: RabDocument[],
  work: Pick<WorkRecord, "id" | "rab_id"> | null | undefined,
): RabDocument | null {
  if (!work) return null;
  return rabs
    .filter((r) => r.status !== "batal"
      && (r.work_record_id === work.id || (work.rab_id && r.id === work.rab_id)))
    .sort((a, b) => b.no - a.no)[0] || null;
}

export function linkedReceiptForWork(
  receipts: Receipt[],
  workId: string | null | undefined,
): Receipt | null {
  if (!workId) return null;
  return receipts
    .filter((r) => r.work_record_id === workId && r.status !== "sudah_diambil")
    .sort((a, b) => b.no - a.no)[0] || null;
}

export function linkedScheduleForWork(
  schedules: Schedule[],
  workId: string | null | undefined,
  kind: ScheduleKind,
  excludeScheduleId?: string,
): Schedule | null {
  if (!workId) return null;
  return schedules.find((s) =>
    s.work_record_id === workId
    && s.status === "terjadwal"
    && (s.kind || "keluar") === kind
    && s.id !== excludeScheduleId) || null;
}

/** Tanda terima terakhir kartu termasuk yang sudah kembali, untuk tampilan sync. */
export function latestReceiptForWork(receipts: Receipt[], workId: string | null | undefined): Receipt | null {
  if (!workId) return null;
  return receipts.filter((r) => r.work_record_id === workId).sort((a, b) => b.no - a.no)[0] || null;
}
