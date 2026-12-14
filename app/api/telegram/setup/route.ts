import { NextResponse } from "next/server";
import { setupWebhook } from "../../../../lib/telegram/api";
import {
  APP_BASE_URL,
  TELEGRAM_WEBHOOK_SECRET,
  isBotConfigured,
} from "../../../../lib/telegram/config";

/**
 * Pasang webhook bot sekali jalan setelah token diisi di Vercel.
 * Wajib membawa header x-telegram-setup-secret yang sama dengan
 * TELEGRAM_WEBHOOK_SECRET, jadi orang lain tidak bisa memanggilnya.
 * Contoh panggilan ada di docs/telegram-bot.md.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isBotConfigured) {
    return NextResponse.json(
      { ok: false, error: "TELEGRAM_BOT_TOKEN belum diisi di Vercel." },
      { status: 400 }
    );
  }
  if (!TELEGRAM_WEBHOOK_SECRET) {
    return NextResponse.json(
      { ok: false, error: "TELEGRAM_WEBHOOK_SECRET belum diisi di Vercel." },
      { status: 400 }
    );
  }
  const secret = req.headers.get("x-telegram-setup-secret") || "";
  if (secret !== TELEGRAM_WEBHOOK_SECRET) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const result = await setupWebhook(
    `${APP_BASE_URL}/api/telegram/webhook`,
    TELEGRAM_WEBHOOK_SECRET
  );
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
