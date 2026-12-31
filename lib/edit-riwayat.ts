import type { WorkFlowStatus, WorkRecord, WorkStageEvent, WorkStageKey } from "./types";

/** Jalur riwayat yang bisa dikoreksi admin untuk kasus lewat. */
export type RiwayatPath = "selesai_lokasi" | "workshop_antar" | "datang_ditunggu" | "datang_ditinggal" | "berjalan";
export const RIWAYAT_PATH_OPTIONS: Array<{ value: RiwayatPath; label: string }> = [
  { value: "selesai_lokasi", label: "Keluar · Selesai di Lokasi" },
  { value: "workshop_antar", label: "Keluar · Dibawa ke Workshop lalu Antar Kembali" },
  { value: "datang_ditunggu", label: "Datang ke Workshop · Ditunggu" },
  { value: "datang_ditinggal", label: "Datang ke Workshop · Ditinggal" },
  { value: "berjalan", label: "Masih Berjalan / Jalur Lain" },
];
/** Tahap dokumen tidak diedit di sini: invoice/pembayaran sumbernya dokumen nyata. */
export const EDITABLE_STAGES: WorkStageKey[] = [
  "booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui",
  "terjadwal", "berangkat", "dikerjakan_lokasi", "selesai_lokasi", "barang_workshop",
  "menunggu_sparepart", "sparepart_datang", "siap_diantar", "antar_kembali",
  "pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan",
  "kunjungan_lagi", "ditunda", "selesai",
];
export const WORKSHOP_STAGES: WorkStageKey[] = ["barang_workshop", "dikerjakan_workshop", "siap_diantar", "antar_kembali"];
const t = (iso?: string | null) => { const n = iso ? new Date(iso).getTime() : NaN; return isNaN(n) ? null : n; };

/**
 * Tahap workshop yang tercatat SESUDAH pekerjaan selesai di lokasi
 * adalah riwayat salah (mis. klik stepper hari ini pada kartu lama
 * INV/00092), bukan jalur nyata. Abaikan di stepper/waktu inti dan
 * beri jalan Edit Riwayat Tahap untuk menghapusnya permanen.
 */
export function invalidWorkshopEvents(work: WorkRecord, events: WorkStageEvent[]): WorkStageEvent[] {
  const mine = events.filter((e) => e.work_record_id === work.id);
  const selesaiLokasi = mine.filter((e) => e.stage === "selesai_lokasi").map((e) => t(e.occurred_at)).filter((x): x is number => x != null);
  const selesai = mine.filter((e) => e.stage === "selesai").map((e) => t(e.occurred_at)).filter((x): x is number => x != null);
  const terminal = selesaiLokasi.length ? Math.min(...selesaiLokasi)
    : work.flow_status === "selesai" || work.status === "selesai"
      ? Math.min(...[...selesai, t(work.completed_at)].filter((x): x is number => x != null), Infinity)
      : null;
  if (terminal == null || !isFinite(terminal)) return [];
  const validPickup = mine.some((e) => e.stage === "barang_workshop" && (t(e.occurred_at) ?? Infinity) <= terminal);
  if (validPickup && selesaiLokasi.length === 0) return [];
  return mine.filter((e) => WORKSHOP_STAGES.includes(e.stage) && ((t(e.occurred_at) ?? 0) > terminal || selesaiLokasi.length > 0));
}
export function validStageEvents(work: WorkRecord, events: WorkStageEvent[]): WorkStageEvent[] {
  const bad = new Set(invalidWorkshopEvents(work, events).map((e) => e.id));
  return events.filter((e) => !bad.has(e.id));
}
export function flowFromEditedStages(path: RiwayatPath, stages: WorkStageKey[]): WorkFlowStatus {
  if (path !== "berjalan") return "selesai";
  const last = stages[stages.length - 1];
  const map: Partial<Record<WorkStageKey, WorkFlowStatus>> = {
    booking: "booking", survey: "survey", rab_dibuat: "rab_dibuat",
    menunggu_persetujuan_rab: "menunggu_persetujuan_rab", rab_disetujui: "rab_disetujui",
    terjadwal: "terjadwal", berangkat: "berangkat", dikerjakan_lokasi: "dikerjakan_lokasi",
    selesai_lokasi: "selesai", barang_workshop: "barang_workshop",
    menunggu_sparepart: "menunggu_sparepart", sparepart_datang: "dikerjakan_lokasi",
    siap_diantar: "siap_diantar", antar_kembali: "berangkat",
    pelanggan_datang: "pelanggan_datang", dikerjakan_workshop: "dikerjakan_workshop",
    siap_diambil: "siap_diambil", diambil_pelanggan: "diambil_pelanggan",
    kunjungan_lagi: "kunjungan_lagi", ditunda: "ditunda", selesai: "selesai",
  };
  return (last && map[last]) || "booking";
}

/** Urutan tahap persis jalur nyata; dropdown dan baris mengikuti ini. */
export const PATH_STAGE_ORDER: Record<RiwayatPath, WorkStageKey[]> = {
  selesai_lokasi: ["booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui", "terjadwal", "berangkat", "dikerjakan_lokasi", "menunggu_sparepart", "sparepart_datang", "selesai_lokasi", "selesai"],
  workshop_antar: ["booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui", "terjadwal", "berangkat", "dikerjakan_lokasi", "barang_workshop", "dikerjakan_workshop", "menunggu_sparepart", "sparepart_datang", "siap_diantar", "antar_kembali", "selesai"],
  datang_ditunggu: ["booking", "pelanggan_datang", "dikerjakan_workshop", "menunggu_sparepart", "sparepart_datang", "selesai"],
  datang_ditinggal: ["booking", "pelanggan_datang", "dikerjakan_workshop", "menunggu_sparepart", "sparepart_datang", "siap_diambil", "diambil_pelanggan", "selesai"],
  berjalan: ["booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui", "terjadwal", "berangkat", "dikerjakan_lokasi", "barang_workshop", "pelanggan_datang", "dikerjakan_workshop", "menunggu_sparepart", "sparepart_datang", "siap_diantar", "antar_kembali", "siap_diambil", "diambil_pelanggan", "kunjungan_lagi", "ditunda", "selesai_lokasi", "selesai"],
};
export const PATH_STAGE_LABEL: Partial<Record<WorkStageKey, string>> = {
  booking: "Booking", terjadwal: "Terjadwal", berangkat: "Berangkat",
  dikerjakan_lokasi: "Dikerjakan di Lokasi",
  barang_workshop: "Pengambilan · Barang Dibawa ke Workshop",
  dikerjakan_workshop: "Dikerjakan di Workshop",
  siap_diantar: "Selesai · Siap Diantar", antar_kembali: "Antar Kembali",
  selesai: "Diterima Pelanggan · Selesai", selesai_lokasi: "Selesai di Lokasi",
  pelanggan_datang: "Pelanggan Datang", siap_diambil: "Siap Diambil",
  diambil_pelanggan: "Diambil Pelanggan",
};
export function sortRowsByPath<T extends { stage: WorkStageKey }>(path: RiwayatPath, rows: T[]): T[] {
  const order = PATH_STAGE_ORDER[path];
  return [...rows].sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage));
}
