"use client";

/**
 * Katalog Produk & Jasa satu halaman (disetujui Diyan 22 Des 2026).
 * Tab Semua / Produk / Jasa dengan label jenis yang jelas; database
 * Produk (`products`) dan Jasa (`services`) TETAP terpisah, halaman ini
 * hanya membaca dua sumber lalu menampilkannya sebagai satu katalog.
 * Stok hanya untuk Produk; jasa menampilkan "—", bukan nol.
 * Kategori & satuan dikelola terpisah per jenis (master existing).
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban, FileText, Package, PackageCheck, PackageX, Pencil, Plus, Search,
  Settings2, Trash2, Wrench,
} from "lucide-react";
import { Shell } from "./Shell";
import { ProductForm } from "./ProductForm";
import { ServiceForm } from "./ServiceForm";
import { ProductMasterManager } from "./ProductMasterManager";
import { ServiceMasterManager } from "./CatalogMasterManager";
import { Btn, Card, CardBody, Empty, ErrorBox, inputCls, Modal, PageTitle } from "./ui";
import { ViewModePicker, useViewMode } from "./ViewMode";
import { useStore } from "../lib/store";
import type { Product, Service } from "../lib/types";
import { cx, formatRp } from "../lib/utils";

export type CatalogTab = "semua" | "produk" | "jasa";

type CatalogItem =
  | { kind: "produk"; product: Product }
  | { kind: "jasa"; service: Service };

const TABS: { value: CatalogTab; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "produk", label: "Produk" },
  { value: "jasa", label: "Jasa" },
];

export function CatalogPage({ initialTab = "semua" }: { initialTab?: CatalogTab }) {
  const { db, user, saveProduct, deleteProduct, saveService, deleteService } = useStore();
  const router = useRouter();
  const [tab, setTabState] = useState<CatalogTab>(initialTab);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<"" | "aktif" | "nonaktif">("");
  const [stock, setStock] = useState<"" | "ada" | "rendah" | "habis">("");
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [editingService, setEditingService] = useState<Partial<Service> | null>(null);
  const [managingMaster, setManagingMaster] = useState<"produk" | "jasa" | null>(null);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useViewMode("produk-jasa");

  function setTab(next: CatalogTab) {
    setTabState(next);
    setCategory("");
    if (next === "jasa") setStock("");
    router.replace(next === "semua" ? "/produk-jasa" : `/produk-jasa?tab=${next}`, { scroll: false });
  }

  const categories = useMemo(() => {
    const names: string[] = [];
    if (tab !== "jasa") {
      names.push(...(db.productCategories || []).filter((c) => c.is_active).map((c) => c.name));
      names.push(...db.products.map((p) => p.category.trim()).filter(Boolean));
    }
    if (tab !== "produk") {
      names.push(...(db.serviceCategories || []).filter((c) => c.is_active).map((c) => c.name));
      names.push(...db.services.map((s) => s.category.trim()).filter(Boolean));
    }
    return Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, "id"));
  }, [tab, db.products, db.services, db.productCategories, db.serviceCategories]);

  const counts = useMemo(() => ({
    semua: db.products.length + db.services.length,
    produk: db.products.length,
    jasa: db.services.length,
  }), [db.products.length, db.services.length]);

  const rows = useMemo<CatalogItem[]>(() => {
    const q = search.trim().toLowerCase();
    const matchStatus = (active: boolean) => !status || (status === "aktif") === active;
    const matchCategory = (cat: string) => !category || cat.trim() === category;
    const matchStock = (p: Product) => {
      if (!stock) return true;
      if (!p.track_stock) return false;
      if (stock === "ada") return p.stock > p.min_stock;
      if (stock === "rendah") return p.stock > 0 && p.stock <= p.min_stock;
      return p.stock <= 0;
    };

    const products: CatalogItem[] = tab === "jasa" ? [] : db.products
      .filter((p) => matchStatus(p.is_active) && matchCategory(p.category) && matchStock(p))
      .filter((p) => !q || [p.name, p.sku || "", p.category, p.unit, p.description || ""].join(" ").toLowerCase().includes(q))
      .map((product) => ({ kind: "produk" as const, product }));

    const services: CatalogItem[] = tab === "produk" || stock ? [] : db.services
      .filter((s) => matchStatus(s.is_active) && matchCategory(s.category))
      .filter((s) => !q || [s.name, s.category, s.unit, s.description || ""].join(" ").toLowerCase().includes(q))
      .map((service) => ({ kind: "jasa" as const, service }));

    const all = [...products, ...services];
    if (tab === "semua") {
      const nameOf = (i: CatalogItem) => (i.kind === "produk" ? i.product.name : i.service.name);
      all.sort((a, b) => nameOf(a).localeCompare(nameOf(b), "id"));
    }
    return all;
  }, [tab, search, category, status, stock, db.products, db.services]);

  async function removeProduct(p: Product) {
    const stockNote = p.track_stock && p.stock > 0 ? ` Stok tercatat ${p.stock} ${p.unit} ikut terhapus.` : "";
    if (!confirm(`Hapus produk "${p.name}" permanen?${stockNote} Invoice/RAB lama tetap utuh karena nama dan harga item tersimpan di dokumen.`)) return;
    setError("");
    const res = await deleteProduct(p.id);
    if (!res.ok) setError(res.error || "Gagal menghapus produk.");
  }

  async function removeService(s: Service) {
    if (!confirm(`Hapus jasa "${s.name}" permanen? Invoice/RAB lama tetap utuh karena nama dan harga item tersimpan di dokumen.`)) return;
    setError("");
    const res = await deleteService(s.id);
    if (!res.ok) setError(res.error || "Gagal menghapus jasa.");
  }

  const kindBadge = (kind: "produk" | "jasa") => (
    <span className={cx(
      "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
      kind === "produk"
        ? "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
        : "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
    )}>
      {kind === "produk" ? <Package className="h-3 w-3" /> : <Wrench className="h-3 w-3" />}
      {kind === "produk" ? "Produk" : "Jasa"}
    </span>
  );

  const stockBadge = (p: Product) => {
    const low = p.track_stock && p.stock <= p.min_stock;
    return (
      <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
        !p.track_stock ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400" : p.stock <= 0 ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300" : low ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300" : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300")}>
        {p.track_stock ? `Stok ${p.stock} ${p.unit}` : "Tanpa stok"}
      </span>
    );
  };

  const statusBadge = (active: boolean) => (
    <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
      active ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400")}>
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );

  const actionBtn = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800";
  const dangerBtn = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40";

  const actions = (item: CatalogItem, compact = false) => {
    if (item.kind === "produk") {
      const p = item.product;
      return (
        <div className={cx("flex flex-wrap gap-2", compact && "flex-nowrap")}>
          <button type="button" onClick={() => setEditingProduct(p)} aria-label={`Edit ${p.name}`} title="Edit" className={actionBtn}>
            <Pencil className="h-3.5 w-3.5" />{!compact && " Edit"}
          </button>
          <button type="button" onClick={() => void saveProduct({ ...p, is_active: !p.is_active })}
            aria-label={`${p.is_active ? "Nonaktifkan" : "Aktifkan"} ${p.name}`} title={p.is_active ? "Nonaktifkan" : "Aktifkan"} className={actionBtn}>
            {p.is_active ? <><PackageX className="h-3.5 w-3.5" />{!compact && " Nonaktifkan"}</> : <><PackageCheck className="h-3.5 w-3.5" />{!compact && " Aktifkan"}</>}
          </button>
          <button type="button" onClick={() => void removeProduct(p)} aria-label={`Hapus ${p.name}`} title="Hapus" className={dangerBtn}>
            <Trash2 className="h-3.5 w-3.5" />{!compact && " Hapus"}
          </button>
        </div>
      );
    }
    const s = item.service;
    return (
      <div className={cx("flex flex-wrap gap-2", compact && "flex-nowrap")}>
        {s.is_active && (
          <Link href={`/invoice/baru?service=${s.id}`} aria-label={`Buat invoice dari ${s.name}`} title="Buat Invoice"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-navy-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-600">
            <FileText className="h-3.5 w-3.5" />{!compact && " Buat Invoice"}
          </Link>
        )}
        <button type="button" onClick={() => setEditingService(s)} aria-label={`Edit ${s.name}`} title="Edit" className={actionBtn}>
          <Pencil className="h-3.5 w-3.5" />{!compact && " Edit"}
        </button>
        <button type="button" onClick={() => void saveService({ ...s, is_active: !s.is_active })}
          aria-label={`${s.is_active ? "Nonaktifkan" : "Aktifkan"} ${s.name}`} title={s.is_active ? "Nonaktifkan" : "Aktifkan"} className={actionBtn}>
          {s.is_active ? <><Ban className="h-3.5 w-3.5" />{!compact && " Nonaktifkan"}</> : <><Wrench className="h-3.5 w-3.5" />{!compact && " Aktifkan"}</>}
        </button>
        <button type="button" onClick={() => void removeService(s)} aria-label={`Hapus ${s.name}`} title="Hapus" className={dangerBtn}>
          <Trash2 className="h-3.5 w-3.5" />{!compact && " Hapus"}
        </button>
      </div>
    );
  };

  const itemName = (item: CatalogItem) => (item.kind === "produk" ? item.product.name : item.service.name);
  const itemPrice = (item: CatalogItem) => (item.kind === "produk" ? item.product.sell_price : item.service.price);
  const itemUnit = (item: CatalogItem) => (item.kind === "produk" ? item.product.unit : item.service.unit);
  const itemCategory = (item: CatalogItem) => (item.kind === "produk" ? item.product.category : item.service.category);
  const itemActive = (item: CatalogItem) => (item.kind === "produk" ? item.product.is_active : item.service.is_active);
  const itemDesc = (item: CatalogItem) => (item.kind === "produk" ? item.product.description : item.service.description);
  const itemKey = (item: CatalogItem) => `${item.kind}-${item.kind === "produk" ? item.product.id : item.service.id}`;

  const catalogCard = (item: CatalogItem, big: boolean) => {
    const p = item.kind === "produk" ? item.product : null;
    const low = !!p && p.track_stock && p.stock <= p.min_stock;
    return (
      <Card key={itemKey(item)} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-card-dark">
        <CardBody className={big ? "!p-6 sm:!p-7" : undefined}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {kindBadge(item.kind)}
              {!itemActive(item) && statusBadge(false)}
            </div>
            {p ? stockBadge(p) : statusBadge(itemActive(item))}
          </div>
          <div className="mt-2.5 min-w-0">
            {p ? (
              <Link href={`/produk/${p.id}`} className={cx("break-words font-bold leading-snug text-navy-700 hover:underline dark:text-slate-50", big && "text-lg")}>{p.name}</Link>
            ) : (
              <p className={cx("break-words font-bold leading-snug text-navy-700 dark:text-slate-50", big && "text-lg")}>{itemName(item)}</p>
            )}
            <p className={cx("mt-0.5 break-words text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>
              {p ? `${p.sku || "-"} · ` : ""}{itemCategory(item)}
            </p>
          </div>
          {itemDesc(item) && <p className={cx("mt-2 text-slate-500 dark:text-slate-400", big ? "line-clamp-3 text-sm" : "line-clamp-2 text-xs")}>{itemDesc(item)}</p>}
          <p className={cx("mt-3 font-extrabold tabular-nums text-navy-700 dark:text-slate-50", big ? "text-2xl" : "text-lg")}>
            {formatRp(itemPrice(item))}<span className="text-xs font-semibold text-slate-400 dark:text-slate-500"> /{itemUnit(item)}</span>
          </p>
          {p && low && p.stock > 0 && <p className="text-xs font-bold text-amber-600 dark:text-amber-400">Stok menipis (minimum {p.min_stock})</p>}
          {p && p.track_stock && p.stock <= 0 && <p className="text-xs font-bold text-red-600 dark:text-red-400">Stok habis</p>}
          <div className="mt-3">{actions(item)}</div>
        </CardBody>
      </Card>
    );
  };

  return (
    <Shell>
      <PageTitle title="Produk & Jasa" subtitle="Satu katalog untuk barang dan layanan. Stok hanya untuk Produk."
        action={(
          <div className="flex flex-wrap gap-2">
            {user?.role === "admin" && (
              <>
                <Btn variant="outline" onClick={() => setManagingMaster("produk")}>
                  <Settings2 className="h-4 w-4" /> Kelola Kategori Produk
                </Btn>
                <Btn variant="outline" onClick={() => setManagingMaster("jasa")}>
                  <Settings2 className="h-4 w-4" /> Kelola Kategori Jasa
                </Btn>
              </>
            )}
            <Btn onClick={() => setEditingProduct({})}><Plus className="h-4 w-4" /> Tambah Produk</Btn>
            <Btn variant="navy" className="!bg-teal-600 hover:!bg-teal-500" onClick={() => setEditingService({})}>
              <Plus className="h-4 w-4" /> Tambah Jasa
            </Btn>
          </div>
        )} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Jenis katalog" className="flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {TABS.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cx(
                "min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold transition sm:px-5",
                tab === t.value
                  ? "bg-white text-blue-700 shadow-card dark:bg-slate-900 dark:text-sky-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
              )}>
              {t.label}
              <span className="ml-1.5 text-xs font-semibold tabular-nums opacity-70">{counts[t.value]}</span>
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
          {rows.length} item ditampilkan
        </p>
      </div>

      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark lg:flex-row lg:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, kode, kategori, satuan…" className={`${inputCls} pl-9`} />
        </label>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <select value={category} onChange={(e) => setCategory(e.target.value)}
            className={`${inputCls} min-w-0 sm:w-44`} aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}
            className={`${inputCls} min-w-0 sm:w-36`} aria-label="Filter status">
            <option value="">Semua status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
          <select value={stock} onChange={(e) => setStock(e.target.value as typeof stock)}
            disabled={tab === "jasa"}
            title={tab === "jasa" ? "Filter stok hanya untuk Produk" : undefined}
            className={`${inputCls} min-w-0 disabled:opacity-50 sm:w-36`} aria-label="Filter stok">
            <option value="">Semua stok</option>
            <option value="ada">Stok ada</option>
            <option value="rendah">Stok rendah</option>
            <option value="habis">Stok habis</option>
          </select>
          <div className="flex items-center justify-end">
            <ViewModePicker mode={viewMode} onChange={setViewMode} label="Produk & Jasa" />
          </div>
        </div>
      </div>

      {error && <div className="mb-4"><ErrorBox text={error} /></div>}

      {viewMode === "kartu" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map((i) => catalogCard(i, false))}</div>
      )}
      {viewMode === "kartu-besar" && (
        <div className="grid gap-4 lg:grid-cols-2">{rows.map((i) => catalogCard(i, true))}</div>
      )}
      {viewMode === "daftar" && (
        <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
          {rows.map((item) => (
            <div key={itemKey(item)} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <div className="flex flex-wrap items-center gap-2">
                  {kindBadge(item.kind)}
                  {item.kind === "produk" ? (
                    <Link href={`/produk/${item.product.id}`} className="min-w-0 truncate font-bold text-navy-700 hover:underline dark:text-slate-50">{itemName(item)}</Link>
                  ) : (
                    <p className="min-w-0 truncate font-bold text-navy-700 dark:text-slate-50">{itemName(item)}</p>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {itemCategory(item)} · {itemActive(item) ? "Aktif" : "Nonaktif"}
                  {item.kind === "produk"
                    ? ` · ${item.product.track_stock ? `Stok ${item.product.stock} ${item.product.unit}` : "Tanpa stok"}`
                    : ""}
                </p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-navy-700 dark:text-slate-50">
                {formatRp(itemPrice(item))}<span className="text-xs font-semibold text-slate-400"> /{itemUnit(item)}</span>
              </p>
              <div className="shrink-0">{actions(item, true)}</div>
            </div>
          ))}
        </CardBody></Card>
      )}
      {viewMode === "tabel" && (
        <Card><div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-navy-700 text-xs uppercase tracking-wide text-white dark:border-slate-800">
                <th className="px-4 py-3 font-extrabold">Nama</th>
                <th className="px-3 py-3 font-extrabold">Jenis</th>
                <th className="px-3 py-3 font-extrabold">Kategori</th>
                <th className="px-3 py-3 text-right font-extrabold">Harga</th>
                <th className="px-3 py-3 font-extrabold">Satuan</th>
                <th className="px-3 py-3 font-extrabold">Stok</th>
                <th className="px-3 py-3 font-extrabold">Status</th>
                <th className="px-4 py-3 text-right font-extrabold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((item) => (
                <tr key={itemKey(item)} className="align-middle">
                  <td className="px-4 py-3">
                    {item.kind === "produk" ? (
                      <Link href={`/produk/${item.product.id}`} className="break-words font-bold leading-snug text-navy-700 hover:underline dark:text-slate-50">{itemName(item)}</Link>
                    ) : (
                      <span className="break-words font-bold leading-snug text-navy-700 dark:text-slate-50">{itemName(item)}</span>
                    )}
                    {item.kind === "produk" && (
                      <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{item.product.sku || "-"}</span>
                    )}
                  </td>
                  <td className="px-3 py-3">{kindBadge(item.kind)}</td>
                  <td className="break-words px-3 py-3 text-slate-600 dark:text-slate-300">{itemCategory(item)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-extrabold tabular-nums text-navy-700 dark:text-slate-50">{formatRp(itemPrice(item))}</td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{itemUnit(item)}</td>
                  <td className="px-3 py-3">
                    {item.kind === "produk" ? stockBadge(item.product) : <span className="text-slate-400 dark:text-slate-500">—</span>}
                  </td>
                  <td className="px-3 py-3">{statusBadge(itemActive(item))}</td>
                  <td className="px-4 py-3"><div className="flex justify-end">{actions(item, true)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      )}
      {rows.length === 0 && (
        <Card><Empty text={tab === "jasa"
          ? "Tidak ada jasa yang cocok. Klik Tambah Jasa untuk menambah jasa baru."
          : tab === "produk"
            ? "Tidak ada produk yang cocok. Klik Tambah Produk untuk menambah produk baru."
            : "Tidak ada produk atau jasa yang cocok."} /></Card>
      )}

      {editingProduct && (
        <Modal title={editingProduct.id ? "Edit Produk" : "Tambah Produk"} onClose={() => setEditingProduct(null)}>
          <ProductForm initial={editingProduct} onClose={() => setEditingProduct(null)} />
        </Modal>
      )}
      {editingService && (
        <Modal title={editingService.id ? "Edit Jasa" : "Tambah Jasa"} onClose={() => setEditingService(null)}>
          <ServiceForm initial={editingService} onClose={() => setEditingService(null)}
            onUseExisting={(existing) => setEditingService(existing)} />
        </Modal>
      )}
      {managingMaster === "produk" && user?.role === "admin" && (
        <Modal title="Kelola Kategori & Satuan Produk" onClose={() => setManagingMaster(null)}>
          <ProductMasterManager />
        </Modal>
      )}
      {managingMaster === "jasa" && user?.role === "admin" && (
        <Modal title="Kelola Kategori & Satuan Jasa" onClose={() => setManagingMaster(null)}>
          <ServiceMasterManager />
        </Modal>
      )}
    </Shell>
  );
}
