import type { Payment } from "./types";
import { cashAmount, isRefund } from "./utils";

/**
 * Hitungan halaman kas Pembayaran (Tahap C).
 *
 * Definisi yang dipakai di seluruh aplikasi:
 * - Kas periode = semua baris tidak dibatalkan pada tanggal
 *   paid_at periode itu: pembayaran invoice + DP belum
 *   teralokasi - refund. DP dihitung saat uang diterima, bukan
 *   saat ditempel ke invoice, karena uangnya sudah di tangan.
 * - Rekonsiliasi memecah kas menjadi tiga angka pembanding itu
 *   supaya totalnya bisa dicocokkan dengan jumlah pembayaran
 *   invoice: kas = pembayaran invoice + DP belum teralokasi
 *   - refund. Bila DP belum teralokasi nol, kas persis sama
 *   dengan pembayaran invoice dikurangi refund.
 * - Pembayaran yang dibatalkan (void) tidak masuk hitungan
 *   mana pun, hanya tampil sebagai riwayat audit.
 */

export interface CashSummary {
  /** Kas bersih periode (pembayaran + DP - refund). */
  kas: number;
  /** Pembayaran yang sudah menempel ke invoice. */
  pembayaranInvoice: number;
  /** DP diterima tetapi belum ditempel ke invoice. */
  dpBelumTeralokasi: number;
  /** Total pengembalian (angka positif). */
  refund: number;
  /** Jumlah baris pembayaran/DP tidak dibatalkan. */
  jumlahMasuk: number;
  /** Jumlah baris refund tidak dibatalkan. */
  jumlahRefund: number;
  /** Rincian kas bersih per metode pembayaran. */
  perMetode: Array<{ method: string; total: number; jumlah: number }>;
  /** Rincian kas bersih per petugas pencatat (created_by). */
  perPetugas: Array<{ createdBy: string | null; total: number; jumlah: number }>;
  /** Belum diverifikasi admin (baris tidak dibatalkan). */
  belumVerifikasi: number;
  /** Sudah diverifikasi admin. */
  terverifikasi: number;
}

const METODE_URUT = ["Tunai", "Transfer", "QRIS", "Lainnya"];

/** Baris kas aktif (tidak dibatalkan) dalam rentang tanggal inklusif. */
export function cashRowsInRange(payments: Payment[], start: string, end: string): Payment[] {
  return payments.filter((p) => {
    if (p.voided_at) return false;
    const d = String(p.paid_at || "").slice(0, 10);
    return d >= start && d <= end;
  });
}

export function summarizeCash(rows: Payment[]): CashSummary {
  let pembayaranInvoice = 0;
  let dpBelumTeralokasi = 0;
  let refund = 0;
  let jumlahMasuk = 0;
  let jumlahRefund = 0;
  let belumVerifikasi = 0;
  let terverifikasi = 0;
  const metode = new Map<string, { total: number; jumlah: number }>();
  const petugas = new Map<string | null, { total: number; jumlah: number }>();

  for (const p of rows) {
    if (p.voided_at) continue;
    const nilai = cashAmount(p);
    if (isRefund(p)) {
      refund += p.amount;
      jumlahRefund += 1;
    } else if (p.invoice_id) {
      pembayaranInvoice += p.amount;
      jumlahMasuk += 1;
    } else {
      dpBelumTeralokasi += p.amount;
      jumlahMasuk += 1;
    }
    if (p.verified_at) terverifikasi += 1;
    else belumVerifikasi += 1;

    const m = METODE_URUT.includes(p.method) ? p.method : "Lainnya";
    const mm = metode.get(m) || { total: 0, jumlah: 0 };
    mm.total += nilai;
    mm.jumlah += 1;
    metode.set(m, mm);

    const key = p.created_by || null;
    const pp = petugas.get(key) || { total: 0, jumlah: 0 };
    pp.total += nilai;
    pp.jumlah += 1;
    petugas.set(key, pp);
  }

  return {
    kas: pembayaranInvoice + dpBelumTeralokasi - refund,
    pembayaranInvoice,
    dpBelumTeralokasi,
    refund,
    jumlahMasuk,
    jumlahRefund,
    perMetode: METODE_URUT.map((method) => ({
      method,
      total: metode.get(method)?.total || 0,
      jumlah: metode.get(method)?.jumlah || 0,
    })),
    perPetugas: Array.from(petugas.entries())
      .map(([createdBy, v]) => ({ createdBy, total: v.total, jumlah: v.jumlah }))
      .sort((a, b) => b.total - a.total),
    belumVerifikasi,
    terverifikasi,
  };
}

/**
 * Sisa DP yang masih bisa ditempel/refund: jumlah DP dikurangi
 * refund aktif yang menunjuk DP ini. DP yang sudah ditempel ke
 * invoice bukan lagi DP belum teralokasi.
 */
export function unallocatedRemaining(dp: Payment, payments: Payment[]): number {
  const dikembalikan = payments
    .filter((p) => isRefund(p) && !p.voided_at && p.refund_of === dp.id)
    .reduce((s, p) => s + p.amount, 0);
  return Math.max(dp.amount - dikembalikan, 0);
}

/** Total refund aktif atas satu pembayaran (batas refund berikutnya). */
export function refundedTotal(payment: Payment, payments: Payment[]): number {
  return payments
    .filter((p) => isRefund(p) && !p.voided_at && p.refund_of === payment.id)
    .reduce((s, p) => s + p.amount, 0);
}
