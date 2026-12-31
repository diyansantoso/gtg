import type { ScheduleKind } from "./types";

/**
 * Pelanggan umum pada Jadwal: pelanggan yang belum dikenal / sekali
 * lewat, tanpa dipaksa dibuatkan data pelanggan.
 *
 * Data disimpan eksplisit berlabel di awal kolom catatan jadwal
 * (schedules.description) yang sudah ada, jadi tidak perlu SQL dan
 * tetap terbaca manusia di database:
 *
 *   Pelanggan umum: Pak Made
 *   WA pelanggan umum: 081234567890
 *
 *   <catatan bebas sesudah baris kosong>
 *
 * Helper ini satu-satunya jalur baca/tulis format tersebut: form
 * Jadwal mengisi nama/WA dari sini, kartu Jadwal menampilkan nama
 * pelanggan umum (bukan "Tanpa pelanggan") dan catatan bersih
 * tanpa baris label.
 */
export interface ScheduleGuest {
  name: string;
  whatsapp: string;
}

const GUEST_NAME_PREFIX = "Pelanggan umum:";
const GUEST_WA_PREFIX = "WA pelanggan umum:";

/** Pisahkan label pelanggan umum dari catatan bebas jadwal. */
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

/** Gabungkan label pelanggan umum + catatan bebas untuk disimpan. */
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

/** Nama tampil pelanggan jadwal: pelanggan terdaftar, else pelanggan umum. */
export function scheduleGuestName(description: string | null | undefined): string | null {
  return parseScheduleGuest(description).guest?.name || null;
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
