import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { testBotAi } from "../../../../lib/bot/ai";

/**
 * Tes Model AI khusus Admin (tombol di menu Bot AI).
 * Menampilkan jawaban contoh atau error penyedia persisnya
 * (401 kunci salah, 404 model tidak ada, 429 batas gratis),
 * tanpa pernah menampilkan kunci API.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Server belum terkonfigurasi lengkap." },
      { status: 500 }
    );
  }
  const token = (req.headers.get("authorization") || "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Tidak ada sesi login. Masuk ulang sebagai admin." },
      { status: 401 }
    );
  }
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) {
    return NextResponse.json(
      { ok: false, error: "Sesi tidak valid. Masuk ulang sebagai admin." },
      { status: 401 }
    );
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: profile } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", callerData.user.id)
    .single();
  if (!profile || profile.role !== "admin" || !profile.is_active) {
    return NextResponse.json(
      { ok: false, error: "Hanya admin aktif yang bisa mengetes model AI." },
      { status: 403 }
    );
  }
  const result = await testBotAi();
  return NextResponse.json(result);
}
