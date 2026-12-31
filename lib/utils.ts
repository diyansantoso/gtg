import type { Invoice, InvoiceItem, InvoiceStatus, Payment, RabDocument, RabItem } from "./types";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}
/** PIN tanda tangan 6 angka untuk dokumen baru (mode demo). */
export function randomPin(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const n = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  return String(100000 + (n % 900000));
}
export function randomToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
export function formatDateId(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso.length <= 10 ? iso + "T00:00:00" : iso);
  if (isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}
/** "13 Desember 2026 pukul 20.15 WITA" dari timestamp ISO. */
export function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} pukul ${p(d.getHours())}.${p(d.getMinutes())}`;
}
export const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export function dayNameId(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return isNaN(d.getTime()) ? "" : HARI_ID[d.getDay()];
}
export function formatDateLongId(iso: string | null | undefined): string {
  if (!iso) return "-";
  return `${dayNameId(iso.slice(0, 10))}, ${formatDateId(iso.slice(0, 10))}`;
}
export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (!minutes) return "";
  if (minutes === 240) return "Setengah hari";
  if (minutes === 480) return "Sehari penuh";
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} jam ${rest} menit` : `${hours} jam`;
}
export function formatRp(n: number): string {
  return "Rp" + Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
/** Format ringkas untuk sumbu grafik: Rp500 rb, Rp1,2 jt, Rp3,4 M. */
export function formatRpSingkat(n: number): string {
  const v = Math.abs(n || 0);
  const trim = (x: number) => x.toFixed(1).replace(/\.0$/, "").replace(".", ",");
  if (v >= 1e9) return `Rp${trim(n / 1e9)} M`;
  if (v >= 1e6) return `Rp${trim(n / 1e6)} jt`;
  if (v >= 1e3) return `Rp${trim(n / 1e3)} rb`;
  return formatRp(n);
}
export const BULAN_SINGKAT = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
export function parseNum(v: string): number {
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  return isNaN(n) ? 0 : n;
}
/**
 * Urutkan item dokumen secara stabil: sort_order positif lebih dulu,
 * item lama tanpa sort_order mengikuti created_at lalu urutan asal.
 * Array asal tidak diubah.
 */
export function sortDocumentItems<T extends { sort_order?: number | null; created_at?: string }>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ao = Number(a.item.sort_order || 0);
      const bo = Number(b.item.sort_order || 0);
      if (ao > 0 && bo > 0 && ao !== bo) return ao - bo;
      if (ao > 0 && bo <= 0) return -1;
      if (ao <= 0 && bo > 0) return 1;
      const at = a.item.created_at || "";
      const bt = b.item.created_at || "";
      if (at && bt && at !== bt) return at.localeCompare(bt);
      return a.index - b.index;
    })
    .map(({ item }) => item);
}
export function invoiceNoLabel(no: number): string {
  return "INV/" + String(no).padStart(5, "0");
}
export function itemsTotal(items: InvoiceItem[]): number {
  return items.reduce((s, i) => s + Math.round(i.qty * i.unit_price), 0);
}
export function invoiceTotal(inv: Invoice, items: InvoiceItem[]): number {
  return Math.max(itemsTotal(items) - (inv.discount || 0), 0);
}
/** True bila baris kas ini pengembalian uang (refund). */
export function isRefund(p: Payment): boolean {
  return p.kind === "refund";
}
/**
 * Nilai kas bertanda dari satu baris pembayaran: pembayaran positif,
 * refund negatif, yang dibatalkan nol. Semua hitungan uang masuk
 * (Beranda, Laporan, kas, sisa invoice) memakai ini agar refund
 * selalu mengurangi dan pembayaran batal tidak pernah dihitung.
 */
export function cashAmount(p: Payment): number {
  if (p.voided_at) return 0;
  return isRefund(p) ? -p.amount : p.amount;
}
/** Total terbayar bersih satu invoice: pembayaran dikurangi refund. */
export function paidTotal(payments: Payment[]): number {
  return payments.reduce((s, p) => s + cashAmount(p), 0);
}
export function deriveStatus(inv: Invoice, items: InvoiceItem[], payments: Payment[]): InvoiceStatus {
  if (inv.status === "batal") return "batal";
  const total = invoiceTotal(inv, items);
  const paid = paidTotal(payments);
  // paid >= total juga mencakup kelebihan bayar setelah invoice diedit
  // (total baru lebih kecil dari yang sudah dibayar, termasuk total Rp0).
  if (paid > 0 && paid >= total) return "lunas";
  if (paid > 0) return "dp";
  return "belum_lunas";
}
export const STATUS_LABEL: Record<string, string> = {
  selesai: "Selesai", proses: "Proses", menunggu: "Menunggu",
  lunas: "Lunas", dp: "DP", belum_lunas: "Belum Lunas", batal: "Batal", terjadwal: "Terjadwal",
  draft: "Draft", terkirim: "Terkirim", disetujui: "Disetujui",
  diterima: "Diterima", siap_diambil: "Siap Diambil/Diantar", sudah_diambil: "Sudah Diambil",
  booking: "Booking Masuk", survey: "Survey", rab_dibuat: "RAB Dibuat",
  menunggu_persetujuan_rab: "Menunggu Persetujuan RAB", rab_disetujui: "RAB Disetujui",
  berangkat: "Berangkat", dikerjakan_lokasi: "Dikerjakan di Lokasi",
  barang_workshop: "Barang di Workshop", siap_diantar: "Siap Diantar",
  kunjungan_lagi: "Kunjungan Lagi", ditunda: "Ditunda", invoice_dibuat: "Invoice Dibuat",
};
export function rabNoLabel(no: number): string {
  return "RAB/" + String(no).padStart(5, "0");
}
export function receiptNoLabel(no: number): string {
  return "TT/" + String(no).padStart(5, "0");
}
export function rabTotals(rab: Pick<RabDocument, "discount" | "tax_percent">, items: RabItem[]) {
  const subtotal = items.reduce((s, i) => s + Math.round(i.volume * i.unit_price), 0);
  const afterDiscount = Math.max(subtotal - (rab.discount || 0), 0);
  const tax = Math.round(afterDiscount * (rab.tax_percent || 0) / 100);
  return { subtotal, tax, total: afterDiscount + tax };
}
/** Terbilang rupiah sederhana untuk dokumen RAB/invoice. */
export function terbilang(n: number): string {
  const kata = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
  const sebut = (x: number): string => {
    if (x < 12) return kata[x];
    if (x < 20) return sebut(x - 10) + " belas";
    if (x < 100) return sebut(Math.floor(x / 10)) + " puluh" + (x % 10 ? " " + sebut(x % 10) : "");
    if (x < 200) return "seratus" + (x % 100 ? " " + sebut(x % 100) : "");
    if (x < 1000) return sebut(Math.floor(x / 100)) + " ratus" + (x % 100 ? " " + sebut(x % 100) : "");
    if (x < 2000) return "seribu" + (x % 1000 ? " " + sebut(x % 1000) : "");
    if (x < 1e6) return sebut(Math.floor(x / 1000)) + " ribu" + (x % 1000 ? " " + sebut(x % 1000) : "");
    if (x < 1e9) return sebut(Math.floor(x / 1e6)) + " juta" + (x % 1e6 ? " " + sebut(x % 1e6) : "");
    if (x < 1e12) return sebut(Math.floor(x / 1e9)) + " miliar" + (x % 1e9 ? " " + sebut(x % 1e9) : "");
    return sebut(Math.floor(x / 1e12)) + " triliun" + (x % 1e12 ? " " + sebut(x % 1e12) : "");
  };
  const v = Math.round(Math.abs(n || 0));
  if (v === 0) return "nol rupiah";
  const teks = sebut(v).replace(/\s+/g, " ").trim();
  return teks.charAt(0).toUpperCase() + teks.slice(1) + " rupiah";
}
/** Redaksi garansi bersyarat: tidak ada janji garansi global.
 * Garansi hanya berlaku bila tertulis per item. */
export const WARRANTY_TERMS =
  "Garansi berlaku sesuai ketentuan masing-masing barang dan jasa. Barang mengikuti garansi distributor/resmi, sedangkan jasa mengikuti ketentuan yang disepakati sebelum pengerjaan.";

/**
 * Kalimat ketentuan transfer invoice dari Pengaturan > Pembayaran.
 * Rekening tetap dari pengaturan (bank_name/bank_account/bank_holder,
 * cadangan bank_info lama); label lama seperti "Transfer :" dan
 * pemisah "·" dibersihkan agar tidak tampil dobel di dokumen.
 */
/**
 * Pecah info transfer lama satu baris (bank_info) menjadi tiga
 * kolom Pengaturan > Pembayaran, mis.
 * "Transfer : CIMB 704445217500 a.n. Diyan Santoso."
 * -> { bankName: "CIMB Niaga", bankAccount: "704445217500",
 *      bankHolder: "Diyan Santoso" }.
 * Dipakai untuk prefill form bila kolom baru masih kosong agar
 * nilai lama bisa langsung diedit, bukan tampil placeholder.
 */
export function parseLegacyBankInfo(legacy?: string | null): {
  bankName: string; bankAccount: string; bankHolder: string;
} {
  const text = (legacy || "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/\s*·\s*/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(pembayaran\s+)?(melalui\s+)?transfer(\s+ke)?\s*[:·\-–—]?\s*/i, "")
    .replace(/^[·\-–—:]\s*/, "")
    .trim();
  if (!text) return { bankName: "", bankAccount: "", bankHolder: "" };
  const holderMatch = text.match(/\ba\.?\s?n\.?\s+(.+?)\.?$/i);
  const bankHolder = holderMatch ? holderMatch[1].trim().replace(/\.$/, "") : "";
  const beforeHolder = (holderMatch ? text.slice(0, holderMatch.index) : text).trim();
  const accountMatch = beforeHolder.match(/(\d[\d\s-]{4,}\d)\s*$/);
  const bankAccount = accountMatch ? accountMatch[1].replace(/[\s-]/g, "") : "";
  let bankName = (accountMatch ? beforeHolder.slice(0, accountMatch.index) : beforeHolder)
    .trim()
    .replace(/^bank\s+/i, "")
    .replace(/[:·\-–—]+$/, "")
    .trim();
  if (/^cimb$/i.test(bankName)) bankName = "CIMB Niaga";
  return { bankName, bankAccount, bankHolder };
}

export function paymentTransferTerm(info: {
  bankName?: string | null; bankAccount?: string | null;
  bankHolder?: string | null; legacy?: string | null;
}): string | null {
  const clean = (v?: string | null) => (v || "")
    .replace(/\s+/g, " ")
    .replace(/^(pembayaran\s+)?(melalui\s+)?transfer(\s+ke)?\s*[:·\-–—]?\s*/i, "")
    .replace(/^[·\-–—:]\s*/, "")
    .trim();
  let bank = clean(info.bankName);
  const account = clean(info.bankAccount);
  const holder = clean(info.bankHolder).replace(/^a\.?\s?n\.?\s*/i, "");
  let detail = "";
  if (bank || account) {
    if (/^cimb$/i.test(bank)) bank = "CIMB Niaga";
    if (bank && !/^bank\b/i.test(bank)) bank = `Bank ${bank}`;
    detail = [bank, account, holder ? `a.n. ${holder}` : ""].filter(Boolean).join(" ");
  } else {
    detail = clean((info.legacy || "").replace(/\s*\n\s*/g, " "))
      .replace(/\s*·\s*/g, " ")
      .replace(/^cimb\b/i, "Bank CIMB Niaga")
      .replace(/^(?!bank\b)([A-Za-z][A-Za-z ]*?)\s+(\d{6,})/, "Bank $1 $2")
      .trim();
  }
  if (!detail) return null;
  return `Pembayaran melalui transfer ke ${detail.replace(/\.$/, "")}. Mohon konfirmasi bukti transfer melalui WhatsApp.`;
}

/** Pisahkan kalimat garansi dari detail katalog lama, mis.
 * "SSD SATA 256GB. Garansi distributor 1 tahun." ->
 * detail "SSD SATA 256GB." + warranty "Garansi distributor 1 tahun".
 * Bila field garansi katalog sudah ada, field itu yang dipakai. */
export function splitWarranty(
  detail: string | null | undefined,
  warranty?: string | null
): { detail: string | null; warranty: string | null } {
  const w = (warranty || "").trim();
  const text = (detail || "").trim();
  if (!text) return { detail: null, warranty: w || null };
  const sentences = text.split(/(?<=\.)\s+/).map((x) => x.trim()).filter(Boolean);
  const idx = sentences.findIndex((x) => /garansi/i.test(x));
  if (idx === -1) return { detail: text, warranty: w || null };
  const found = sentences[idx].replace(/\.+$/, "").trim();
  const rest = sentences.filter((_, i) => i !== idx).join(" ").trim();
  return { detail: rest || null, warranty: w || found || null };
}

/**
 * Nomor telepon/WA Indonesia untuk dokumen: dipisah strip per
 * 4 angka agar gampang dibaca, mis. 085175260969 -> 0851-7526-0969.
 * Awalan +62/62 ditampilkan dalam format lokal 08....
 * Nomor yang bukan pola Indonesia dikembalikan apa adanya.
 */
export function formatPhoneId(raw: string | null | undefined): string {
  const text = String(raw || "").trim();
  let digits = text.replace(/[^\d]/g, "");
  if (digits.startsWith("62") && digits.length >= 11) digits = "0" + digits.slice(2);
  if (!/^0\d{9,12}$/.test(digits)) return text;
  return digits.replace(/(\d{4})(?=\d)/g, "$1-");
}
export function waNumber(raw: string | null | undefined): string {
  let n = String(raw || "").replace(/[^\d]/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  return n;
}
export function downloadCsv(filename: string, rows: string[][]): void {
  const esc = (c: string) => `"${String(c).replace(/"/g, '""')}"`;
  const blob = new Blob(["\ufeff" + rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
