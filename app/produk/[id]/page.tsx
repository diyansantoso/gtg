"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Pencil } from "lucide-react";
import { Shell } from "../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, Modal, PageTitle, StatusBadge } from "../../../components/ui";
import { ProductForm } from "../../../components/ProductForm";
import { invoiceSummary, useStore } from "../../../lib/store";
import { formatDateId, formatRp, invoiceNoLabel } from "../../../lib/utils";

export default function ProdukDetailPage() {
  const { db } = useStore();
  const params = useParams();
  const [editing, setEditing] = useState(false);
  const product = db.products.find((p) => p.id === String(params.id || ""));
  if (!product) return <Shell><PageTitle title="Produk tidak ditemukan" /><Card><Empty text="Data produk ini tidak ada." /></Card></Shell>;

  const sales = db.items.filter((i) => i.product_id === product.id)
    .map((item) => ({ item, inv: db.invoices.find((i) => i.id === item.invoice_id) }))
    .filter((x) => x.inv);
  const margin = product.cost_price != null ? product.sell_price - product.cost_price : null;

  return (
    <Shell>
      <PageTitle title={product.name} subtitle={`${product.sku || "-"} · ${product.category} · ${product.is_active ? "Aktif" : "Nonaktif"}`}
        action={<Btn variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit Produk</Btn>} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Detail Produk" />
          <CardBody className="space-y-2 text-sm">
            <p className="flex justify-between"><span className="text-slate-500">Harga jual</span><b className="text-navy-700">{formatRp(product.sell_price)} /{product.unit}</b></p>
            <p className="flex justify-between"><span className="text-slate-500">Harga modal</span><b>{product.cost_price != null ? formatRp(product.cost_price) : "-"}</b></p>
            <p className="flex justify-between"><span className="text-slate-500">Margin per {product.unit}</span><b className={margin != null && margin < 0 ? "text-red-600" : "text-emerald-600"}>{margin != null ? formatRp(margin) : "-"}</b></p>
            <p className="flex justify-between"><span className="text-slate-500">Stok</span>
              <b className={product.track_stock && product.stock <= product.min_stock ? "text-red-600" : ""}>
                {product.track_stock ? `${product.stock} ${product.unit} (minimum ${product.min_stock})` : "Tidak dilacak"}
              </b></p>
            {product.description && <p className="border-t border-slate-100 pt-3 leading-relaxed text-slate-600">{product.description}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Riwayat Penjualan" subtitle={`${sales.length} kali masuk invoice`} />
          <CardBody className="space-y-3">
            {sales.map(({ item, inv }) => inv && (
              <Link key={item.id} href={`/invoice/detail/${inv.id}`} className="flex items-start justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                <div>
                  <p className="font-mono font-bold text-navy-700">{invoiceNoLabel(inv.no)}</p>
                  <p className="text-xs text-slate-500">{formatDateId(inv.issue_date)} · qty {item.qty} × {formatRp(item.unit_price)}</p>
                </div>
                <div className="text-right">
                  <StatusBadge status={invoiceSummary(db, inv).status} />
                  <p className="mt-1 text-sm font-bold text-navy-700">{formatRp(item.subtotal)}</p>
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
