import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireTrafficAdmin } from "../../../../lib/traffic/server";

/**
 * Catatan Rahasia per pelanggan, khusus admin.
 * Payload terstruktur {entries:[{title,username,password,note}], otherNote}
 * dienkripsi AES-256-GCM (IV acak, AAD client_id). Catatan lama teks bebas
 * dibaca sebagai otherNote. Edit/hapus catatan yang sudah tersimpan wajib
 * reauth password akun admin yang sedang login (diverifikasi server-side,
 * tidak disimpan) dan hapus wajib ketik HAPUS. Plaintext tidak ke log.
 */
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Entry = { title: string; username: string; password: string; note: string };
type SecretData = { entries: Entry[]; otherNote: string };

// Rate limit reauth per admin (memori proses; cukup untuk rem brute force,
// batasan serverless dicatat di dokumentasi).
const attempts = new Map<string, { count: number; until: number }>();
function reauthBlocked(userId: string) {
  const a = attempts.get(userId);
  return !!a && a.count >= 5 && Date.now() < a.until;
}
function reauthFailed(userId: string) {
  const a = attempts.get(userId);
  const count = a && Date.now() < a.until ? a.count + 1 : 1;
  attempts.set(userId, { count, until: Date.now() + 15 * 60 * 1000 });
}
async function verifyAdminPassword(email: string, userId: string, password: string): Promise<boolean> {
  if (!email || !password || reauthBlocked(userId)) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return false;
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  const ok = !error && data.user?.id === userId;
  if (ok) attempts.delete(userId); else reauthFailed(userId);
  return ok;
}
function reauthError(userId: string) {
  return NextResponse.json({
    error: reauthBlocked(userId)
      ? "Terlalu banyak percobaan password salah. Tunggu 15 menit lalu coba lagi."
      : "Konfirmasi keamanan gagal. Masukkan password akun admin yang sedang login untuk edit/hapus catatan rahasia.",
    reauth: true,
  }, { status: 403, headers: NO_STORE });
}

function encryptionKey(): Buffer | null {
  const raw = (process.env.CLIENT_SECRET_NOTES_KEY || "").trim();
  if (!raw || raw.includes("your-")) return null;
  if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
  try { const b = Buffer.from(raw, "base64"); if (b.length === 32) return b; } catch { /* hash */ }
  if (raw.length < 32) return null;
  return createHash("sha256").update(raw).digest();
}
function setupError() {
  return NextResponse.json({
    error: "Catatan Rahasia belum aktif. Jalankan supabase/pelanggan-catatan-rahasia.sql di Supabase SQL Editor project gtg dan isi CLIENT_SECRET_NOTES_KEY di Vercel (kunci acak, mis. hasil `openssl rand -base64 32`), lalu redeploy.",
    setup: true,
  }, { status: 503, headers: NO_STORE });
}
function tableMissing(msg: string) { return /client_secret_notes|schema cache|does not exist/i.test(msg); }
function cleanData(input: unknown): SecretData | null {
  const d = (input || {}) as { entries?: unknown; otherNote?: unknown };
  if (!Array.isArray(d.entries) || d.entries.length > 30) return null;
  const entries: Entry[] = [];
  for (const raw of d.entries) {
    const e = (raw || {}) as Record<string, unknown>;
    const entry = {
      title: String(e.title || "").trim().slice(0, 120),
      username: String(e.username || "").slice(0, 300),
      password: String(e.password || "").slice(0, 500),
      note: String(e.note || "").slice(0, 1000),
    };
    if (entry.title || entry.username || entry.password || entry.note) entries.push(entry);
  }
  const otherNote = String(d.otherNote || "").slice(0, 4000);
  if (!entries.length && !otherNote.trim()) return null;
  return { entries, otherNote };
}
function parsePlaintext(text: string): SecretData {
  try {
    const parsed = JSON.parse(text) as unknown;
    const data = cleanData(parsed);
    if (data) return data;
  } catch { /* catatan lama teks bebas */ }
  return { entries: [], otherNote: text };
}

export async function GET(req: Request) {
  const auth = await requireTrafficAdmin(req);
  if ("error" in auth) return auth.error;
  if (!encryptionKey()) return setupError();
  const clientId = new URL(req.url).searchParams.get("client_id") || "";
  if (!UUID_RE.test(clientId)) return NextResponse.json({ error: "Pelanggan tidak sah." }, { status: 400, headers: NO_STORE });
  const { data, error } = await auth.admin.from("client_secret_notes")
    .select("updated_at").eq("client_id", clientId).maybeSingle();
  if (error) return tableMissing(error.message) ? setupError()
    : NextResponse.json({ error: "Gagal membaca status catatan rahasia." }, { status: 500, headers: NO_STORE });
  return NextResponse.json({ ok: true, exists: !!data, updated_at: data?.updated_at ?? null }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  const auth = await requireTrafficAdmin(req);
  if ("error" in auth) return auth.error;
  const key = encryptionKey();
  if (!key) return setupError();
  let body: { action?: string; client_id?: string; data?: unknown; admin_password?: string; confirm_text?: string };
  try { body = await req.json(); } catch { body = {}; }
  const clientId = String(body.client_id || "");
  if (!UUID_RE.test(clientId)) return NextResponse.json({ error: "Pelanggan tidak sah." }, { status: 400, headers: NO_STORE });

  const { data: existing, error: existError } = await auth.admin.from("client_secret_notes")
    .select("ciphertext, iv, auth_tag, updated_at").eq("client_id", clientId).maybeSingle();
  if (existError) return tableMissing(existError.message) ? setupError()
    : NextResponse.json({ error: "Gagal membaca catatan rahasia." }, { status: 500, headers: NO_STORE });

  if (body.action === "reveal" || body.action === "unlock") {
    if (body.action === "unlock" && existing) {
      const ok = await verifyAdminPassword(auth.user.email, auth.user.id, String(body.admin_password || ""));
      if (!ok) return reauthError(auth.user.id);
    }
    if (!existing) return NextResponse.json({ ok: true, exists: false, data: { entries: [], otherNote: "" } }, { headers: NO_STORE });
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(existing.iv, "base64"));
      decipher.setAAD(Buffer.from(clientId));
      decipher.setAuthTag(Buffer.from(existing.auth_tag, "base64"));
      const text = Buffer.concat([decipher.update(Buffer.from(existing.ciphertext, "base64")), decipher.final()]).toString("utf8");
      return NextResponse.json({ ok: true, exists: true, data: parsePlaintext(text), updated_at: existing.updated_at }, { headers: NO_STORE });
    } catch {
      return NextResponse.json({ error: "Catatan rahasia tidak bisa dibuka. Kunci CLIENT_SECRET_NOTES_KEY mungkin berubah sejak catatan disimpan." }, { status: 500, headers: NO_STORE });
    }
  }
  if (body.action === "save") {
    // Catatan yang sudah tersimpan tidak bisa diubah tanpa reauth.
    if (existing) {
      const ok = await verifyAdminPassword(auth.user.email, auth.user.id, String(body.admin_password || ""));
      if (!ok) return reauthError(auth.user.id);
    }
    const data = cleanData(body.data);
    if (!data) return NextResponse.json({ error: "Isi minimal satu akses atau catatan lain. Gunakan Hapus untuk menghapus." }, { status: 400, headers: NO_STORE });
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(clientId));
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
    const { error } = await auth.admin.from("client_secret_notes").upsert({
      client_id: clientId,
      ciphertext: ciphertext.toString("base64"),
      iv: iv.toString("base64"),
      auth_tag: cipher.getAuthTag().toString("base64"),
      updated_at: new Date().toISOString(),
    }, { onConflict: "client_id" });
    if (error) return tableMissing(error.message) ? setupError()
      : NextResponse.json({ error: "Gagal menyimpan catatan rahasia." }, { status: 500, headers: NO_STORE });
    return NextResponse.json({ ok: true, exists: true }, { headers: NO_STORE });
  }
  if (body.action === "delete") {
    if (String(body.confirm_text || "") !== "HAPUS") {
      return NextResponse.json({ error: "Ketik HAPUS untuk konfirmasi menghapus catatan rahasia." }, { status: 400, headers: NO_STORE });
    }
    const ok = await verifyAdminPassword(auth.user.email, auth.user.id, String(body.admin_password || ""));
    if (!ok) return reauthError(auth.user.id);
    const { error } = await auth.admin.from("client_secret_notes").delete().eq("client_id", clientId);
    if (error) return tableMissing(error.message) ? setupError()
      : NextResponse.json({ error: "Gagal menghapus catatan rahasia." }, { status: 500, headers: NO_STORE });
    return NextResponse.json({ ok: true, exists: false }, { headers: NO_STORE });
  }
  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400, headers: NO_STORE });
}
