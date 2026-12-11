import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Kelola pengguna aplikasi (khusus Admin).
 * - SUPABASE_SERVICE_ROLE_KEY hanya dibaca di server.
 * - Pemanggil wajib mengirim token sesi; server memverifikasi
 *   profiles.role = 'admin' dan is_active sebelum bertindak.
 * POST  { name, email, password, role }        → buat pengguna
 * PATCH { userId, password?, is_active?, name?, role? } → ubah pengguna
 */
async function requireAdmin(req: Request): Promise<{ admin: SupabaseClient } | { error: NextResponse }> {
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
  const { data: profile } = await admin.from("profiles").select("role, is_active").eq("id", callerData.user.id).single();
  if (!profile || profile.role !== "admin" || !profile.is_active) {
    return { error: NextResponse.json({ error: "Hanya admin aktif yang bisa mengelola pengguna." }, { status: 403 }) };
  }
  return { admin };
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
  const { data, error } = await auth.admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { name },
  });
  if (error || !data.user) {
    return NextResponse.json({ error: `Gagal membuat pengguna: ${error?.message || "tidak dikenal"}` }, { status: 500 });
  }
  // Trigger handle_new_user sudah membuat profil teknisi; sesuaikan nama/peran.
  const { error: profileError } = await auth.admin.from("profiles")
    .upsert({ id: data.user.id, name, email, role, is_active: true }, { onConflict: "id" });
  if (profileError) {
    return NextResponse.json({ error: `Pengguna terbuat, tetapi profil gagal disimpan: ${profileError.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true, userId: data.user.id });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => null)) as {
    userId?: string; password?: string; is_active?: boolean; name?: string; role?: string;
  } | null;
  const userId = body?.userId;
  if (!userId) return NextResponse.json({ error: "userId wajib diisi." }, { status: 400 });

  if (body?.password) {
    if (body.password.length < 6) return NextResponse.json({ error: "Kata sandi minimal 6 karakter." }, { status: 400 });
    const { error } = await auth.admin.auth.admin.updateUserById(userId, { password: body.password });
    if (error) return NextResponse.json({ error: `Gagal mereset kata sandi: ${error.message}` }, { status: 500 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body?.is_active === "boolean") patch.is_active = body.is_active;
  if (body?.name?.trim()) patch.name = body.name.trim();
  if (body?.role === "admin" || body?.role === "teknisi") patch.role = body.role;
  if (Object.keys(patch).length > 0) {
    const { error } = await auth.admin.from("profiles").update(patch).eq("id", userId);
    if (error) return NextResponse.json({ error: `Gagal memperbarui profil: ${error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
