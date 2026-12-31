import type { ScheduleKind } from "./types";

/**
 * Pelanggan umum pada Jadwal: pelanggan yang belum dikenal / sekali
 * lewat, tanpa dipaksa dibuatkan data pelanggan.
 *
 * Rumah resminya kolom schedules.guest_name + guest_whatsapp
 * (SQL supabase/pelanggan-umum-jadwal.sql). Sebelum SQL itu
 * dijalankan, data disimpan berlabel di awal kolom catatan jadwal
 * (schedules.description) supaya tidak hilang:
 *
 *   Pelanggan umum: Pak Made
 *   WA pelanggan umum: 081234567890
 *
 *   <catatan bebas sesudah baris kosong>
 *
 * Helper ini satu-satunya jalur baca/tulis kedua bentuk itu:
 * baca kolom resmi dulu, label lama hanya fallback; form Jadwal,
 * kartu Jadwal, pencarian, laporan, dan tombol WA semuanya lewat
 * sini supaya nama tampil "Nama (Pelanggan Umum)" dan catatan
 * tampil bersih tanpa baris label.
 */
export interface ScheduleGuest {
  name: string;
  whatsapp: string;
}

/** Sumber baca pelanggan umum: jadwal utuh atau potongan form. */
export interface ScheduleGuestSource {
  description?: string | null;
  guest_name?: string | null;
  guest_whatsapp?: string | null;
}

const GUEST_NAME_PREFIX = "Pelanggan umum:";
const GUEST_WA_PREFIX = "WA pelanggan umum:";

/** Pisahkan label pelanggan umum lama dari catatan bebas jadwal. */
export function parseScheduleGuest(description: string | null | undefined): {
  guest: ScheduleGuest | null;
  notes: string;
} {
  const text = description || "";
  const lines = text.split("\n");
  let name = "";
  let whatsapp = "";
  let consumed = 0;
  for (const line of lines.slice(0, 2)) {
    const trimmed = line.trim();
    if (!name && trimmed.toLowerCase().startsWith(GUEST_NAME_PREFIX.toLowerCase())) {
      name = trimmed.slice(GUEST_NAME_PREFIX.length).trim();
      consumed += 1;
    } else if (name && !whatsapp && trimmed.toLowerCase().startsWith(GUEST_WA_PREFIX.toLowerCase())) {
      whatsapp = trimmed.slice(GUEST_WA_PREFIX.length).trim();
      consumed += 1;
    } else {
      break;
    }
  }
  if (!name) return { guest: null, notes: text };
  const notes = lines.slice(consumed).join("\n").replace(/^\n+/, "").trim();
  return { guest: { name, whatsapp }, notes };
}

/**
 * Gabungkan label pelanggan umum + catatan bebas. Hanya dipakai
 * sebagai fallback simpan sebelum SQL kolom resmi dijalankan, dan
 * SQL itu memindahkan label ini ke kolom resmi lalu membersihkan
 * catatan.
 */
export function buildScheduleDescription(
  guest: ScheduleGuest | null,
  notes: string | null | undefined,
): string | null {
  const cleanNotes = (notes || "").trim();
  const name = guest?.name.trim() || "";
  if (!name) return cleanNotes || null;
  const header = [`${GUEST_NAME_PREFIX} ${name}`];
  const whatsapp = guest?.whatsapp.trim() || "";
  if (whatsapp) header.push(`${GUEST_WA_PREFIX} ${whatsapp}`);
  return cleanNotes ? `${header.join("\n")}\n\n${cleanNotes}` : header.join("\n");
}

/**
 * Pelanggan umum satu jadwal: kolom resmi guest_name/guest_whatsapp
 * menang; label lama di catatan hanya dibaca bila kolom kosong
 * (data sebelum SQL migrasi). Catatan yang dikembalikan selalu
 * bersih tanpa baris label.
 */
export function resolveScheduleGuest(
  schedule: ScheduleGuestSource | null | undefined,
): { guest: ScheduleGuest | null; notes: string } {
  const legacy = parseScheduleGuest(schedule?.description);
  const name = (schedule?.guest_name || "").trim();
  if (name) {
    return {
      guest: {
        name,
        whatsapp: (schedule?.guest_whatsapp || "").trim() || legacy.guest?.whatsapp || "",
      },
      notes: legacy.notes,
    };
  }
  return legacy;
}

/** Nama tampil pelanggan umum: "Nama (Pelanggan Umum)", else null. */
export function scheduleGuestDisplayName(
  schedule: ScheduleGuestSource | null | undefined,
): string | null {
  const guest = resolveScheduleGuest(schedule).guest;
  return guest ? `${guest.name} (Pelanggan Umum)` : null;
}

/**
 * Pelanggan umum kartu pekerjaan, dibaca dari jadwal terhubungnya.
 * Kartu tidak punya kolom pelanggan umum sendiri: satu jadwal =
 * satu kebenaran nama/WA pelanggan umum, jadi tidak ada salinan
 * yang bisa berbeda.
 */
export function guestForWork(
  schedules: Array<ScheduleGuestSource & { work_record_id?: string | null }>,
  workRecordId: string | null | undefined,
): ScheduleGuest | null {
  if (!workRecordId) return null;
  for (const schedule of schedules) {
    if (schedule.work_record_id !== workRecordId) continue;
    const guest = resolveScheduleGuest(schedule).guest;
    if (guest) return guest;
  }
  return null;
}

/**
 * Jenis jadwal yang berangkat ke lokasi pelanggan sehingga lokasi
 * wajib diisi. Semua jenis yang ada saat ini adalah kunjungan
 * keluar; pekerjaan workshop memakai lokasi "Workshop GTG".
 */
export function scheduleLocationRequired(kind: ScheduleKind | null | undefined): boolean {
  return kind !== null && kind !== undefined
    ? ["keluar", "antar_kembali", "survey", "kunjungan_lagi"].includes(kind)
    : true;
}

export const WORKSHOP_LOCATION = "Workshop GTG";
