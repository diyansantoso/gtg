"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PackageCheck, PackageX, Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import { Shell } from "../../components/Shell";
import { ProductForm } from "../../components/ProductForm";
import { ProductMasterManager } from "../../components/ProductMasterManager";
import { Btn, Card, CardBody, Empty, ErrorBox, inputCls, Modal, PageTitle } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { useStore } from "../../lib/store";
import type { Product } from "../../lib/types";
import { cx, formatRp } from "../../lib/utils";

export default function ProdukPage() {
  const { db, user, saveProduct, deleteProduct } = useStore();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [managingMaster, setManagingMaster] = useState(false);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useViewMode("produk");

  const categories = useMemo(() => {
    const fromMaster = (db.productCategories || []).filter((c) => c.is_active).map((c) => c.name);
    const fromProducts = db.products.map((p) => p.category.trim()).filter(Boolean);
    return Array.from(new Set([...fromMaster, ...fromProducts]))
      .sort((a, b) => a.localeCompare(b, "id"));
  }, [db.products, db.productCategories]);

  const rows = useMemo(() => db.products
    .filter((p) => showInactive || p.is_active)
    .filter((p) => !category || p.category.trim() === category)
    .filter((p) => {
      const q = search.trim().toLowerCase();
      return !q || [p.name, p.sku || "", p.category].join(" ").toLowerCase().includes(q);
    }), [db.products, search, category, showInactive]);

  const stockBadge = (p: Product) => {
    const low = p.track_stock && p.stock <= p.min_stock;
    return (
      <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
        !p.track_stock ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400" : p.stock <= 0 ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300" : low ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300" : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300")}>
        {p.track_stock ? `Stok ${p.stock} ${p.unit}` : "Tanpa stok"}
      </span>
    );
  };

  async function remove(p: Product) {
    const stockNote = p.track_stock && p.stock > 0 ? ` Stok tercatat ${p.stock} ${p.unit} ikut terhapus.` : "";
    if (!confirm(`Hapus produk "${p.name}" permanen?${stockNote} Invoice/RAB lama tetap utuh karena nama dan harga item tersimpan di dokumen.`)) return;
    setError("");
    const res = await deleteProduct(p.id);
    if (!res.ok) setError(res.error || "Gagal menghapus produk.");
  }

  const actions = (p: Product, compact = false) => (
    <div className={cx("flex flex-wrap gap-2", compact && "flex-nowrap")}>
      <button type="button" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} title="Edit"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
        <Pencil className="h-3.5 w-3.5" />{!compact && " Edit"}
      </button>
      <button type="button" onClick={() => void saveProduct({ ...p, is_active: !p.is_active })}
        aria-label={`${p.is_active ? "Nonaktifkan" : "Aktifkan"} ${p.name}`} title={p.is_active ? "Nonaktifkan" : "Aktifkan"}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
        {p.is_active ? <><PackageX className="h-3.5 w-3.5" />{!compact && " Nonaktifkan"}</> : <><PackageCheck className="h-3.5 w-3.5" />{!compact && " Aktifkan"}</>}
      </button>
      <button type="button" onClick={() => void remove(p)} aria-label={`Hapus ${p.name}`} title="Hapus"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
        <Trash2 className="h-3.5 w-3.5" />{!compact && " Hapus"}
      </button>
    </div>
  );

  const productCard = (p: Product, big: boolean) => {
    const low = p.track_stock && p.stock <= p.min_stock;
    return (
      <Card key={p.id} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-card-dark">
        <CardBody className={big ? "!p-6 sm:!p-7" : undefined}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <Link href={`/produk/${p.id}`} className={cx("break-words font-bold leading-snug text-navy-700 hover:underline dark:text-slate-50", big && "text-lg")}>{p.name}</Link>
              <p className={cx("mt-0.5 break-words text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{p.sku || "-"} · {p.category}{!p.is_active ? " · Nonaktif" : ""}</p>
            </div>
            {stockBadge(p)}
          </div>
          {p.description && <p className={cx("mt-2 text-slate-500 dark:text-slate-400", big ? "line-clamp-3 text-sm" : "line-clamp-2 text-xs")}>{p.description}</p>}
          <p className={cx("mt-3 font-extrabold text-navy-700 dark:text-slate-50", big ? "text-2xl" : "text-lg")}>{formatRp(p.sell_price)}<span className="text-xs font-semibold text-slate-400 dark:text-slate-500"> /{p.unit}</span></p>
          {low && p.stock > 0 && <p className="text-xs font-bold text-amber-600 dark:text-amber-400">Stok menipis (minimum {p.min_stock})</p>}
          {p.track_stock && p.stock <= 0 && <p className="text-xs font-bold text-red-600 dark:text-red-400">Stok habis</p>}
          <div className="mt-3">{actions(p)}</div>
        </CardBody>
      </Card>
    );
  };

  return (
    <Shell>
      <PageTitle title="Produk" subtitle="Katalog barang & jasa untuk dipilih saat membuat invoice."
        action={(
          <div className="flex flex-wrap gap-2">
            {user?.role === "admin" && (
              <Btn variant="outline" onClick={() => setManagingMaster(true)}>
                <Settings2 className="h-4 w-4" /> Kelola Kategori &amp; Satuan
              </Btn>
            )}
            <Btn onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Tambah Produk</Btn>
          </div>
        )} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / kode / kategori produk…" className={`${inputCls} pl-9`} />
        </label>
        <div className="flex items-center gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} min-w-0 flex-1 sm:w-44 sm:flex-none`} aria-label="Filter kategori">
            <option value="">Semua Kategori</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="Produk" />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4" />
          Tampilkan nonaktif
        </label>
      </div>

      {error && <div className="mb-4"><ErrorBox text={error} /></div>}
      {viewMode === "kartu" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map((p) => productCard(p, false))}</div>
      )}
      {viewMode === "kartu-besar" && (
        <div className="grid gap-4 lg:grid-cols-2">{rows.map((p) => productCard(p, true))}</div>
      )}
      {viewMode === "daftar" && (
        <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
          {rows.map((p) => (
            <div key={p.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link href={`/produk/${p.id}`} className="block truncate font-bold text-navy-700 hover:underline dark:text-slate-50">{p.name}</Link>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{p.sku || "-"} · {p.category}{!p.is_active ? " · Nonaktif" : ""} · {p.track_stock ? `Stok ${p.stock} ${p.unit}` : "Tanpa stok"}</p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(p.sell_price)}</p>
              <div className="shrink-0">{actions(p, true)}</div>
            </div>
          ))}
        </CardBody></Card>
      )}
      {viewMode === "tabel" && (
        <Card><div className="overflow-x-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500">
                <th className="w-[34%] px-3 py-3 font-extrabold sm:px-4">Produk</th>
                <th className="hidden w-[16%] px-3 py-3 font-extrabold md:table-cell">Kategori</th>
                <th className="w-[18%] px-2 py-3 font-extrabold sm:px-3">Stok</th>
                <th className="w-[18%] px-2 py-3 text-right font-extrabold sm:px-3">Harga</th>
                <th className="w-[148px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((p) => (
                <tr key={p.id} className="align-middle">
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <Link href={`/produk/${p.id}`} className="block break-words font-bold leading-snug text-navy-700 hover:underline dark:text-slate-50">{p.name}</Link>
                    <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{p.sku || "-"}{!p.is_active ? " · Nonaktif" : ""}<span className="md:hidden"> · {p.category}</span></span>
                  </td>
                  <td className="hidden break-words px-3 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{p.category}</td>
                  <td className="px-2 py-3 sm:px-3">{stockBadge(p)}</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right font-extrabold text-navy-700 dark:text-slate-50 sm:px-3">{formatRp(p.sell_price)}</td>
                  <td className="px-3 py-3 sm:px-4"><div className="flex justify-end">{actions(p, true)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      )}
      {rows.length === 0 && <Card><Empty text="Tidak ada produk yang cocok." /></Card>}
      {editing && (
        <Modal title={editing.id ? "Edit Produk" : "Tambah Produk"} onClose={() => setEditing(null)}>
          <ProductForm initial={editing} onClose={() => setEditing(null)} />
        </Modal>
      )}
      {managingMaster && user?.role === "admin" && (
        <Modal title="Kelola Kategori & Satuan" onClose={() => setManagingMaster(false)}>
          <ProductMasterManager />
        </Modal>
      )}
    </Shell>
  );
}
