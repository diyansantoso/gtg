import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { trafficServiceClient } from "../traffic/server";

/**
 * Verifikasi pemanggil API adalah pengguna aktif yang sudah
 * disetujui (admin/teknisi). Token sesi browser diverifikasi ke
 * Supabase Auth, lalu profil dicek role + is_active +
 * approval_status. Klien service_role yang dikembalikan HANYA
 * untuk server; otorisasi per data tetap wajib dicek pemanggil.
 */
export type ActiveUser = {
  id: string;
  email: string;
  role: "admin" | "teknisi";
};

export async function requireActiveUser(
  req: Request,
): Promise<{ admin: SupabaseClient; user: ActiveUser } | { error: NextResponse }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return { error: NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 500 }) };
  }
  const admin = trafficServiceClient();
  if (!admin) {
    return {
      error: NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY belum diatur di Vercel. Isi lalu redeploy." },
        { status: 500 },
      ),
    };
  }
  const token = (req.headers.get("authorization") || "")
    .replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { error: NextResponse.json({ error: "Tidak ada sesi login. Masuk ulang." }, { status: 401 }) };
  }
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) {
    return { error: NextResponse.json({ error: "Sesi tidak valid. Masuk ulang." }, { status: 401 }) };
  }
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
  if (!profile || !profile.is_active || !approved
    || (profile.role !== "admin" && profile.role !== "teknisi")) {
    return { error: NextResponse.json({ error: "Akun belum aktif. Hubungi admin." }, { status: 403 }) };
  }
  return {
    admin,
    user: {
      id: callerData.user.id,
      email: callerData.user.email || "",
      role: profile.role,
    },
  };
}
