/**
 * Mesin bot chat GTG COMPUTER fase 1 (aturan + menu, tanpa model AI).
 *
 * Murni logika: tidak membaca database dan tidak mengubah data apa pun.
 * Penyimpanan booking dan cek status dikerjakan lapisan server
 * (lib/bot/store.ts dan app/api/bot/chat/route.ts).
 *
 * Isi layanan/harga mengikuti website gtg.my.id:
 * harga promo/mulai dari untuk layanan standar, CCTV/WiFi/maintenance
 * setelah pengecekan/survey. Tidak ada harga/testimoni karangan.
 */

import type { BotConfig } from "./config";

export type BotLang = "id" | "en";

export interface BookingDraft {
  name?: string;
  whatsapp?: string;
  service?: string;
  need?: string;
  area?: string;
}

export type BotStep =
  | "menu"
  | "booking_name"
  | "booking_whatsapp"
  | "booking_service"
  | "booking_need"
  | "booking_area"
  | "booking_confirm"
  | "status_code"
  | "status_pin";

export interface BotState {
  step: BotStep;
  draft: BookingDraft;
  /** Kode tanda terima yang sedang dicek (token acak dari tautan pelanggan). */
  statusCode?: string;
}

export interface QuickReply {
  label: string;
  /** Aksi yang dikirim widget saat tombol diketuk. */
  action: string;
}

export interface BotReply {
  text: string;
  quickReplies: QuickReply[];
  state: BotState;
  /** Terisi saat booking lengkap dan pelanggan menekan Kirim Booking. */
  booking?: Required<BookingDraft>;
  /** Terisi saat kode + PIN status lengkap; server yang memeriksa. */
  statusCheck?: { code: string; pin: string };
  /** Tautan WhatsApp siap buka, bila relevan. */
  whatsappUrl?: string;
  /**
   * Terisi hanya bila pertanyaan bebas tidak dikenali aturan dan
   * sedang tidak berada di tengah alur booking/cek status. Server
   * boleh meneruskannya ke model AI (lib/bot/ai.ts); bila model AI
   * belum dikonfigurasi/gagal, teks unknown di atas yang dipakai.
   */
  aiQuestion?: string;
}

export const BUSINESS_WHATSAPP = "6285738127969";

export const SERVICES: Array<{
  id: string;
  idLabel: string;
  enLabel: string;
  idPrice: string;
  enPrice: string;
}> = [
  {
    id: "laptop",
    idLabel: "Servis Laptop/Komputer",
    enLabel: "Laptop/Computer Repair",
    idPrice: "mulai Rp150.000",
    enPrice: "from Rp150,000",
  },
  {
    id: "windows",
    idLabel: "Instal Ulang Windows",
    enLabel: "Windows Reinstall",
    idPrice: "promo Rp150.000",
    enPrice: "promo Rp150,000",
  },
  {
    id: "cctv",
    idLabel: "CCTV",
    enLabel: "CCTV",
    idPrice: "harga setelah survey",
    enPrice: "price after survey",
  },
  {
    id: "wifi",
    idLabel: "WiFi & Jaringan",
    enLabel: "WiFi & Network",
    idPrice: "harga setelah survey",
    enPrice: "price after survey",
  },
  {
    id: "printer",
    idLabel: "Servis Printer",
    enLabel: "Printer Repair",
    idPrice: "mulai Rp100.000",
    enPrice: "from Rp100,000",
  },
  {
    id: "maintenance",
    idLabel: "Maintenance IT Bulanan",
    enLabel: "Monthly IT Maintenance",
    idPrice: "harga setelah survey",
    enPrice: "price after survey",
  },
];

const T = {
  id: {
    hello:
      "Halo, saya asisten GTG COMPUTER. Saya bisa membantu info layanan, booking servis, dan cek status proses servis. Pilih menu di bawah, atau ketik pertanyaan singkat. Ketik menu kapan saja untuk kembali ke menu utama.",
    menu: "Menu utama",
    services: "Layanan",
    prices: "Harga",
    booking: "Booking Servis",
    status: "Cek Status Servis",
    faq: "FAQ",
    whatsapp: "Chat WhatsApp",
    backMenu: "Menu Utama",
    serviceList: "Layanan GTG COMPUTER (Canggu, Denpasar, Badung):",
    priceNote:
      "Harga pasti dikonfirmasi sebelum pengerjaan. CCTV, WiFi, dan maintenance dihitung setelah pengecekan/survey.",
    askName: "Baik, kita buat booking. Nama Anda siapa?",
    askWhatsapp: "Nomor WhatsApp aktif Anda berapa? Contoh 081234567890.",
    badWhatsapp:
      "Nomor WhatsApp-nya belum terbaca. Ketik nomor aktif, contoh 081234567890.",
    askService: "Layanan apa yang dibutuhkan? Pilih tombol di bawah.",
    askNeed: "Ceritakan singkat kebutuhannya. Contoh: laptop lemot dan sering mati sendiri.",
    askArea: "Area/lokasi Anda di mana? Contoh: Canggu, Berawa.",
    confirmTitle: "Periksa booking Anda:",
    confirmSend: "Kirim Booking",
    confirmCancel: "Batal",
    cancelled: "Booking dibatalkan. Silakan pilih menu lain bila perlu.",
    askCode:
      "Untuk cek status, tempel kode atau tautan tanda terima dari pesan WhatsApp kami. Contoh kode diawali tt_.",
    askPin: "Masukkan PIN 6 angka tanda terima Anda.",
    badPin: "PIN harus 6 angka. Coba lagi, atau hubungi kami lewat WhatsApp.",
    unknown:
      "Maaf, saya belum paham. Pilih menu di bawah, atau chat WhatsApp supaya dibantu langsung.",
    faqText:
      "Pertanyaan yang sering ditanya:\n• Area layanan: Canggu, Denpasar, Badung, dan sekitarnya.\n• Teknisi datang ke lokasi; home service gratis sampai 6 km.\n• Garansi jasa 7 hari, garansi barang mengikuti ketentuan tertulis per item.\n• CCTV bisa dipantau dari HP setelah dipasang dan diatur.\n• Harga pasti dikonfirmasi sebelum pengerjaan.",
    waText: "Halo GTG COMPUTER, saya butuh bantuan.",
  },
  en: {
    hello:
      "Hello, I am the GTG COMPUTER assistant. I can help with services, booking a repair, and checking your repair status. Choose a menu below, or type a short question. Type menu anytime to return to the main menu.",
    menu: "Main menu",
    services: "Services",
    prices: "Prices",
    booking: "Book a Service",
    status: "Check Repair Status",
    faq: "FAQ",
    whatsapp: "Chat on WhatsApp",
    backMenu: "Main Menu",
    serviceList: "GTG COMPUTER services (Canggu, Denpasar, Badung):",
    priceNote:
      "The exact price is confirmed before work starts. CCTV, WiFi, and maintenance are priced after a check/survey.",
    askName: "Great, let us make a booking. What is your name?",
    askWhatsapp: "What is your active WhatsApp number? Example 081234567890.",
    badWhatsapp:
      "That WhatsApp number does not look right. Please type an active number, for example 081234567890.",
    askService: "Which service do you need? Choose a button below.",
    askNeed: "Briefly describe the problem. Example: laptop is slow and shuts down by itself.",
    askArea: "Where are you located? Example: Canggu, Berawa.",
    confirmTitle: "Please check your booking:",
    confirmSend: "Send Booking",
    confirmCancel: "Cancel",
    cancelled: "Booking cancelled. Please choose another menu if needed.",
    askCode:
      "To check status, paste the receipt code or link from our WhatsApp message. Codes start with tt_.",
    askPin: "Enter your 6-digit receipt PIN.",
    badPin: "The PIN must be 6 digits. Try again, or contact us on WhatsApp.",
    unknown:
      "Sorry, I did not understand. Choose a menu below, or chat on WhatsApp for direct help.",
    faqText:
      "Frequently asked questions:\n• Service area: Canggu, Denpasar, Badung, and nearby.\n• We come to your place; home service is free within 6 km.\n• 7-day service warranty; parts warranty follows the written terms per item.\n• CCTV can be viewed from your phone after installation and setup.\n• The exact price is confirmed before work starts.",
    waText: "Hello GTG COMPUTER, I need help.",
  },
} as const;

export function waUrl(text: string): string {
  return `https://wa.me/${BUSINESS_WHATSAPP}?text=${encodeURIComponent(text)}`;
}

function menuReplies(lang: BotLang, config?: BotConfig): QuickReply[] {
  const t = T[lang];
  const custom = (config?.customQa || []).slice(0, 6).map((q, i) => ({
    label: q.question,
    action: `qa:${i}`,
  }));
  return [
    ...custom,
    { label: t.services, action: "services" },
    { label: t.prices, action: "prices" },
    { label: t.booking, action: "booking" },
    { label: t.status, action: "status" },
    { label: t.faq, action: "faq" },
    { label: t.whatsapp, action: "whatsapp" },
  ];
}

function serviceReplies(lang: BotLang): QuickReply[] {
  return SERVICES.map((s) => ({
    label: lang === "id" ? s.idLabel : s.enLabel,
    action: `service:${s.id}`,
  }));
}

function serviceText(lang: BotLang): string {
  const t = T[lang];
  const lines = SERVICES.map(
    (s) =>
      `• ${lang === "id" ? s.idLabel : s.enLabel} — ${
        lang === "id" ? s.idPrice : s.enPrice
      }`
  );
  return `${t.serviceList}\n${lines.join("\n")}\n${t.priceNote}`;
}

function clean(value: string, max = 300): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Normalisasi nomor WA Indonesia ke format 62...; null bila tidak masuk akal. */
export function normalizeWhatsapp(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  let number = digits;
  if (number.startsWith("0")) number = `62${number.slice(1)}`;
  if (!/^62\d{8,13}$/.test(number)) return null;
  return number;
}

function faqAnswer(lang: BotLang, message: string): string | null {
  const m = message.toLowerCase();
  const has = (...words: string[]) => words.some((w) => m.includes(w));
  if (has("garansi", "warranty"))
    return lang === "id"
      ? "Garansi jasa 7 hari. Garansi barang/sparepart mengikuti ketentuan tertulis per item pada invoice/RAB Anda."
      : "We offer a 7-day service warranty. Parts warranty follows the written terms per item on your invoice/quotation.";
  if (has("area", "lokasi", "location", "datang", "home service", "panggilan"))
    return lang === "id"
      ? "Kami melayani Canggu, Denpasar, Badung, dan sekitarnya. Teknisi datang ke lokasi, home service gratis sampai 6 km."
      : "We serve Canggu, Denpasar, Badung, and nearby areas. We come to your place, with free home service within 6 km.";
  if (has("cctv", "kamera", "camera"))
    return lang === "id"
      ? "Kami memasang dan servis CCTV untuk villa, rumah, toko, dan kantor, termasuk pengaturan pantau dari HP. Harga setelah survey lokasi."
      : "We install and repair CCTV for villas, homes, shops, and offices, including phone viewing setup. Price is confirmed after a site survey.";
  if (has("wifi", "internet", "jaringan", "network"))
    return lang === "id"
      ? "Kami menangani WiFi dan jaringan villa, kafe, dan kantor, termasuk access point. Harga setelah pengecekan/survey."
      : "We handle WiFi and networks for villas, cafes, and offices, including access points. Price is confirmed after a check/survey.";
  if (has("data", "backup", "hilang", "recovery"))
    return lang === "id"
      ? "Sebaiknya data penting dibackup sebelum servis. Sampaikan kebutuhan data Anda saat booking, teknisi akan konfirmasi dulu sebelum pengerjaan."
      : "Important data should be backed up before service. Mention your data needs when booking, and the technician will confirm before starting.";
  if (has("booking", "pesan", "jadwal", "book"))
    return lang === "id"
      ? "Tekan menu Booking Servis, isi nama, nomor WhatsApp, layanan, kebutuhan, dan area. Kami hubungi untuk konfirmasi jadwal."
      : "Tap Book a Service, fill in your name, WhatsApp number, service, problem, and area. We will contact you to confirm the schedule.";
  if (has("status", "proses", "selesai", "cek"))
    return lang === "id"
      ? "Tekan menu Cek Status Servis, lalu tempel kode/tautan tanda terima dan PIN 6 angka dari pesan WhatsApp kami."
      : "Tap Check Repair Status, then paste your receipt code/link and the 6-digit PIN from our WhatsApp message.";
  if (has("harga", "price", "biaya", "cost", "berapa")) return serviceText(lang);
  if (has("halo", "hello", "hi", "hai", "pagi", "siang", "sore", "malam"))
    return T[lang].hello;
  return null;
}

export interface BotInput {
  message?: string;
  action?: string;
  lang?: BotLang;
  state?: BotState;
  /** Pengaturan buatan Diyan (Pengaturan Bot); kosong = bawaan. */
  config?: BotConfig;
}

/** Satu langkah percakapan. Server menyimpan/mengembalikan state ke widget. */
export function handleBotMessage(input: BotInput): BotReply {
  const lang: BotLang = input.lang === "en" ? "en" : "id";
  const base = T[lang];
  const cfg = input.config;
  // Teks yang bisa diedit Diyan di Pengaturan Bot menimpa bawaan.
  const t = {
    ...base,
    hello: (lang === "id" ? cfg?.greetingId : cfg?.greetingEn) || base.hello,
    faqText: (lang === "id" ? cfg?.faqId : cfg?.faqEn) || base.faqText,
    unknown: (lang === "id" ? cfg?.unknownId : cfg?.unknownEn) || base.unknown,
  };
  const message = clean(input.message || "", 1000);
  const action = clean(input.action || "", 80);
  const state: BotState = input.state?.step
    ? { step: input.state.step, draft: { ...(input.state.draft || {}) }, statusCode: input.state.statusCode }
    : { step: "menu", draft: {} };

  const reply = (
    text: string,
    next: BotState,
    extra: Partial<BotReply> = {}
  ): BotReply => {
    // Setiap jawaban bot selalu diakhiri tombol Menu Utama, termasuk
    // langkah tengah booking/cek status dan jawaban akhir setelah
    // booking terkirim atau status ditampilkan, supaya pelanggan
    // tidak terjebak di satu alur.
    const base = extra.quickReplies || menuReplies(lang, cfg);
    const quickReplies = base.some((q) => q.action === "menu")
      ? base
      : [...base, { label: t.backMenu, action: "menu" }];
    return {
      text,
      state: next,
      ...extra,
      quickReplies,
    };
  };

  // Aksi menu selalu bisa dipakai untuk keluar dari alur mana pun.
  if (action === "menu") return reply(t.hello, { step: "menu", draft: {} });
  // Mengetik menu/kembali juga selalu kembali ke menu utama, dari
  // langkah booking atau cek status mana pun.
  const command = message.toLowerCase().replace(/[.!?]+$/, "").trim();
  if (
    ["menu", "menu utama", "main menu", "kembali", "back", "utama"].includes(
      command
    )
  )
    return reply(t.hello, { step: "menu", draft: {} });
  if (action.startsWith("qa:")) {
    const qa = cfg?.customQa[Number(action.slice(3))];
    if (qa)
      return reply(
        (lang === "en" ? qa.answerEn : qa.answerId) || qa.answerId || qa.answerEn,
        { step: "menu", draft: {} }
      );
  }
  if (action === "services" || action === "prices")
    return reply(serviceText(lang), { step: "menu", draft: {} });
  if (action === "faq") return reply(t.faqText, { step: "menu", draft: {} });
  if (action === "whatsapp")
    return reply(
      lang === "id"
        ? "Silakan lanjut ke WhatsApp, kami bantu langsung."
        : "Please continue on WhatsApp and we will help you directly.",
      { step: "menu", draft: {} },
      { whatsappUrl: waUrl(t.waText) }
    );
  if (action === "booking")
    return reply(t.askName, { step: "booking_name", draft: {} }, { quickReplies: [] });
  if (action === "status")
    return reply(t.askCode, { step: "status_code", draft: {} }, { quickReplies: [] });

  // Pilihan layanan saat booking.
  if (action.startsWith("service:") && state.step === "booking_service") {
    const service = SERVICES.find((s) => s.id === action.slice("service:".length));
    if (service) {
      state.draft.service = lang === "id" ? service.idLabel : service.enLabel;
      return reply(t.askNeed, { ...state, step: "booking_need" }, { quickReplies: [] });
    }
  }
  if (action === "booking_send" && state.step === "booking_confirm") {
    const d = state.draft;
    if (d.name && d.whatsapp && d.service && d.need && d.area) {
      return reply(
        lang === "id" ? "Mengirim booking Anda..." : "Sending your booking...",
        { step: "menu", draft: {} },
        { booking: d as Required<BookingDraft>, quickReplies: [] }
      );
    }
  }
  if (action === "booking_cancel")
    return reply(t.cancelled, { step: "menu", draft: {} });

  // Alur booking langkah demi langkah.
  if (state.step === "booking_name" && message) {
    state.draft.name = clean(message, 80);
    return reply(t.askWhatsapp, { ...state, step: "booking_whatsapp" }, { quickReplies: [] });
  }
  if (state.step === "booking_whatsapp" && message) {
    const number = normalizeWhatsapp(message);
    if (!number)
      return reply(t.badWhatsapp, state, { quickReplies: [] });
    state.draft.whatsapp = number;
    return reply(t.askService, { ...state, step: "booking_service" }, {
      quickReplies: serviceReplies(lang),
    });
  }
  if (state.step === "booking_service" && message) {
    const found = SERVICES.find(
      (s) =>
        message.toLowerCase().includes(s.id) ||
        message.toLowerCase().includes(s.idLabel.toLowerCase()) ||
        message.toLowerCase().includes(s.enLabel.toLowerCase())
    );
    state.draft.service = found
      ? lang === "id"
        ? found.idLabel
        : found.enLabel
      : clean(message, 80);
    return reply(t.askNeed, { ...state, step: "booking_need" }, { quickReplies: [] });
  }
  if (state.step === "booking_need" && message) {
    state.draft.need = clean(message, 500);
    return reply(t.askArea, { ...state, step: "booking_area" }, { quickReplies: [] });
  }
  if (state.step === "booking_area" && message) {
    state.draft.area = clean(message, 120);
    const d = state.draft;
    const summary =
      lang === "id"
        ? `${t.confirmTitle}\nNama: ${d.name}\nWhatsApp: ${d.whatsapp}\nLayanan: ${d.service}\nKebutuhan: ${d.need}\nArea: ${d.area}`
        : `${t.confirmTitle}\nName: ${d.name}\nWhatsApp: ${d.whatsapp}\nService: ${d.service}\nProblem: ${d.need}\nArea: ${d.area}`;
    return reply(summary, { ...state, step: "booking_confirm" }, {
      quickReplies: [
        { label: t.confirmSend, action: "booking_send" },
        { label: t.confirmCancel, action: "booking_cancel" },
      ],
    });
  }

  // Alur cek status: kode acak dulu, lalu PIN.
  if (state.step === "status_code" && message) {
    return reply(t.askPin, { step: "status_pin", draft: {}, statusCode: clean(message, 300) }, {
      quickReplies: [],
    });
  }
  if (state.step === "status_pin" && message) {
    const pin = message.replace(/[^\d]/g, "");
    if (!/^\d{6}$/.test(pin) || !state.statusCode)
      return reply(t.badPin, state, { quickReplies: [] });
    return reply(
      lang === "id" ? "Memeriksa status servis Anda..." : "Checking your repair status...",
      { step: "menu", draft: {} },
      { statusCheck: { code: state.statusCode, pin }, quickReplies: [] }
    );
  }

  // Pertanyaan bebas dijawab aturan FAQ sederhana dulu. Yang tidak
  // dikenali aturan ditandai aiQuestion supaya server bisa mencoba
  // model AI terbatas konteks GTG; menu/booking/status/FAQ di atas
  // tidak pernah lewat model AI.
  if (message) {
    // Pertanyaan/respon buatan Diyan didahulukan dari aturan bawaan.
    const lower = message.toLowerCase();
    const custom = cfg?.customQa.find((q) =>
      q.keywords
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
        .some((k) => lower.includes(k))
    );
    if (custom)
      return reply(
        (lang === "en" ? custom.answerEn : custom.answerId) ||
          custom.answerId ||
          custom.answerEn,
        { step: "menu", draft: {} }
      );
    const answer = faqAnswer(lang, message);
    if (answer) return reply(answer, { step: "menu", draft: {} });
    return reply(t.unknown, { step: "menu", draft: {} }, { aiQuestion: message });
  }
  return reply(t.hello, { step: "menu", draft: {} });
}
