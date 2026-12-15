/**
 * Penyimpanan bot chat GTG COMPUTER (khusus server).
 *
 * - Hanya menulis tabel bot_* sendiri (bot_conversations, bot_messages,
 *   bot_bookings) di project Supabase yang sama dengan it.gtg.my.id.
 * - Cek status hanya MEMBACA tabel receipts (tanda terima) dengan kode
 *   acak share_token + PIN pelanggan. Tidak mengubah data GTG COMPUTER
 *   yang sudah ada, tidak menampilkan nama/alamat/nomor HP/harga.
 * - Bila SQL bot belum dijalankan Diyan, fungsi mengembalikan null/false
 *   dengan rapi; bot tetap menjawab menu dan mengarahkan booking ke
 *   WhatsApp, tidak mengklaim booking tersimpan.
 */
import { getServiceClient } from "../telegram/documents";
import { parseBotCode } from "../telegram/documents";
import { STATUS_LABEL, formatDateId, receiptNoLabel } from "../utils";
import { normalizeEstimateHistory } from "../receipt-flow";
import type { BotLang, BookingDraft } from "./engine";

export interface SavedBooking {
  id: string;
}

/** Simpan booking ke bot_bookings. Null bila database bot belum siap. */
export async function saveBooking(
  draft: Required<BookingDraft>,
  lang: BotLang,
  pageUrl: string | null
): Promise<SavedBooking | null> {
  const sb = getServiceClient();
  if (!sb) return null;
  try {
    const { data: conversation } = await sb
      .from("bot_conversations")
      .insert({ lang, page_url: pageUrl, status: "booking" })
      .select("id")
      .maybeSingle();
    const { data, error } = await sb
      .from("bot_bookings")
      .insert({
        conversation_id: conversation?.id || null,
        name: draft.name,
        whatsapp: draft.whatsapp,
        service: draft.service,
        need: draft.need,
        area: draft.area,
        lang,
        status: "baru",
      })
      .select("id")
      .maybeSingle();
    if (error || !data) return null;
    await sb.from("bot_messages").insert({
      conversation_id: conversation?.id || null,
      sender: "pengunjung",
      text: `Booking ${draft.service}: ${draft.need} (${draft.area})`,
    });
    return { id: String(data.id) };
  } catch {
    return null;
  }
}

export type StatusResult =
  | { ok: true; text: string }
  | { ok: false; message: string };

/**
 * Cek status proses servis dari tanda terima.
 * Kode = tt_<share_token acak> atau tautan tanda terima pelanggan.
 * PIN = PIN tanda terima yang sama. Hanya membaca, tanpa mengubah
 * penghitung PIN atau data lain.
 */
export async function checkReceiptStatus(
  code: string,
  pin: string,
  lang: BotLang
): Promise<StatusResult> {
  const id = lang === "id";
  const sb = getServiceClient();
  if (!sb) {
    return {
      ok: false,
      message: id
        ? "Cek status sedang belum aktif. Silakan chat WhatsApp, kami bantu cekkan."
        : "Status checking is not active yet. Please chat on WhatsApp and we will check for you.",
    };
  }
  const parsed = parseBotCode(code);
  if (!parsed || (parsed.kind && parsed.kind !== "receipt")) {
    return {
      ok: false,
      message: id
        ? "Kode tanda terima belum terbaca. Tempel kode berawalan tt_ atau tautan tanda terima dari pesan WhatsApp kami."
        : "That receipt code was not recognized. Paste the tt_ code or the receipt link from our WhatsApp message.",
    };
  }
  const { data } = await sb
    .from("receipts")
    .select(
      "no, item_name, status, estimated_done, estimate_history, share_enabled, sign_pin"
    )
    .eq("share_token", parsed.token)
    .maybeSingle();
  if (!data || !data.share_enabled) {
    return {
      ok: false,
      message: id
        ? "Tanda terima tidak ditemukan. Periksa lagi kodenya, atau buka tautan dari pesan WhatsApp kami."
        : "Receipt not found. Please check the code, or open the link from our WhatsApp message.",
    };
  }
  if (!data.sign_pin || pin.trim() !== data.sign_pin) {
    return {
      ok: false,
      message: id
        ? "PIN tidak cocok. Periksa PIN 6 angka dari pesan WhatsApp kami."
        : "The PIN does not match. Please check the 6-digit PIN from our WhatsApp message.",
    };
  }
  const history = normalizeEstimateHistory(data.estimate_history);
  const latest = history[history.length - 1];
  const lines = id
    ? [
        `Tanda Terima ${receiptNoLabel(data.no)}`,
        `Barang: ${String(data.item_name || "-")}`,
        `Status: ${STATUS_LABEL[data.status] || data.status}`,
        `Estimasi selesai: ${
          data.estimated_done ? formatDateId(data.estimated_done) : "belum ditentukan"
        }`,
      ]
    : [
        `Receipt ${receiptNoLabel(data.no)}`,
        `Item: ${String(data.item_name || "-")}`,
        `Status: ${STATUS_LABEL[data.status] || data.status}`,
        `Estimated done: ${
          data.estimated_done ? formatDateId(data.estimated_done) : "not set yet"
        }`,
      ];
  if (latest) {
    lines.push(
      id
        ? `Berita terakhir: ${latest.reason}${latest.note ? ` — ${latest.note}` : ""}`
        : `Latest update: ${latest.reason}${latest.note ? ` — ${latest.note}` : ""}`
    );
  }
  return { ok: true, text: lines.join("\n") };
}

import {
  BOT_CONFIG_KEY,
  DEFAULT_BOT_CONFIG,
  normalizeBotConfig,
  type BotConfig,
} from "./config";

// Cache singkat supaya tiap pesan tidak selalu membaca database;
// perubahan Pengaturan Bot berlaku paling lambat 30 detik.
let configCache: { at: number; config: BotConfig } | null = null;

/** Baca Pengaturan Bot buatan Diyan dari app_settings. */
export async function loadBotConfig(): Promise<BotConfig> {
  if (configCache && Date.now() - configCache.at < 30_000)
    return configCache.config;
  const sb = getServiceClient();
  let config = { ...DEFAULT_BOT_CONFIG };
  if (sb) {
    try {
      const { data } = await sb
        .from("app_settings")
        .select("value")
        .eq("key", BOT_CONFIG_KEY)
        .maybeSingle();
      if (data?.value) config = normalizeBotConfig(data.value);
    } catch {
      // Database belum siap: bot tetap jalan dengan bawaan.
    }
  }
  configCache = { at: Date.now(), config };
  return config;
}
