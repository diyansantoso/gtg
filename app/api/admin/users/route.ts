import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  grantRegistrationAllowance,
  revokeRegistrationAllowance,
} from "../../../../lib/registration-server";

/**
 * Kelola pengguna aplikasi (khusus Admin).
 * - SUPABASE_SERVICE_ROLE_KEY hanya dibaca di server.
 * - Pemanggil wajib mengirim token sesi; server memverifikasi
 *   profiles.role = 'admin', is_active, dan approval_status = 'aktif'
 *   sebelum bertindak (kolom approval_status ada setelah SQL
 *   supabase/pendaftaran-approval.sql; sebelum itu is_active saja,
 *   agar admin tidak terkunci dari menu Pengguna).
 * POST  { name, email, password, role }        → buat pengguna (langsung aktif,
 *                                                karena dibuat admin sendiri)
 * PATCH { userId, password?, approval_status?, is_active?, name?, role? }
 *        → ubah pengguna / aktifkan akun menunggu / nonaktifkan
 * DELETE { userId, confirm: "DELETE" }
 *        → hapus akun auth + profil permanen. Konfirmasi ketik DELETE
 *          diperiksa ulang di server; admin tidak bisa menghapus
 *          akun sendiri. Data usaha lama (invoice/RAB/pekerjaan)
 *          tidak disentuh: kolom created_by hanya uuid penanda,
 *          tanpa foreign key ke profil.
 */
async function requireAdmin(req: Request): Promise<{ admin: SupabaseClient; callerId: string } | { error: NextResponse }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey) return { error: NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 500 }) };
  if (!serviceKey) {
    return { error: NextResponse.json({
      error: "SUPABASE_SERVICE_ROLE_KEY belum diatur. Tambahkan di Vercel (Settings → Environment Variables) dengan nilai service_role key dari Supabase (Settings → API), lalu redeploy.",
    }, { status: 500 }) };
  }
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: NextResponse.json({ error: "Tidak ada sesi login. Masuk ulang sebagai admin." }, { status: 401 }) };

  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) {
    return { error: NextResponse.json({ error: "Sesi tidak valid. Masuk ulang sebagai admin." }, { status: 401 }) };
  }
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // approval_status mungkin belum ada (SQL belum dijalankan): coba
  // dengan kolom itu dulu, jatuh ke is_active saja bila kolom kosong.
  let profile: { role: string; is_active: boolean; approval_status?: string | null } | null = null;
  const withApproval = await admin.from("profiles")
    .select("role, is_active, approval_status").eq("id", callerData.user.id).single();
  if (!withApproval.error && withApproval.data) {
    profile = withApproval.data;
  } else {
    const basic = await admin.from("profiles")
      .select("role, is_active").eq("id", callerData.user.id).single();
    profile = basic.data;
  }
  const approved = profile?.approval_status ? profile.approval_status === "aktif" : true;
  if (!profile || profile.role !== "admin" || !profile.is_active || !approved) {
    return { error: NextResponse.json({ error: "Hanya admin aktif yang bisa mengelola pengguna." }, { status: 403 }) };
  }
  return { admin, callerId: callerData.user.id };
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => null)) as { name?: string; email?: string; password?: string; role?: string } | null;
  const name = (body?.name || "").trim();
  const email = (body?.email || "").trim().toLowerCase();
  const password = body?.password || "";
  const role = body?.role === "admin" ? "admin" : "teknisi";
  if (!name || !email || password.length < 6) {
    return NextResponse.json({ error: "Nama, email, dan kata sandi (minimal 6 karakter) wajib diisi." }, { status: 400 });
  }
  // Admin tetap bisa membuat pengguna walaupun saklar pendaftaran
  // publik ditutup: beri izin sekali pakai untuk trigger database
  // (supabase/pendaftaran-saklar.sql). Sebelum SQL itu dijalankan
  // langkah ini tidak berpengaruh apa-apa.
  await grantRegistrationAllowance(auth.admin, email);
  const { data, error } = await auth.admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { name },
  });
  if (error || !data.user) {
    await revokeRegistrationAllowance(auth.admin, email);
    return NextResponse.json({ error: `Gagal membuat pengguna: ${error?.message || "tidak dikenal"}` }, { status: 500 });
  }
  // Trigger handle_new_user membuat profil MENUNGGU persetujuan;
  // pengguna yang dibuat admin sendiri langsung diaktifkan.
  let { error: profileError } = await auth.admin.from("profiles")
    .upsert({ id: data.user.id, name, email, role, is_active: true, approval_status: "aktif" }, { onConflict: "id" });
  if (profileError && /approval_status|column|schema cache/i.test(profileError.message)) {
    // SQL approval belum dijalankan: simpan tanpa kolom itu.
    ({ error: profileError } = await auth.admin.from("profiles")
      .upsert({ id: data.user.id, name, email, role, is_active: true }, { onConflict: "id" }));
  }
  if (profileError) {
    return NextResponse.json({ error: `Pengguna terbuat, tetapi profil gagal disimpan: ${profileError.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true, userId: data.user.id });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => null)) as {
    userId?: string; password?: string; is_active?: boolean;
    approval_status?: string; name?: string; role?: string;
  } | null;
  const userId = body?.userId;
  if (!userId) return NextResponse.json({ error: "userId wajib diisi." }, { status: 400 });

  if (body?.password) {
    if (body.password.length < 6) return NextResponse.json({ error: "Kata sandi minimal 6 karakter." }, { status: 400 });
    const { error } = await auth.admin.auth.admin.updateUserById(userId, { password: body.password });
    if (error) return NextResponse.json({ error: `Gagal mereset kata sandi: ${error.message}` }, { status: 500 });
  }

  const patch: Record<string, unknown> = {};
  // approval_status dan is_active selalu sinkron: hanya 'aktif' yang
  // boleh mengakses data (RLS memeriksa keduanya).
  const approval = body?.approval_status;
  if (approval === "menunggu" || approval === "aktif" || approval === "nonaktif") {
    patch.approval_status = approval;
    patch.is_active = approval === "aktif";
  } else if (typeof body?.is_active === "boolean") {
    patch.is_active = body.is_active;
    patch.approval_status = body.is_active ? "aktif" : "nonaktif";
  }
  if (userId === auth.callerId && patch.is_active === false) {
    return NextResponse.json({ error: "Tidak bisa menonaktifkan akun sendiri." }, { status: 400 });
  }
  if (body?.name?.trim()) patch.name = body.name.trim();
  if (body?.role === "admin" || body?.role === "teknisi") patch.role = body.role;
  if (Object.keys(patch).length > 0) {
    let { error } = await auth.admin.from("profiles").update(patch).eq("id", userId);
    if (error && /approval_status|column|schema cache/i.test(error.message)) {
      // SQL approval belum dijalankan: simpan tanpa kolom itu.
      const { approval_status: _a, ...rest } = patch;
      if (Object.keys(rest).length > 0) {
        ({ error } = await auth.admin.from("profiles").update(rest).eq("id", userId));
      } else {
        error = null;
      }
    }
    if (error) return NextResponse.json({ error: `Gagal memperbarui profil: ${error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => null)) as { userId?: string; confirm?: string } | null;
  const userId = body?.userId;
  if (!userId) return NextResponse.json({ error: "userId wajib diisi." }, { status: 400 });
  // Pengaman anti salah pencet diperiksa ulang di server, bukan
  // hanya tombol di tampilan.
  if (body?.confirm !== "DELETE") {
    return NextResponse.json({ error: "Konfirmasi tidak cocok. Ketik DELETE persis untuk menghapus." }, { status: 400 });
  }
  if (userId === auth.callerId) {
    return NextResponse.json({ error: "Tidak bisa menghapus akun sendiri." }, { status: 400 });
  }
  // Hapus akun login dulu; bila gagal, profil tidak disentuh.
  const { error: authError } = await auth.admin.auth.admin.deleteUser(userId);
  if (authError) {
    return NextResponse.json({ error: `Gagal menghapus akun: ${authError.message}` }, { status: 500 });
  }
  const { error: profileError } = await auth.admin.from("profiles").delete().eq("id", userId);
  if (profileError) {
    return NextResponse.json({
      error: `Akun login sudah terhapus, tetapi profil gagal dibersihkan: ${profileError.message}`,
    }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
