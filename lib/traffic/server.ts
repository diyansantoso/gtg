import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Helper server dashboard traffic gtg.my.id.
 *
 * Keamanan:
 * - SUPABASE_SERVICE_ROLE_KEY hanya dibaca di server.
 * - visitor/session id acak dari browser di-hash (SHA-256 + garam
 *   server) sebelum disimpan; id asli tidak pernah masuk database.
 * - IP pengunjung tidak disimpan; hanya dipakai sesaat untuk
 *   batas kirim (rate limit) di memori proses server.
 */

export type TrafficEventType = "pageview" | "heartbeat" | "whatsapp_click";
export type TrafficDevice = "hp" | "tablet" | "komputer" | "tidak diketahui";
export type TrafficSource =
  | "langsung" | "google" | "facebook" | "instagram"
  | "tiktok" | "whatsapp" | "lainnya";

export function trafficServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey.includes("your-")) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Verifikasi pemanggil adalah admin aktif (pola sama seperti
 * /api/admin/users): token sesi -> profil role=admin, is_active,
 * approval_status=aktif bila kolomnya ada.
 */
export async function requireTrafficAdmin(
  req: Request,
): Promise<{ admin: SupabaseClient } | { error: NextResponse }> {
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
    return { error: NextResponse.json({ error: "Tidak ada sesi login. Masuk ulang sebagai admin." }, { status: 401 }) };
  }
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) {
    return { error: NextResponse.json({ error: "Sesi tidak valid. Masuk ulang sebagai admin." }, { status: 401 }) };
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
  if (!profile || profile.role !== "admin" || !profile.is_active || !approved) {
    return { error: NextResponse.json({ error: "Hanya admin aktif yang bisa melihat traffic." }, { status: 403 }) };
  }
  return { admin };
}

/** Hash id acak browser dengan garam server; hasil hex 64 karakter. */
export function hashTrafficId(raw: string): string {
  const salt = process.env.TRAFFIC_HASH_SALT
    || process.env.SUPABASE_SERVICE_ROLE_KEY
    || "gtg-traffic";
  return createHash("sha256").update(`${salt}:${raw}`).digest("hex");
}

const ID_RE = /^[A-Za-z0-9_-]{16,80}$/;
export function validTrafficId(value: unknown): value is string {
  return typeof value === "string" && ID_RE.test(value);
}

/**
 * Path halaman saja: wajib diawali "/", query string dan fragment
 * dibuang (bisa berisi data pribadi), karakter kontrol ditolak.
 */
export function cleanTrafficPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.split(/[?#]/)[0].trim();
  if (!path.startsWith("/") || path.length > 300) return null;
  if (/[\u0000-\u001f\u007f<>"'\\]/.test(path)) return null;
  return path;
}

/** Host referrer saja (tanpa path/query), huruf kecil. */
export function cleanReferrerHost(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  const host = value.trim().toLowerCase();
  if (host.length > 120) return null;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
    return null;
  }
  return host;
}

export function classifySource(referrerHost: string | null): TrafficSource {
  if (!referrerHost) return "langsung";
  const h = referrerHost.replace(/^www\./, "");
  if (h === "gtg.my.id") return "langsung";
  if (/(^|\.)google\./.test(h) || h === "google.com") return "google";
  if (h.includes("facebook.") || h === "fb.com" || h.endsWith(".fb.com")) return "facebook";
  if (h.includes("instagram.")) return "instagram";
  if (h.includes("tiktok.")) return "tiktok";
  if (h === "wa.me" || h.includes("whatsapp.")) return "whatsapp";
  return "lainnya";
}

/** Perangkat dari User-Agent server (tidak percaya kiriman browser). */
export function deviceFromUserAgent(ua: string | null): TrafficDevice {
  if (!ua) return "tidak diketahui";
  if (/ipad|tablet|kindle|silk/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(ua)) return "hp";
  if (/android/i.test(ua)) return "tablet";
  return "komputer";
}

/**
 * Negara/kota kasar dari header platform bila tersedia
 * (Vercel: x-vercel-ip-country/-city; Cloudflare: cf-ipcountry).
 * Tidak ada pencarian lokasi dari IP oleh aplikasi ini.
 */
export function coarseLocation(req: Request): { country: string | null; city: string | null } {
  const clean = (v: string | null): string | null => {
    if (!v) return null;
    let s = v.trim();
    try { s = decodeURIComponent(s); } catch { /* pakai apa adanya */ }
    s = s.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 80).trim();
    return s || null;
  };
  const country = clean(
    req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry"),
  );
  const city = clean(req.headers.get("x-vercel-ip-city"));
  return {
    country: country && country !== "XX" ? country : null,
    city,
  };
}
