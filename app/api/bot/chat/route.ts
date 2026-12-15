import { NextResponse } from "next/server";
import {
  handleBotMessage,
  waUrl,
  type BotLang,
  type BotState,
} from "../../../../lib/bot/engine";
import { checkReceiptStatus, loadBotConfig, saveBooking } from "../../../../lib/bot/store";
import { notifyOwnerNewBooking } from "../../../../lib/bot/notify-owner";
import { askBotAi, botAiConfigured } from "../../../../lib/bot/ai";

/**
 * Webhook/API bot chat GTG COMPUTER fase 1 (aturan + menu).
 *
 * Dipanggil widget chat melayang di gtg.my.id (Cloudflare Workers)
 * dan halaman demo. Bot berjalan di Vercel bersama it.gtg.my.id.
 *
 * Keamanan:
 * - CORS hanya origin yang diizinkan (gtg.my.id + lokal untuk uji;
 *   bisa ditambah lewat env BOT_ALLOWED_ORIGINS, pisah koma).
 * - Batas kirim per IP dan per percobaan PIN status.
 * - Kunci database hanya di server (SUPABASE_SERVICE_ROLE_KEY Vercel),
 *   tidak pernah dikirim ke browser.
 * - Booking hanya diklaim tersimpan bila benar-benar masuk
 *   bot_bookings; bila SQL bot belum dijalankan, pelanggan diarahkan
 *   mengirim booking yang sama lewat WhatsApp.
 */
export const dynamic = "force-dynamic";

const DEFAULT_ORIGINS = [
  "https://gtg.my.id",
  "https://www.gtg.my.id",
  "https://it.gtg.my.id",
  "http://gtglocal.local",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

function allowedOrigins(): string[] {
  const extra = (process.env.BOT_ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !allowedOrigins().includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

// Batas sederhana di memori server: cukup untuk fase praktek.
const hits = new Map<string, number[]>();
function rateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > limit;
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin")),
  });
}

export async function GET(req: Request) {
  // Status untuk cek cepat: ai hanya true bila env model AI terisi
  // DAN saklar Model AI di menu Bot AI menyala. Dua-duanya harus
  // beres supaya pertanyaan bebas dijawab model AI.
  const config = await loadBotConfig();
  const aiConfigured = botAiConfigured();
  return NextResponse.json(
    {
      ok: true,
      bot: "gtg-chat",
      phase: 2,
      ai: aiConfigured && config.aiEnabled,
      aiConfigured,
      aiEnabled: config.aiEnabled,
    },
    { headers: corsHeaders(req.headers.get("origin")) }
  );
}

interface ChatBody {
  message?: string;
  action?: string;
  lang?: BotLang;
  state?: BotState;
  pageUrl?: string;
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);
  if (origin && !headers["Access-Control-Allow-Origin"]) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(`chat:${ip}`, 60, 60 * 1000)) {
    return NextResponse.json(
      { ok: false, text: "Terlalu banyak pesan. Tunggu sebentar, atau chat WhatsApp." },
      { status: 429, headers }
    );
  }

  const body = (await req.json().catch(() => null)) as ChatBody | null;
  if (!body) return NextResponse.json({ ok: false }, { status: 400, headers });
  const lang: BotLang = body.lang === "en" ? "en" : "id";
  const id = lang === "id";

  const config = await loadBotConfig();
  const result = handleBotMessage({
    message: typeof body.message === "string" ? body.message.slice(0, 1000) : "",
    action: typeof body.action === "string" ? body.action.slice(0, 80) : "",
    lang,
    state: body.state,
    config,
  });

  let text = result.text;
  let whatsappUrl = result.whatsappUrl;

  // Fase 2: hanya pertanyaan bebas yang tidak dikenali aturan yang
  // diteruskan ke model AI terbatas konteks GTG. Bila env model AI
  // belum diisi, penyedia gagal, atau batas kirim AI tercapai, bot
  // memakai jawaban aturan lama dan mengarahkan ke WhatsApp.
  if (result.aiQuestion) {
    whatsappUrl = waUrl(
      id
        ? `Halo GTG COMPUTER, saya mau bertanya: ${result.aiQuestion}`
        : `Hello GTG COMPUTER, I have a question: ${result.aiQuestion}`
    );
    if (config.aiEnabled && !rateLimited(`ai:${ip}`, 20, 10 * 60 * 1000)) {
      const aiText = await askBotAi(result.aiQuestion, lang, config).catch(() => null);
      if (aiText) text = aiText;
    }
  }

  if (result.booking) {
    const saved = await saveBooking(
      result.booking,
      lang,
      typeof body.pageUrl === "string" ? body.pageUrl.slice(0, 300) : null
    );
    const summary = id
      ? `Halo GTG COMPUTER, saya ${result.booking.name}. Booking ${result.booking.service}. Kebutuhan: ${result.booking.need}. Area: ${result.booking.area}.`
      : `Hello GTG COMPUTER, I am ${result.booking.name}. Booking ${result.booking.service}. Problem: ${result.booking.need}. Area: ${result.booking.area}.`;
    whatsappUrl = waUrl(summary);
    if (saved) {
      // Kabari owner di Telegram; gagal notifikasi tidak
      // menggagalkan booking yang sudah tersimpan.
      await notifyOwnerNewBooking(result.booking, saved.id).catch(
        () => false
      );
    }
    text = saved
      ? id
        ? "Booking Anda sudah tersimpan. Kami hubungi lewat WhatsApp untuk konfirmasi jadwal. Bila ingin lebih cepat, tekan tombol WhatsApp di bawah."
        : "Your booking has been saved. We will contact you on WhatsApp to confirm the schedule. For a faster response, tap the WhatsApp button below."
      : id
        ? "Booking belum bisa tersimpan otomatis. Tekan tombol WhatsApp di bawah, pesan booking Anda sudah terisi dan tinggal kirim."
        : "The booking could not be saved automatically yet. Tap the WhatsApp button below; your booking message is already filled in.";
  }

  if (result.statusCheck) {
    if (rateLimited(`status:${ip}`, 8, 15 * 60 * 1000)) {
      text = id
        ? "Terlalu banyak percobaan cek status. Coba lagi setelah 15 menit, atau chat WhatsApp."
        : "Too many status check attempts. Try again after 15 minutes, or chat on WhatsApp.";
    } else {
      const status = await checkReceiptStatus(
        result.statusCheck.code,
        result.statusCheck.pin,
        lang
      );
      text = status.ok ? status.text : status.message;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      text,
      quickReplies: result.quickReplies,
      state: result.state,
      whatsappUrl: whatsappUrl || null,
    },
    { headers }
  );
}
