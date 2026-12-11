"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PackageCheck, PackageX, Pencil, Plus, Search } from "lucide-react";
import { Shell } from "../../components/Shell";
import { ProductForm } from "../../components/ProductForm";
import { Btn, Card, CardBody, Empty, ErrorBox, Field, inputCls, Modal, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import type { Product } from "../../lib/types";
import { cx, formatRp, parseNum } from "../../lib/utils";

export default function ProdukPage() {
  const { db, saveProduct } = useStore();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);

  // Filter mengikuti kategori yang benar-benar dipakai produk
  // (termasuk kategori buatan pemilik), urut abjad.
  const categories = useMemo(
    () => Array.from(new Set(db.products.map((p) => p.category.trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, "id")),
    [db.products]);

  const rows = useMemo(() => db.products
    .filter((p) => showInactive || p.is_active)
    .filter((p) => !category || p.category.trim() === category)
    .filter((p) => {
      const q = search.trim().toLowerCase();
      return !q || [p.name, p.sku || "", p.category].join(" ").toLowerCase().includes(q);
    }), [db.products, search, category, showInactive]);

  return (
    <Shell>
      <PageTitle title="Produk" subtitle="Katalog barang & jasa untuk dipilih saat membuat invoice."
        action={<Btn onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Tambah Produk</Btn>} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / kode / kategori produk…" className={`${inputCls} pl-9`} />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} sm:w-44`} aria-label="Filter kategori">
          <option value="">Semua Kategori</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4" />
          Tampilkan nonaktif
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((p) => {
          const low = p.track_stock && p.stock <= p.min_stock;
          return (
            <Card key={p.id} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-card-dark">
              <CardBody>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Link href={`/produk/${p.id}`} className="break-words font-bold leading-snug text-navy-700 dark:text-slate-50 hover:underline">{p.name}</Link>
                    <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">{p.sku || "-"} · {p.category}{!p.is_active ? " · Nonaktif" : ""}</p>
                  </div>
                  <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
                    !p.track_stock ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400" : p.stock <= 0 ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300" : low ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300" : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300")}>
                    {p.track_stock ? `Stok ${p.stock} ${p.unit}` : "Tanpa stok"}
                  </span>
                </div>
                {p.description && <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{p.description}</p>}
                <p className="mt-3 text-lg font-extrabold text-navy-700 dark:text-slate-50">{formatRp(p.sell_price)}<span className="text-xs font-semibold text-slate-400 dark:text-slate-500"> /{p.unit}</span></p>
                {low && p.stock > 0 && <p className="text-xs font-bold text-amber-600 dark:text-amber-400">Stok menipis (minimum {p.min_stock})</p>}
                {p.track_stock && p.stock <= 0 && <p className="text-xs font-bold text-red-600 dark:text-red-400">Stok habis</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEditing(p)} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button type="button" onClick={() => void saveProduct({ ...p, is_active: !p.is_active })}
                    className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                    {p.is_active ? <><PackageX className="h-3.5 w-3.5" /> Nonaktifkan</> : <><PackageCheck className="h-3.5 w-3.5" /> Aktifkan</>}
                  </button>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
      {rows.length === 0 && <Card><Empty text="Tidak ada produk yang cocok." /></Card>}
      {editing && (
        <Modal title={editing.id ? "Edit Produk" : "Tambah Produk"} onClose={() => setEditing(null)}>
          <ProductForm initial={editing} onClose={() => setEditing(null)} />
        </Modal>
      )}
    </Shell>
  );
}
