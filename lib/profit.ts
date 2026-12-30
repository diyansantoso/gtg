import type { InvoiceItem } from "./types";

/**
 * Keuntungan nyata per item invoice (INTERNAL admin).
 * GTG tidak stok: modal dicatat per item transaksi karena harga beli
 * tiap penjualan bisa berbeda. Modal tidak pernah tampil ke pelanggan.
 */
export type InvoiceItemKind = "produk" | "jasa";

export function itemKind(i: Pick<InvoiceItem, "product_id" | "item_kind">): InvoiceItemKind {
  if (i.item_kind === "produk" || i.item_kind === "jasa") return i.item_kind;
  return i.product_id ? "produk" : "jasa";
}

/** Modal diketahui? Jasa tanpa modal dianggap 0; produk tanpa modal = belum diisi. */
export function costKnown(i: Pick<InvoiceItem, "product_id" | "item_kind" | "cost_price">): boolean {
  return i.cost_price != null || itemKind(i) === "jasa";
}

/** Keuntungan item = (harga jual - modal) x qty. null bila modal produk belum diisi. */
export function itemProfit(
  i: Pick<InvoiceItem, "product_id" | "item_kind" | "cost_price" | "qty" | "unit_price">
): number | null {
  if (!costKnown(i)) return null;
  return Math.round((i.unit_price - (i.cost_price ?? 0)) * i.qty);
}

export interface ProfitSummary {
  /** Total keuntungan item yang modalnya diketahui. */
  profit: number;
  profitProduk: number;
  profitJasa: number;
  /** Total modal item yang diketahui. */
  modal: number;
  /** Nilai jual item yang modalnya diketahui. */
  nilaiJualDiketahui: number;
  /** Item produk yang modalnya belum diisi (keuntungan belum bisa dihitung). */
  itemModalBelumDiisi: number;
  nilaiModalBelumDiisi: number;
}

export function summarizeProfit(items: InvoiceItem[]): ProfitSummary {
  const out: ProfitSummary = {
    profit: 0, profitProduk: 0, profitJasa: 0, modal: 0,
    nilaiJualDiketahui: 0, itemModalBelumDiisi: 0, nilaiModalBelumDiisi: 0,
  };
  for (const i of items) {
    const p = itemProfit(i);
    if (p == null) {
      out.itemModalBelumDiisi += 1;
      out.nilaiModalBelumDiisi += Math.round(i.qty * i.unit_price);
      continue;
    }
    out.profit += p;
    if (itemKind(i) === "produk") out.profitProduk += p; else out.profitJasa += p;
    out.modal += Math.round((i.cost_price ?? 0) * i.qty);
    out.nilaiJualDiketahui += Math.round(i.qty * i.unit_price);
  }
  return out;
}
