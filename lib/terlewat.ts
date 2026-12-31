/**
 * Logika jadwal/pekerjaan terlewat (Tahap H, 31 Desember 2026).
 *
 * Prinsipnya: yang terlewat tetap bisa diproses nyata dari kartunya.
 * Tanggal rencana lama tidak diubah diam-diam; yang dicatat adalah
 * waktu nyata berangkat/selesai. Keterangan keterlambatan netral,
 * tidak menyalahkan, dan pengingat tidak mengunci apa pun.
 */
import type { ScheduleStatus, WorkFlowStatus } from "./types";

/** Selisih hari kalender dari `from` ke `to` (tanggal ISO yyyy-mm-dd). */
export function daysBetweenISO(from: string, to: string): number {
  const a = new Date(from.slice(0, 10) + "T00:00:00");
  const b = new Date(to.slice(0, 10) + "T00:00:00");
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Berapa hari jadwal sudah lewat dari tanggal rencananya (0 = belum). */
export function lateDays(scheduledDate: string, today: string): number {
  return Math.max(daysBetweenISO(scheduledDate, today), 0);
}

/** Keterangan netral, contoh: "Terlambat 2 hari dari rencana". */
export function lateLabel(days: number): string {
  if (days <= 0) return "";
  return `Terlambat ${days} hari dari rencana`;
}

/** Jadwal terlewat = masih terjadwal dan tanggal rencananya sudah lewat. */
export function isOverdueSchedule(
  status: ScheduleStatus,
  scheduledDate: string,
  today: string,
): boolean {
  return status === "terjadwal" && scheduledDate < today;
}

/**
 * Alur kartu yang berarti belum berangkat, jadi empat pilihan proses
 * terlewat (Berangkat Sekarang / Sudah Dikerjakan / Jadwalkan Ulang /
 * Batal) semuanya masih masuk akal. Kartu yang sudah bergerak
 * (berangkat, dikerjakan, menunggu sparepart, dst.) mengikuti langkah
 * berikutnya yang biasa agar statusnya tidak mundur.
 */
const BELUM_BERANGKAT = new Set<WorkFlowStatus>([
  "booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab",
  "rab_disetujui", "terjadwal", "ditunda", "kunjungan_lagi",
]);

export function belumBerangkat(flow: WorkFlowStatus | null): boolean {
  return flow === null || BELUM_BERANGKAT.has(flow);
}

/** Nilai awal input datetime-local dari waktu nyata sekarang. */
export function localDateTimeInputValue(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Baca nilai datetime-local; null bila kosong/tidak valid. */
export function parseLocalDateTimeInput(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Tanggal/jam selesai nyata boleh mundur (dicatat belakangan), tetapi
 * tidak boleh masa depan. Mengembalikan pesan kesalahan atau null.
 */
export function doneDateTimeError(value: string, now: Date): string | null {
  const d = parseLocalDateTimeInput(value);
  if (!d) return "Tanggal dan jam selesai wajib diisi.";
  if (d.getTime() > now.getTime()) {
    return "Tanggal dan jam selesai tidak boleh masa depan. Mundurkan ke waktu pekerjaan benar-benar selesai, lalu simpan lagi.";
  }
  return null;
}
