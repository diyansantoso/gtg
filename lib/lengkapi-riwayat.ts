/**
 * Lengkapi Riwayat dari Invoice (Tahap G, 31 Desember 2026).
 *
 * Invoice tanpa kartu pekerjaan/jadwal adalah SAH (disetujui Diyan):
 * labelnya netral "Belum Terhubung", tidak merah, dan tidak masuk
 * panel Perlu Perhatian. Tombol opsional "Lengkapi Riwayat" di detail
 * Invoice membuat riwayatnya belakangan: satu kartu Pekerjaan
 * Selesai/Invoice Dibuat yang terhubung ke invoice + satu Jadwal
 * selesai yang terhubung ke kartu itu.
 *
 * Hasilnya ditandai "dicatat belakangan" (kolom backfilled_at bila
 * SQL supabase/lengkapi-riwayat-invoice.sql sudah dijalankan, plus
 * label jelas di catatan kartu/jadwal sebagai cadangan yang selalu
 * ada) supaya analisa durasi tahap (Tahap I) tidak menganggap
 * riwayat ini berjalan realtime.
 *
 * File ini murni logika penentuan keadaan + teks penanda, tanpa
 * akses database, agar bisa diuji terpisah.
 */
import type { Invoice, InvoiceItem, Schedule, WorkRecord } from "./types";
import { invoiceNoLabel } from "./utils";

/** Label netral invoice yang belum punya kartu pekerjaan. */
export const BELUM_TERHUBUNG_LABEL = "Belum Terhubung";
/** Label penanda riwayat yang dibuat belakangan dari invoice. */
export const DICATAT_BELAKANGAN_LABEL = "Dicatat belakangan";

/**
 * Penanda di catatan kartu/jadwal. Memuat nomor invoice agar kartu
 * atau jadwal yatim (mis. proses sebelumnya berhenti di tengah, atau
 * kartu terhapus) bisa dikenali lagi dan tidak dibuat dobel.
 */
export function backfillNote(invoiceNo: number): string {
  return `[${DICATAT_BELAKANGAN_LABEL} dari Invoice ${invoiceNoLabel(invoiceNo)}] Riwayat dilengkapi dari invoice yang sudah terbit, bukan dicatat saat pekerjaan berjalan.`;
}

/** Kartu hasil Lengkapi Riwayat? Kolom resmi atau label cadangan. */
export function isBackfilledWork(w: Pick<WorkRecord, "backfilled_at" | "notes"> | null | undefined): boolean {
  if (!w) return false;
  return Boolean(w.backfilled_at) || (w.notes || "").includes(`[${DICATAT_BELAKANGAN_LABEL} dari Invoice `);
}

/** Jadwal hasil Lengkapi Riwayat? Kolom resmi atau label cadangan. */
export function isBackfilledSchedule(s: Pick<Schedule, "backfilled_at" | "description"> | null | undefined): boolean {
  if (!s) return false;
  return Boolean(s.backfilled_at) || (s.description || "").includes(`[${DICATAT_BELAKANGAN_LABEL} dari Invoice `);
}

export interface InvoiceHistoryState {
  /** Kartu yang terhubung ke invoice (langsung atau yatim berpenanda). */
  work: WorkRecord | null;
  /** Kartu ada tetapi invoice belum menunjuknya (perlu ditautkan saja). */
  workNeedsLink: boolean;
  /** Jadwal tidak batal yang terhubung ke kartu, atau yatim berpenanda. */
  schedule: Schedule | null;
  /** Jadwal yatim ada tetapi belum menunjuk kartu (perlu ditautkan saja). */
  scheduleNeedsLink: boolean;
  /** Sudah lengkap: kartu + jadwal ada, tombol menjadi tautan. */
  complete: boolean;
}

/**
 * Tentukan keadaan riwayat satu invoice dari data yang sudah dimuat.
 * Pencegahan dobel bertumpu di sini:
 * - kartu terhubung invoice -> pakai kartu itu;
 * - belum, tetapi ada kartu yatim berpenanda invoice ini (proses
 *   sebelumnya berhenti sebelum invoice tertaut) -> pakai kartu itu;
 * - jadwal tidak batal milik kartu -> pakai jadwal itu;
 * - belum, tetapi ada jadwal yatim berpenanda invoice ini (kartunya
 *   pernah terhapus) -> pakai jadwal itu, cukup dibuatkan kartu.
 */
export function invoiceHistoryState(
  invoice: Pick<Invoice, "id" | "no" | "work_record_id">,
  work: WorkRecord[],
  schedules: Schedule[],
): InvoiceHistoryState {
  const marker = `[${DICATAT_BELAKANGAN_LABEL} dari Invoice ${invoiceNoLabel(invoice.no)}]`;
  const linkedWork = invoice.work_record_id
    ? work.find((w) => w.id === invoice.work_record_id) || null
    : null;
  const orphanWork = linkedWork
    ? null
    : work.find((w) => w.status !== "batal" && (w.notes || "").includes(marker)) || null;
  const card = linkedWork || orphanWork;

  const cardSchedule = card
    ? schedules.find((s) => s.work_record_id === card.id && s.status !== "batal") || null
    : null;
  const orphanSchedule = cardSchedule
    ? null
    : schedules.find((s) => !s.work_record_id && s.status !== "batal"
        && (s.description || "").includes(marker)) || null;
  const schedule = cardSchedule || orphanSchedule;

  return {
    work: card,
    workNeedsLink: Boolean(orphanWork),
    schedule,
    scheduleNeedsLink: Boolean(orphanSchedule),
    complete: Boolean(linkedWork && cardSchedule),
  };
}

/** Uraian awal form dari item invoice (satu item satu baris). */
export function descriptionFromInvoiceItems(items: Array<Pick<InvoiceItem, "description" | "qty" | "unit">>): string {
  return items
    .map((i) => {
      const name = (i.description || "").trim();
      if (!name) return "";
      return i.qty && i.qty !== 1 ? `${name} (${i.qty} ${i.unit || "unit"})` : name;
    })
    .filter(Boolean)
    .join("\n");
}

/** Judul awal kartu/jadwal: uraian item pertama, dibatasi wajar. */
export function titleFromInvoiceItems(items: Array<Pick<InvoiceItem, "description">>): string {
  const first = items.map((i) => (i.description || "").trim()).find(Boolean) || "";
  return first.length > 80 ? `${first.slice(0, 77).trimEnd()}...` : first;
}
