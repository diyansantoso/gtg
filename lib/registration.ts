/**
 * Saklar pendaftaran publik GTG COMPUTER.
 *
 * Keadaannya disimpan admin di Pengaturan sebagai app_settings
 * kunci "registration_open" bernilai "true" (terbuka) atau
 * "false" (tertutup).
 *
 * Bawaan TERBUKA: bila kunci belum ada / nilainya tidak dikenal
 * (misalnya SQL saklar belum dijalankan), pendaftaran mengikuti
 * keadaan semula agar tidak ada yang terkunci. Admin yang
 * mematikan saklar dari Pengaturan bila ingin menutup.
 *
 * Penegakan ada di server (app/api/register/route.ts menolak akun
 * baru saat tertutup), bukan hanya tampilan halaman /daftar.
 * SQL supabase/pendaftaran-saklar.sql menambah pengaman di
 * database agar pendaftaran langsung lewat API Supabase pun
 * ditolak saat tertutup, kecuali pengguna yang dibuat admin.
 */

export const REGISTRATION_SETTING_KEY = "registration_open";

export const REGISTRATION_CLOSED_MESSAGE =
  "Pendaftaran akun baru sedang ditutup oleh admin GTG COMPUTER. " +
  "Bila kamu teknisi/pengguna yang sah, hubungi admin untuk dibuatkan akun.";

/** true = pendaftaran terbuka. Hanya nilai persis "false" yang menutup. */
export function isRegistrationOpen(value: string | null | undefined): boolean {
  return value !== "false";
}

/**
 * Tanya server apakah pendaftaran sedang terbuka (untuk halaman
 * /daftar dan /login yang belum login, jadi tidak bisa membaca
 * app_settings langsung). Gagal jaringan/server = anggap terbuka
 * (bawaan semula); penolakan sesungguhnya tetap di server saat
 * formulir dikirim.
 */
export async function fetchRegistrationOpen(): Promise<boolean> {
  try {
    const res = await fetch("/api/register", { cache: "no-store" });
    if (!res.ok) return true;
    const data = (await res.json().catch(() => null)) as { open?: unknown } | null;
    return data?.open !== false;
  } catch {
    return true;
  }
}
