/**
 * Notifikasi booking baru bot chat ke Telegram owner (khusus server).
 *
 * Memakai bot Telegram pelanggan GTG yang sudah ada
 * (TELEGRAM_BOT_TOKEN) dan mengirim ke TELEGRAM_OWNER_CHAT_ID.
 * Kegagalan notifikasi tidak pernah menggagalkan booking:
 * fungsi ini selalu selesai dengan boolean, tidak melempar error.
 */
import { sendMessage } from "../telegram/api";
import { isBotConfigured, TELEGRAM_OWNER_CHAT_ID } from "../telegram/config";
import type { BookingDraft } from "./engine";

export async function notifyOwnerNewBooking(
  draft: Required<BookingDraft>,
  bookingId: string
): Promise<boolean> {
  if (!isBotConfigured || !TELEGRAM_OWNER_CHAT_ID) return false;
  try {
    const waDigits = draft.whatsapp.replace(/\D/g, "");
    const text = [
      "Booking baru dari bot chat GTG COMPUTER",
      "",
      `Nama: ${draft.name}`,
      `Layanan: ${draft.service}`,
      `Kebutuhan: ${draft.need}`,
      `Area: ${draft.area}`,
      `WhatsApp: ${draft.whatsapp}`,
      `ID booking: ${bookingId.slice(0, 8)}`,
    ].join("\n");
    return await sendMessage(TELEGRAM_OWNER_CHAT_ID, text, [
      [{ text: "Chat WhatsApp Pelanggan", url: `https://wa.me/${waDigits}` }],
    ]);
  } catch {
    return false;
  }
}
