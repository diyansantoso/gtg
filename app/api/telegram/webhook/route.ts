import { NextResponse } from "next/server";
import {
  TELEGRAM_WEBHOOK_SECRET,
  isBotConfigured,
  isServiceKeyConfigured,
} from "../../../../lib/telegram/config";
import { handleTelegramUpdate } from "../../../../lib/telegram/handler";

/**
 * Webhook bot Telegram pelanggan.
 * GET  = cek kesehatan (tanpa rahasia apa pun).
 * POST = update dari Telegram; diverifikasi dengan secret token
 *        webhook bila TELEGRAM_WEBHOOK_SECRET diisi.
 * Selama token bot belum diisi di Vercel, endpoint menjawab rapi
 * dan aplikasi berjalan normal.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    bot_configured: isBotConfigured,
    service_key_configured: isServiceKeyConfigured,
  });
}

export async function POST(req: Request) {
  if (!isBotConfigured) {
    return NextResponse.json({ ok: true, disabled: true });
  }
  if (TELEGRAM_WEBHOOK_SECRET) {
    const secret = req.headers.get("x-telegram-bot-api-secret-token") || "";
    if (secret !== TELEGRAM_WEBHOOK_SECRET) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  }
  const update = (await req.json().catch(() => null)) as Parameters<
    typeof handleTelegramUpdate
  >[0] | null;
  if (update) {
    // Telegram mengulang kiriman bila webhook lambat/gagal; tangani
    // dengan tenang dan selalu jawab 200 agar tidak dobel.
    try {
      await handleTelegramUpdate(update);
    } catch {
      /* bot tidak boleh mengganggu aplikasi utama */
    }
  }
  return NextResponse.json({ ok: true });
}
