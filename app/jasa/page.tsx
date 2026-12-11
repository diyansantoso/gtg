"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Ban, FileText, Pencil, Plus, Search, Wrench } from "lucide-react";
import { Shell } from "../../components/Shell";
import { ServiceForm } from "../../components/ServiceForm";
import { Btn, Card, CardBody, Empty, ErrorBox, inputCls, Modal, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import type { Service } from "../../lib/types";
import { cx, formatRp } from "../../lib/utils";

export default function JasaPage() {
  const { db, saveService } = useStore();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Partial<Service> | null>(null);
  const [error, setError] = useState("");

  const categories = useMemo(
    () => Array.from(new Set(db.services.map((s) => s.category).filter(Boolean))).sort(),
    [db.services]
  );
  const rows = useMemo(() => db.services
    .filter((s) => showInactive || s.is_active)
    .filter((s) => !category || s.category === category)
    .filter((s) => {
      const q = search.trim().toLowerCase();
      return !q || [s.name, s.category, s.description || ""].join(" ").toLowerCase().includes(q);
    }), [db.services, search, category, showInactive]);

  async function toggleActive(s: Service) {
    setError("");
    const res = await saveService({ ...s, is_active: !s.is_active });
    if (!res.ok) setError(res.error || "Gagal mengubah status jasa.");
  }

  return (
    <Shell>
      <PageTitle title="Jasa" subtitle="Katalog jasa & daftar harga untuk dipilih saat membuat invoice."
        action={<Btn onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Tambah Jasa</Btn>} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / kategori jasa…" className={`${inputCls} pl-9`} />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} sm:w-44`} aria-label="Filter kategori">
          <option value="">Semua kategori</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4" />
          Tampilkan nonaktif
        </label>
      </div>
      <ErrorBox text={error} />
      <div className={cx("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", error && "mt-4")}>
        {rows.map((s) => (
          <Card key={s.id} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-card-dark">
            <CardBody>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-bold text-navy-700 dark:text-slate-50">{s.name}</p>
                  <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">{s.category}</p>
                </div>
                <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
                  s.is_active ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400")}>
                  {s.is_active ? "Aktif" : "Nonaktif"}
                </span>
              </div>
              {s.description && <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{s.description}</p>}
              <p className="mt-3 text-lg font-extrabold text-navy-700 dark:text-slate-50">{formatRp(s.price)}<span className="text-xs font-semibold text-slate-400 dark:text-slate-500"> /{s.unit}</span></p>
              <div className="mt-3 flex flex-wrap gap-2">
                {s.is_active && (
                  <Link href={`/invoice/baru?service=${s.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
                    <FileText className="h-3.5 w-3.5" /> Buat Invoice
                  </Link>
                )}
                <button type="button" onClick={() => setEditing(s)} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button type="button" onClick={() => void toggleActive(s)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  {s.is_active ? <><Ban className="h-3.5 w-3.5" /> Nonaktifkan</> : <><Wrench className="h-3.5 w-3.5" /> Aktifkan</>}
                </button>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
      {rows.length === 0 && <Card><Empty text="Tidak ada jasa yang cocok. Klik Tambah Jasa untuk menambah jasa baru." /></Card>}
      {editing && (
        <Modal title={editing.id ? "Edit Jasa" : "Tambah Jasa"} onClose={() => setEditing(null)}>
          <ServiceForm initial={editing} onClose={() => setEditing(null)}
            onUseExisting={(existing) => setEditing(existing)} />
        </Modal>
      )}
    </Shell>
  );
}
