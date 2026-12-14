/**
 * Tautan bot Telegram pelanggan untuk pesan WhatsApp (sisi browser).
 *
 * Username bot diisi lewat NEXT_PUBLIC_TELEGRAM_BOT_USERNAME di
 * Vercel (contoh: GTGComputerBot, tanpa @). Selama belum diisi,
 * fungsi mengembalikan null dan pesan WhatsApp tetap seperti biasa.
 */

export type TelegramDocKind = "invoice" | "rab" | "receipt";

const CODE_PREFIX: Record<TelegramDocKind, string> = {
  invoice: "inv_",
  rab: "rab_",
  receipt: "tt_",
};

export function telegramBotUsername(): string | null {
  const raw = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "")
    .trim()
    .replace(/^@/, "");
  return /^[A-Za-z0-9_]{5,}$/.test(raw) ? raw : null;
}

/** t.me/<bot>?start=KODE — sekali ketuk bot langsung tahu dokumennya. */
export function telegramDocLink(
  kind: TelegramDocKind,
  shareToken: string
): string | null {
  const username = telegramBotUsername();
  if (!username || !shareToken) return null;
  return `https://t.me/${username}?start=${CODE_PREFIX[kind]}${shareToken}`;
}

/** Kalimat tambahan pesan WhatsApp; kosong bila bot belum diatur. */
export function telegramWaSentence(
  kind: TelegramDocKind,
  shareToken: string
): string {
  const link = telegramDocLink(kind, shareToken);
  if (!link) return "";
  return `\n\nCek status kapan saja via Telegram: ${link} (masukkan PIN yang sama).`;
}
