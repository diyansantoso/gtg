import { NextResponse } from "next/server";
import { REGISTRATION_CLOSED_MESSAGE } from "../../../lib/registration";
import {
  readRegistrationOpen,
  supabaseAnonClient,
} from "../../../lib/registration-server";

/**
 * Pendaftaran akun publik GTG COMPUTER (server).
 *
 * GET  → { open: boolean } keadaan saklar pendaftaran, untuk
 *        halaman /daftar & /login sebelum login.
 * POST { name, email, password } → buat akun baru HANYA bila
 *        saklar pendaftaran terbuka.
 *
 * Ini penegakan di server, bukan sekadar menyembunyikan formulir:
 * saat admin menutup saklar di Pengaturan, POST ke sini ditolak
 * 403 walaupun formulir /daftar dilewati. SQL
 * supabase/pendaftaran-saklar.sql menambah trigger database agar
 * signUp langsung ke API Supabase pun ditolak saat tertutup.
 *
 * Login dan akun lama tidak disentuh sama sekali. Admin tetap
 * bisa membuat pengguna dari menu Pengguna (route admin terpisah
 * + izin sekali pakai, lihat lib/registration-server.ts).
 *
 * Akun yang berhasil daftar tetap berstatus MENUNGGU persetujuan
 * admin (trigger handle_new_user + RLS), sama seperti sebelumnya.
 */

export const dynamic = "force-dynamic";

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  return json({ open: await readRegistrationOpen() });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    name?: string; email?: string; password?: string;
  } | null;
  const name = (body?.name || "").trim();
  const email = (body?.email || "").trim().toLowerCase();
  const password = body?.password || "";

  if (name.length < 2) return json({ error: "Nama minimal 2 karakter." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "Alamat email tidak valid." }, 400);
  }
  if (password.length < 6) {
    return json({ error: "Kata sandi minimal 6 karakter." }, 400);
  }

  // Gerbang saklar: diperiksa di server sebelum akun dibuat.
  if (!(await readRegistrationOpen())) {
    return json({ error: REGISTRATION_CLOSED_MESSAGE, closed: true }, 403);
  }

  const sb = supabaseAnonClient();
  if (!sb) return json({ error: "Supabase belum dikonfigurasi." }, 500);

  // signUp biasa (bukan admin.createUser) agar alur konfirmasi
  // email Supabase tetap sama seperti pendaftaran sebelumnya.
  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });
  if (error) {
    if (/rate limit/i.test(error.message)) {
      return json({
        error: "Batas kirim email tercapai. Tunggu sekitar 1 jam, atau minta admin membuatkan akun.",
      }, 429);
    }
    if (/already registered/i.test(error.message)) {
      return json({ error: "Email sudah terdaftar. Silakan masuk." }, 409);
    }
    // Trigger saklar di database (bila SQL sudah dijalankan) bisa
    // menolak bila saklar baru saja ditutup di tengah proses.
    if (/pendaftaran.*ditutup|registration.*closed/i.test(error.message)) {
      return json({ error: REGISTRATION_CLOSED_MESSAGE, closed: true }, 403);
    }
    return json({ error: error.message }, 500);
  }

  // session ada = konfirmasi email mati, klien langsung login.
  // session kosong = menunggu klik tautan konfirmasi di email.
  return json({ ok: true, needsEmailConfirmation: !data.session });
}
