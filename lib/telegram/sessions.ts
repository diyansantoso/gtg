/**
 * Sesi bot Telegram pelanggan (khusus server).
 *
 * Dua tabel kecil milik bot sendiri (SQL: supabase/telegram-bot.sql):
 * - telegram_bot_pending  : dokumen yang sedang menunggu PIN per chat
 * - telegram_bot_sessions : dokumen yang sudah terverifikasi PIN per
 *   chat; kunci sesi acak dipakai tombol Cek Lagi/Riwayat dan untuk
 *   notifikasi status berubah.
 *
 * Bila SQL belum dijalankan, semua fungsi gagal dengan tenang dan
 * bot meminta pelanggan mengirim kode + PIN dalam satu pesan.
 */
import { randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BotDocKind, BotSummary } from "./documents";

export interface BotSession {
  session_key: string;
  chat_id: number;
  kind: BotDocKind;
  doc_token: string;
  last_status: string | null;
  last_estimated_done: string | null;
  notify: boolean;
  verified_at: string;
}

/** Ingat dokumen yang menunggu PIN untuk chat ini. */
export async function setPending(
  sb: SupabaseClient,
  chatId: number,
  kind: BotDocKind | null,
  token: string
): Promise<boolean> {
  const { error } = await sb.from("telegram_bot_pending").upsert(
    { chat_id: chatId, kind, doc_token: token, created_at: new Date().toISOString() },
    { onConflict: "chat_id" }
  );
  return !error;
}

export async function getPending(
  sb: SupabaseClient,
  chatId: number
): Promise<{ kind: BotDocKind | null; token: string } | null> {
  const { data } = await sb
    .from("telegram_bot_pending")
    .select("kind, doc_token, created_at")
    .eq("chat_id", chatId)
    .maybeSingle();
  if (!data) return null;
  // Pending kedaluwarsa setelah 30 menit.
  if (Date.now() - new Date(String(data.created_at)).getTime() > 30 * 60 * 1000) {
    await clearPending(sb, chatId);
    return null;
  }
  return {
    kind: (data.kind as BotDocKind | null) || null,
    token: String(data.doc_token),
  };
}

export async function clearPending(sb: SupabaseClient, chatId: number): Promise<void> {
  await sb.from("telegram_bot_pending").delete().eq("chat_id", chatId);
}

/**
 * Simpan sesi terverifikasi setelah PIN benar. Sesi lama chat yang
 * sama untuk dokumen yang sama dipakai ulang (kunci tetap), supaya
 * tombol di pesan lama tetap berfungsi.
 */
export async function saveSession(
  sb: SupabaseClient,
  chatId: number,
  summary: BotSummary
): Promise<string | null> {
  const { data: existing } = await sb
    .from("telegram_bot_sessions")
    .select("session_key")
    .eq("chat_id", chatId)
    .eq("kind", summary.kind)
    .eq("doc_token", summary.token)
    .maybeSingle();
  const sessionKey =
    (existing?.session_key as string | undefined) ||
    randomBytes(12).toString("hex");
  const { error } = await sb.from("telegram_bot_sessions").upsert(
    {
      session_key: sessionKey,
      chat_id: chatId,
      kind: summary.kind,
      doc_token: summary.token,
      last_status: summary.status,
      last_estimated_done: summary.estimatedDone,
      notify: true,
      verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "session_key" }
  );
  return error ? null : sessionKey;
}

export async function getSession(
  sb: SupabaseClient,
  sessionKey: string
): Promise<BotSession | null> {
  const { data } = await sb
    .from("telegram_bot_sessions")
    .select("*")
    .eq("session_key", sessionKey)
    .maybeSingle();
  if (!data) return null;
  const session = data as BotSession;
  // Sesi terverifikasi berlaku 90 hari; setelah itu PIN diminta lagi.
  if (Date.now() - new Date(session.verified_at).getTime() > 90 * 24 * 3600 * 1000) {
    return null;
  }
  return session;
}

/** Perbarui penanda status terakhir setelah pelanggan/notifikasi melihatnya. */
export async function markSessionSeen(
  sb: SupabaseClient,
  sessionKey: string,
  summary: BotSummary
): Promise<void> {
  await sb
    .from("telegram_bot_sessions")
    .update({
      last_status: summary.status,
      last_estimated_done: summary.estimatedDone,
      updated_at: new Date().toISOString(),
    })
    .eq("session_key", sessionKey);
}

/** Semua sesi aktif untuk satu dokumen (untuk notifikasi). */
export async function sessionsForDocument(
  sb: SupabaseClient,
  kind: BotDocKind,
  token: string
): Promise<BotSession[]> {
  const { data } = await sb
    .from("telegram_bot_sessions")
    .select("*")
    .eq("kind", kind)
    .eq("doc_token", token)
    .eq("notify", true);
  return ((data || []) as BotSession[]).filter(
    (s) => Date.now() - new Date(s.verified_at).getTime() <= 90 * 24 * 3600 * 1000
  );
}

/** /stop — matikan notifikasi untuk semua dokumen di chat ini. */
export async function stopNotifications(
  sb: SupabaseClient,
  chatId: number
): Promise<void> {
  await sb
    .from("telegram_bot_sessions")
    .update({ notify: false, updated_at: new Date().toISOString() })
    .eq("chat_id", chatId);
}
