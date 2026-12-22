"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Ban, FileText, Pencil, Plus, Search, Settings2, Trash2, Wrench } from "lucide-react";
import { Shell } from "../../components/Shell";
import { ServiceForm } from "../../components/ServiceForm";
import { ServiceMasterManager } from "../../components/CatalogMasterManager";
import { Btn, Card, CardBody, Empty, ErrorBox, inputCls, Modal, PageTitle } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { useStore } from "../../lib/store";
import type { Service } from "../../lib/types";
import { cx, formatRp } from "../../lib/utils";

export default function JasaPage() {
  const { db, user, saveService, deleteService } = useStore();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Partial<Service> | null>(null);
  const [managingMaster, setManagingMaster] = useState(false);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useViewMode("jasa");

  const categories = useMemo(() => {
    const fromMaster = (db.serviceCategories || []).filter((c) => c.is_active).map((c) => c.name);
    const fromServices = db.services.map((s) => s.category.trim()).filter(Boolean);
    return Array.from(new Set([...fromMaster, ...fromServices]))
      .sort((a, b) => a.localeCompare(b, "id"));
  }, [db.services, db.serviceCategories]);
  const rows = useMemo(() => db.services
    .filter((s) => showInactive || s.is_active)
    .filter((s) => !category || s.category.trim() === category)
    .filter((s) => {
      const q = search.trim().toLowerCase();
      return !q || [s.name, s.category, s.description || ""].join(" ").toLowerCase().includes(q);
    }), [db.services, search, category, showInactive]);

  async function toggleActive(s: Service) {
    setError("");
    const res = await saveService({ ...s, is_active: !s.is_active });
    if (!res.ok) setError(res.error || "Gagal mengubah status jasa.");
  }

  async function remove(s: Service) {
    if (!confirm(`Hapus jasa "${s.name}" permanen? Invoice/RAB lama tetap utuh karena nama dan harga item tersimpan di dokumen.`)) return;
    setError("");
    const res = await deleteService(s.id);
    if (!res.ok) setError(res.error || "Gagal menghapus jasa.");
  }

  const statusBadge = (s: Service) => (
    <span className={cx("shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
      s.is_active ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400")}>
      {s.is_active ? "Aktif" : "Nonaktif"}
    </span>
  );

  const actions = (s: Service, compact = false) => (
    <div className="flex flex-wrap gap-2">
      {s.is_active && (
        <Link href={`/invoice/baru?service=${s.id}`} aria-label={`Buat invoice dari ${s.name}`} title="Buat Invoice"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-navy-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-600">
          <FileText className="h-3.5 w-3.5" />{!compact && " Buat Invoice"}
        </Link>
      )}
      <button type="button" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`} title="Edit"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
        <Pencil className="h-3.5 w-3.5" />{!compact && " Edit"}
      </button>
      <button type="button" onClick={() => void toggleActive(s)}
        aria-label={`${s.is_active ? "Nonaktifkan" : "Aktifkan"} ${s.name}`} title={s.is_active ? "Nonaktifkan" : "Aktifkan"}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
        {s.is_active ? <><Ban className="h-3.5 w-3.5" />{!compact && " Nonaktifkan"}</> : <><Wrench className="h-3.5 w-3.5" />{!compact && " Aktifkan"}</>}
      </button>
      <button type="button" onClick={() => void remove(s)} aria-label={`Hapus ${s.name}`} title="Hapus"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
        <Trash2 className="h-3.5 w-3.5" />{!compact && " Hapus"}
      </button>
    </div>
  );

  const serviceCard = (s: Service, big: boolean) => (
    <Card key={s.id} className="transition duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-card-dark">
      <CardBody className={big ? "!p-6 sm:!p-7" : undefined}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className={cx("break-words font-bold text-navy-700 dark:text-slate-50", big && "text-lg")}>{s.name}</p>
            <p className={cx("mt-0.5 break-words text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{s.category}</p>
          </div>
          {statusBadge(s)}
        </div>
        {s.description && <p className={cx("mt-2 text-slate-500 dark:text-slate-400", big ? "line-clamp-3 text-sm" : "line-clamp-2 text-xs")}>{s.description}</p>}
        <p className={cx("mt-3 font-extrabold text-navy-700 dark:text-slate-50", big ? "text-2xl" : "text-lg")}>{formatRp(s.price)}<span className="text-xs font-semibold text-slate-400 dark:text-slate-500"> /{s.unit}</span></p>
        <div className="mt-3">{actions(s)}</div>
      </CardBody>
    </Card>
  );

  return (
    <Shell>
      <PageTitle title="Jasa" subtitle="Katalog jasa & daftar harga untuk dipilih saat membuat invoice."
        action={(
          <div className="flex flex-wrap gap-2">
            {user?.role === "admin" && (
              <Btn variant="outline" onClick={() => setManagingMaster(true)}>
                <Settings2 className="h-4 w-4" /> Kelola Kategori &amp; Satuan
              </Btn>
            )}
            <Btn onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Tambah Jasa</Btn>
          </div>
        )} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / kategori jasa…" className={`${inputCls} pl-9`} />
        </label>
        <div className="flex items-center gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} min-w-0 flex-1 sm:w-44 sm:flex-none`} aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="Jasa" />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4" />
          Tampilkan nonaktif
        </label>
      </div>
      <ErrorBox text={error} />
      <div className={error ? "mt-4" : undefined}>
        {viewMode === "kartu" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map((s) => serviceCard(s, false))}</div>}
        {viewMode === "kartu-besar" && <div className="grid gap-4 lg:grid-cols-2">{rows.map((s) => serviceCard(s, true))}</div>}
        {viewMode === "daftar" && (
          <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
            {rows.map((s) => (
              <div key={s.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-navy-700 dark:text-slate-50">{s.name}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{s.category} · {s.is_active ? "Aktif" : "Nonaktif"}</p>
                </div>
                <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(s.price)}</p>
                <div className="shrink-0">{actions(s, true)}</div>
              </div>
            ))}
          </CardBody></Card>
        )}
        {viewMode === "tabel" && (
          <Card><div className="overflow-x-hidden">
            <table className="w-full table-fixed text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500">
                  <th className="w-[34%] px-3 py-3 font-extrabold sm:px-4">Jasa</th>
                  <th className="hidden w-[16%] px-3 py-3 font-extrabold md:table-cell">Kategori</th>
                  <th className="w-[18%] px-2 py-3 font-extrabold sm:px-3">Status</th>
                  <th className="w-[18%] px-2 py-3 text-right font-extrabold sm:px-3">Harga</th>
                  <th className="w-[196px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((s) => (
                  <tr key={s.id} className="align-middle">
                    <td className="min-w-0 px-3 py-3 sm:px-4">
                      <span className="block break-words font-bold leading-snug text-navy-700 dark:text-slate-50">{s.name}</span>
                      <span className="block break-words text-xs text-slate-500 dark:text-slate-400 md:hidden">{s.category}</span>
                    </td>
                    <td className="hidden break-words px-3 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{s.category}</td>
                    <td className="px-2 py-3 sm:px-3">{statusBadge(s)}</td>
                    <td className="whitespace-nowrap px-2 py-3 text-right font-extrabold text-navy-700 dark:text-slate-50 sm:px-3">{formatRp(s.price)}</td>
                    <td className="px-3 py-3 sm:px-4"><div className="flex justify-end">{actions(s, true)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div></Card>
        )}
      </div>
      {rows.length === 0 && <Card><Empty text="Tidak ada jasa yang cocok. Klik Tambah Jasa untuk menambah jasa baru." /></Card>}
      {managingMaster && user?.role === "admin" && (
        <Modal title="Kelola Kategori & Satuan" onClose={() => setManagingMaster(false)}>
          <ServiceMasterManager />
        </Modal>
      )}
      {editing && (
        <Modal title={editing.id ? "Edit Jasa" : "Tambah Jasa"} onClose={() => setEditing(null)}>
          <ServiceForm initial={editing} onClose={() => setEditing(null)}
            onUseExisting={(existing) => setEditing(existing)} />
        </Modal>
      )}
    </Shell>
  );
}
