import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { REGISTRATION_SETTING_KEY, isRegistrationOpen } from "./registration";

/**
 * Pembacaan saklar pendaftaran di server (khusus route handler).
 *
 * app_settings hanya bisa dibaca akun aktif (RLS), jadi halaman
 * /daftar yang belum login tidak bisa memeriksanya sendiri.
 * Server membacanya dengan SUPABASE_SERVICE_ROLE_KEY (sudah ada
 * di Vercel untuk menu Pengguna & bot Telegram) dan hanya
 * mengembalikan keadaan terbuka/tertutup, tanpa data lain.
 *
 * Aman sebelum SQL saklar dijalankan: kunci yang belum ada =
 * terbuka (keadaan semula). Bila service key belum diatur,
 * dicoba baca dengan anon key; bila itu pun gagal, dianggap
 * terbuka agar pendaftaran tidak terkunci karena konfigurasi.
 */

export function supabaseServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey.includes("your-")) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function supabaseAnonClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Keadaan saklar pendaftaran saat ini. Bawaan terbuka. */
export async function readRegistrationOpen(): Promise<boolean> {
  const client = supabaseServiceClient() || supabaseAnonClient();
  if (!client) return true;
  const { data, error } = await client
    .from("app_settings")
    .select("value")
    .eq("key", REGISTRATION_SETTING_KEY)
    .maybeSingle();
  if (error) return true; // tabel/kunci belum ada: keadaan semula
  return isRegistrationOpen(data?.value);
}

/**
 * Izin sekali pakai agar admin tetap bisa membuat pengguna dari
 * menu Pengguna saat pendaftaran publik ditutup.
 *
 * Trigger database (supabase/pendaftaran-saklar.sql) menolak
 * baris auth.users baru saat saklar tertutup, KECUALI ada izin
 * ini untuk email tersebut (berlaku 10 menit, langsung hangus
 * setelah dipakai). Sebelum SQL itu dijalankan tabelnya belum
 * ada dan fungsi ini diam-diam tidak melakukan apa-apa.
 */
export async function grantRegistrationAllowance(
  admin: SupabaseClient,
  email: string,
): Promise<void> {
  try {
    await admin.from("registration_allowances").upsert(
      {
        email: email.trim().toLowerCase(),
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      },
      { onConflict: "email" },
    );
  } catch {
    /* tabel belum ada (SQL belum dijalankan): abaikan */
  }
}

/** Cabut izin sekali pakai (mis. pembuatan pengguna gagal). */
export async function revokeRegistrationAllowance(
  admin: SupabaseClient,
  email: string,
): Promise<void> {
  try {
    await admin
      .from("registration_allowances")
      .delete()
      .eq("email", email.trim().toLowerCase());
  } catch {
    /* abaikan */
  }
}
