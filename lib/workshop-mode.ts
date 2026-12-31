/**
 * Mode pelanggan datang ke workshop: Ditunggu / Ditinggal.
 *
 * Ditunggu: Booking -> Pelanggan Datang -> Dikerjakan di
 * Workshop Ditunggu -> Selesai -> Invoice -> Lunas, tanpa
 * Tanda Terima dan tanpa Siap Diambil/Diambil.
 * Ditinggal: device ditinggal, Tanda Terima terhubung,
 * Siap Diambil -> Diambil Pelanggan -> Selesai.
 *
 * Mode disimpan sebagai baris pertama catatan jadwal
 * ("Mode workshop: Ditunggu") supaya aman sebelum SQL apa
 * pun dan tetap terbaca manusia di data mentah.
 */
export type WorkshopMode = "ditunggu" | "ditinggal";

const MARKER = /^Mode workshop:\s*(Ditunggu|Ditinggal)\s*\n?/i;

export function parseWorkshopMode(
  description: string | null | undefined,
): WorkshopMode | null {
  const m = MARKER.exec(description || "");
  return m ? (m[1].toLowerCase() as WorkshopMode) : null;
}

export function stripWorkshopMode(
  description: string | null | undefined,
): string | null {
  const clean = (description || "").replace(MARKER, "").trim();
  return clean || null;
}

export function withWorkshopMode(
  description: string | null | undefined,
  mode: WorkshopMode,
): string {
  const rest = stripWorkshopMode(description);
  const label = mode === "ditunggu" ? "Ditunggu" : "Ditinggal";
  return rest ? `Mode workshop: ${label}\n${rest}` : `Mode workshop: ${label}`;
}

/** Bawaan: jadwal hari yang sama ditunggu, hari lain ditinggal. */
export function defaultWorkshopMode(
  scheduledDate: string | null | undefined,
  today: string,
): WorkshopMode {
  return scheduledDate === today ? "ditunggu" : "ditinggal";
}
