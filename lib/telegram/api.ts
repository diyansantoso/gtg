/**
 * Klien kecil Telegram Bot API (khusus server).
 * Hanya fungsi yang dipakai bot pelanggan; semua panggilan gagal
 * dengan tenang (mengembalikan false) agar webhook tidak pernah
 * membuat aplikasi utama ikut error.
 */
import { TELEGRAM_BOT_TOKEN } from "./config";

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

async function callTelegram(method: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN) return false;
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Kirim pesan teks; buttons = baris-baris tombol inline (opsional). */
export async function sendMessage(
  chatId: number,
  text: string,
  buttons?: InlineButton[][]
): Promise<boolean> {
  return callTelegram("sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...(buttons && buttons.length
      ? { reply_markup: { inline_keyboard: buttons } }
      : {}),
  });
}

/** Tutup animasi loading pada tombol yang diketuk pelanggan. */
export async function answerCallback(callbackId: string): Promise<void> {
  await callTelegram("answerCallbackQuery", { callback_query_id: callbackId });
}

/**
 * Pasang webhook ke alamat aplikasi + daftarkan menu perintah bot.
 * Dipanggil sekali dari endpoint /api/telegram/setup setelah token
 * diisi di Vercel.
 */
export async function setupWebhook(
  webhookUrl: string,
  secretToken: string
): Promise<{ ok: boolean; error?: string }> {
  if (!TELEGRAM_BOT_TOKEN) return { ok: false, error: "TELEGRAM_BOT_TOKEN belum diisi." };
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: webhookUrl,
          secret_token: secretToken || undefined,
          allowed_updates: ["message", "callback_query"],
          drop_pending_updates: true,
        }),
      }
    );
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; description?: string }
      | null;
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.description || `Telegram menolak webhook (HTTP ${res.status}).` };
    }
  } catch {
    return { ok: false, error: "Tidak bisa menghubungi Telegram." };
  }
  await callTelegram("setMyCommands", {
    commands: [
      { command: "start", description: "Mulai / cek dokumen" },
      { command: "stop", description: "Berhenti menerima notifikasi" },
    ],
  });
  return { ok: true };
}
