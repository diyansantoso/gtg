/**
 * Alur percakapan bot Telegram pelanggan (khusus server).
 *
 * Pelanggan membuka tautan t.me/<bot>?start=KODE atau mengetik kode,
 * lalu memasukkan PIN tanda tangan dokumen yang sama. Setelah benar,
 * ringkasan tampil dengan tombol Cek Lagi, Lihat Riwayat/dokumen,
 * dan Hubungi via WhatsApp. Update tetap dilakukan dari aplikasi
 * GTG COMPUTER; bot hanya membaca.
 */
import { answerCallback, sendMessage, type InlineButton } from "./api";
import {
  businessWaUrl,
  getServiceClient,
  openDocumentWithPin,
  parseBotCode,
  summaryForSession,
  type BotSummary,
} from "./documents";
import {
  clearPending,
  getPending,
  getSession,
  markSessionSeen,
  saveSession,
  setPending,
  stopNotifications,
} from "./sessions";

const WELCOME =
  "Halo, selamat datang di GTG COMPUTER.\n" +
  "Kirim kode dokumen Anda (dari pesan WhatsApp kami), atau ketuk tautan Telegram di pesan tersebut untuk cek status tanda terima, invoice, atau RAB.";

const NOT_READY =
  "Bot cek dokumen sedang belum aktif. Silakan hubungi GTG Computer melalui WhatsApp.";

/** Tombol di bawah ringkasan, menyesuaikan jenis dokumen. */
function summaryButtons(summary: BotSummary, sessionKey: string | null): InlineButton[][] {
  const rows: InlineButton[][] = [];
  if (sessionKey) {
    const second: InlineButton =
      summary.kind === "receipt"
        ? { text: "Lihat Riwayat", callback_data: `riwayat:${sessionKey}` }
        : summary.kind === "invoice"
          ? { text: "Info Pembayaran", callback_data: `bayar:${sessionKey}` }
          : { text: "Setujui & Tanda Tangan", url: summary.publicUrl };
    rows.push([
      { text: "Cek Lagi", callback_data: `cek:${sessionKey}` },
      second,
    ]);
  }
  const docLabel =
    summary.kind === "receipt"
      ? "Lihat Tanda Terima"
      : summary.kind === "invoice"
        ? "Lihat Invoice"
        : "Lihat RAB";
  rows.push([{ text: docLabel, url: summary.publicUrl }]);
  const wa = businessWaUrl(summary.businessWhatsapp);
  if (wa) rows.push([{ text: "Hubungi via WhatsApp", url: wa }]);
  return rows;
}

interface TelegramUpdate {
  message?: {
    chat?: { id?: number };
    text?: string;
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: { chat?: { id?: number } };
  };
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  const sb = getServiceClient();
  const chatId =
    update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
  if (!chatId) return;

  // /id — owner melihat chat ID-nya sendiri untuk diisi ke
  // TELEGRAM_OWNER_CHAT_ID di Vercel (notifikasi booking baru).
  if (/^\/id\b/i.test(String(update.message?.text || "").trim())) {
    await sendMessage(chatId, `Chat ID Anda: ${chatId}`);
    return;
  }

  if (!sb) {
    await sendMessage(chatId, NOT_READY);
    return;
  }

  // --- Ketukan tombol ---
  if (update.callback_query) {
    const { id, data } = update.callback_query;
    await answerCallback(id);
    const [action, sessionKey] = String(data || "").split(":");
    if (!sessionKey || !["cek", "riwayat", "bayar"].includes(action)) return;
    const session = await getSession(sb, sessionKey);
    if (!session || Number(session.chat_id) !== Number(chatId)) {
      await sendMessage(
        chatId,
        "Sesi cek sudah berakhir. Kirim kode dokumen Anda lagi untuk membuka dengan PIN."
      );
      return;
    }
    const summary = await summaryForSession(sb, session.kind, session.doc_token);
    if (!summary) {
      await sendMessage(chatId, "Dokumen tidak ditemukan atau tautan sudah dinonaktifkan.");
      return;
    }
    await markSessionSeen(sb, sessionKey, summary);
    if (action === "cek") {
      await sendMessage(chatId, summary.text, summaryButtons(summary, sessionKey));
    } else {
      // riwayat (tanda terima) / bayar (invoice): teks tambahan dokumen.
      await sendMessage(chatId, summary.historyText, summaryButtons(summary, sessionKey));
    }
    return;
  }

  const text = String(update.message?.text || "").trim();
  if (!text) return;

  if (/^\/stop\b/i.test(text)) {
    await stopNotifications(sb, chatId);
    await sendMessage(
      chatId,
      "Notifikasi dimatikan. Anda tetap bisa cek dokumen kapan saja dengan mengirim kodenya."
    );
    return;
  }

  // /start [KODE] — dari tautan t.me/<bot>?start=KODE
  const start = text.match(/^\/start(?:\s+(\S+))?/i);
  if (start) {
    if (!start[1]) {
      await sendMessage(chatId, WELCOME);
      return;
    }
    const parsed = parseBotCode(start[1]);
    if (!parsed) {
      await sendMessage(chatId, "Kode tidak terbaca. " + WELCOME);
      return;
    }
    const remembered = await setPending(sb, chatId, parsed.kind, parsed.token);
    await sendMessage(
      chatId,
      remembered
        ? "Kode diterima. Masukkan PIN 6 angka dokumen ini (PIN yang sama dengan PIN tanda tangan dari pesan WhatsApp kami)."
        : "Kode diterima. Kirim PIN-nya dalam satu pesan seperti ini: KODE PIN"
    );
    return;
  }

  // Pesan berisi PIN saja, melanjutkan kode yang menunggu.
  if (/^\d{6}$/.test(text)) {
    const pending = await getPending(sb, chatId);
    if (!pending) {
      await sendMessage(chatId, "Kirim kode dokumennya dulu, baru PIN-nya. " + WELCOME);
      return;
    }
    await openWithPin(chatId, pending.kind, pending.token, text);
    return;
  }

  // Kode saja, atau kode + PIN dalam satu pesan.
  const parts = text.split(/\s+/);
  const parsed = parseBotCode(parts[0]);
  if (parsed) {
    const pin = parts.find((p) => /^\d{6}$/.test(p));
    if (pin) {
      await openWithPin(chatId, parsed.kind, parsed.token, pin);
    } else {
      const remembered = await setPending(sb, chatId, parsed.kind, parsed.token);
      await sendMessage(
        chatId,
        remembered
          ? "Kode diterima. Masukkan PIN 6 angka dokumen ini (PIN yang sama dengan PIN tanda tangan dari pesan WhatsApp kami)."
          : "Kode diterima. Kirim PIN-nya dalam satu pesan seperti ini: KODE PIN"
      );
    }
    return;
  }

  await sendMessage(chatId, WELCOME);
}

/** Verifikasi PIN, simpan sesi, tampilkan ringkasan + tombol. */
async function openWithPin(
  chatId: number,
  kind: "invoice" | "rab" | "receipt" | null,
  token: string,
  pin: string
): Promise<void> {
  const sb = getServiceClient();
  if (!sb) {
    await sendMessage(chatId, NOT_READY);
    return;
  }
  const result = await openDocumentWithPin(sb, kind, token, pin);
  if (!result.ok) {
    await sendMessage(chatId, result.message);
    return;
  }
  await clearPending(sb, chatId);
  const sessionKey = await saveSession(sb, chatId, result.summary);
  await sendMessage(
    chatId,
    result.summary.text +
      "\n\nAnda akan menerima notifikasi di sini bila status dokumen ini berubah. Ketik /stop untuk berhenti.",
    summaryButtons(result.summary, sessionKey)
  );
}
