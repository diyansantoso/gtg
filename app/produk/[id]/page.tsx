"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Shell } from "../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Modal, PageTitle, StatusBadge } from "../../../components/ui";
import { ProductForm } from "../../../components/ProductForm";
import { invoiceSummary, useStore } from "../../../lib/store";
import { formatDateId, formatRp, invoiceNoLabel } from "../../../lib/utils";

export default function ProdukDetailPage() {
  const { db, deleteProduct } = useStore();
  const params = useParams();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const product = db.products.find((p) => p.id === String(params.id || ""));
  if (!product) return <Shell><PageTitle title="Produk tidak ditemukan" /><Card><Empty text="Data produk ini tidak ada." /></Card></Shell>;

  const sales = db.items.filter((i) => i.product_id === product.id)
    .map((item) => ({ item, inv: db.invoices.find((i) => i.id === item.invoice_id) }))
    .filter((x) => x.inv);
  const margin = product.cost_price != null ? product.sell_price - product.cost_price : null;

  async function remove() {
    const stockNote = product!.track_stock && product!.stock > 0 ? ` Stok tercatat ${product!.stock} ${product!.unit} ikut terhapus.` : "";
    if (!confirm(`Hapus produk "${product!.name}" permanen?${stockNote} Invoice/RAB lama tetap utuh karena nama dan harga item tersimpan di dokumen.`)) return;
    setError("");
    const res = await deleteProduct(product!.id);
    if (res.ok) router.push("/produk-jasa?tab=produk");
    else setError(res.error || "Gagal menghapus produk.");
  }

  return (
    <Shell>
      <PageTitle title={product.name} subtitle={`${product.sku || "-"} · ${product.category} · ${product.is_active ? "Aktif" : "Nonaktif"}`}
        action={(
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap [&>*]:w-full sm:[&>*]:w-auto [&>*]:justify-center">
            <Btn variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit Produk</Btn>
            <Btn variant="outline" onClick={() => void remove()} className="!border-red-200 !text-red-600 hover:!bg-red-50 dark:!border-red-900 dark:!text-red-400 dark:hover:!bg-red-950/40"><Trash2 className="h-4 w-4" /> Hapus</Btn>
          </div>
        )} />
      {error && <div className="mb-4"><ErrorBox text={error} /></div>}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="Detail Produk" />
          <CardBody className="space-y-2 text-sm">
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-slate-500 dark:text-slate-400">Harga jual</span><b className="shrink-0 whitespace-nowrap text-right text-navy-700 dark:text-slate-50">{formatRp(product.sell_price)} /{product.unit}</b></p>
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-slate-500 dark:text-slate-400">Harga modal</span><b className="shrink-0 whitespace-nowrap text-right">{product.cost_price != null ? formatRp(product.cost_price) : "-"}</b></p>
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-slate-500 dark:text-slate-400">Margin per {product.unit}</span><b className={`shrink-0 whitespace-nowrap text-right ${margin != null && margin < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>{margin != null ? formatRp(margin) : "-"}</b></p>
            <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-slate-500 dark:text-slate-400">Stok</span>
              <b className={`shrink-0 text-right ${product.track_stock && product.stock <= product.min_stock ? "text-red-600 dark:text-red-400" : ""}`}>
                {product.track_stock ? `${product.stock} ${product.unit} (minimum ${product.min_stock})` : "Tidak dilacak"}
              </b></p>
            {product.description && <p className="border-t border-slate-100 dark:border-slate-800 pt-3 leading-relaxed text-slate-600 dark:text-slate-300">{product.description}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Riwayat Penjualan" subtitle={`${sales.length} kali masuk invoice`} />
          <CardBody className="space-y-3">
            {sales.map(({ item, inv }) => inv && (
              <Link key={item.id} href={`/invoice/detail/${inv.id}`} className="block min-w-0 border-b border-slate-50 dark:border-slate-800/70 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-mono font-bold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                  <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(item.subtotal)}</p>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateId(inv.issue_date)} · qty {item.qty} × {formatRp(item.unit_price)}</p>
                  <StatusBadge status={invoiceSummary(db, inv).status} />
                </div>
              </Link>
            ))}
            {sales.length === 0 && <Empty text="Produk ini belum pernah terjual." />}
          </CardBody>
        </Card>
      </div>
      {editing && (
        <Modal title="Edit Produk" onClose={() => setEditing(false)}>
          <ProductForm initial={product} onClose={() => setEditing(false)} />
        </Modal>
      )}
    </Shell>
  );
}
