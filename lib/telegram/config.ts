/**
 * Konfigurasi bot Telegram pelanggan GTG COMPUTER (khusus server).
 *
 * Semua nilai dibaca dari Environment Variables Vercel:
 * - TELEGRAM_BOT_TOKEN          token dari @BotFather (rahasia)
 * - TELEGRAM_WEBHOOK_SECRET     kata rahasia bebas buatan sendiri,
 *                               dipakai memverifikasi webhook Telegram
 *                               dan endpoint setup
 * - TELEGRAM_OWNER_CHAT_ID      chat ID Telegram owner (Diyan) untuk
 *                               notifikasi booking baru dari bot chat;
 *                               lihat dengan mengirim /id ke bot ini
 * - SUPABASE_SERVICE_ROLE_KEY   kunci server Supabase (sudah dipakai
 *                               menu Pengguna); bot hanya MEMBACA data
 *                               dokumen + menulis sesi bot sendiri
 *
 * Selama token belum diisi, bot nonaktif rapi dan aplikasi berjalan
 * normal seperti biasa. Token tidak pernah ditulis di kode/chat.
 */

export const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
export const TELEGRAM_WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || "";

/** Chat ID Telegram owner untuk notifikasi booking baru; 0 bila belum diisi. */
export const TELEGRAM_OWNER_CHAT_ID = Number(
  process.env.TELEGRAM_OWNER_CHAT_ID || 0
);

/** Alamat publik aplikasi, untuk tautan dokumen di tombol bot. */
export const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://it.gtg.my.id"
).replace(/\/+$/, "");

/** true bila token bot sudah diisi di Vercel. */
export const isBotConfigured: boolean = Boolean(
  TELEGRAM_BOT_TOKEN && !TELEGRAM_BOT_TOKEN.includes("your-")
);

/** true bila kunci server Supabase tersedia untuk membaca dokumen. */
export const isServiceKeyConfigured: boolean = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    !process.env.SUPABASE_SERVICE_ROLE_KEY.includes("your-")
);
