/**
 * Pengaturan bot chat GTG yang bisa diedit Diyan sendiri dari
 * it.gtg.my.id menu Bot AI (halaman tersendiri, bukan menu
 * Pengaturan umum), tanpa mengubah kode.
 *
 * Disimpan sebagai JSON di app_settings kunci "bot_config" (tabel yang
 * sudah ada; tulis hanya admin, bot server membaca lewat service_role).
 * Bila kosong/rusak, bot memakai teks bawaan di lib/bot/engine.ts.
 */

export interface BotCustomQa {
  /** Pertanyaan yang tampil sebagai tombol di menu utama chat. */
  question: string;
  /** Kata kunci pemicu, pisah koma. Contoh: "jemput, antar, pickup". */
  keywords: string;
  /** Jawaban Bahasa Indonesia. */
  answerId: string;
  /** Jawaban Bahasa Inggris; kosong = pakai jawaban Indonesia. */
  answerEn: string;
}

export interface BotConfig {
  /** Sapaan/menu utama. Kosong = bawaan. */
  greetingId: string;
  greetingEn: string;
  /** Isi menu FAQ. Kosong = bawaan. */
  faqId: string;
  faqEn: string;
  /** Jawaban bila bot tidak paham dan AI mati/gagal. Kosong = bawaan. */
  unknownId: string;
  unknownEn: string;
  /** Saklar model AI pertanyaan bebas (tetap butuh env BOT_AI_*). */
  aiEnabled: boolean;
  /**
   * Persona model AI buatan Diyan sendiri: siapa bot ini, gaya
   * bahasa, dan batasan tambahan. Kosong = persona bawaan.
   * Persona tidak bisa menimpa fakta resmi dan aturan keras di
   * lib/bot/ai.ts (harga, garansi, larangan mengarang, dll).
   */
  aiPersona: string;
  /** Pertanyaan & respon buatan Diyan sendiri. */
  customQa: BotCustomQa[];
}

export const BOT_CONFIG_KEY = "bot_config";
export const BOT_CUSTOM_QA_MAX = 30;

export const DEFAULT_BOT_CONFIG: BotConfig = {
  greetingId: "",
  greetingEn: "",
  faqId: "",
  faqEn: "",
  unknownId: "",
  unknownEn: "",
  aiEnabled: true,
  aiPersona: "",
  customQa: [],
};

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Rapikan JSON pengaturan dari database/form; yang rusak dibuang. */
export function normalizeBotConfig(raw: unknown): BotConfig {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return { ...DEFAULT_BOT_CONFIG };
    }
  }
  if (!value || typeof value !== "object") return { ...DEFAULT_BOT_CONFIG };
  const v = value as Record<string, unknown>;
  const customQa = Array.isArray(v.customQa)
    ? v.customQa
        .slice(0, BOT_CUSTOM_QA_MAX)
        .map((item) => {
          const q = (item || {}) as Record<string, unknown>;
          return {
            question: text(q.question, 80),
            keywords: text(q.keywords, 200),
            answerId: text(q.answerId, 1200),
            answerEn: text(q.answerEn, 1200),
          };
        })
        .filter((q) => q.question && (q.answerId || q.answerEn))
    : [];
  return {
    greetingId: text(v.greetingId, 600),
    greetingEn: text(v.greetingEn, 600),
    faqId: text(v.faqId, 2000),
    faqEn: text(v.faqEn, 2000),
    unknownId: text(v.unknownId, 600),
    unknownEn: text(v.unknownEn, 600),
    aiEnabled: v.aiEnabled !== false,
    aiPersona: text(v.aiPersona, 1500),
    customQa,
  };
}
