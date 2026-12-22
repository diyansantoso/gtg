"use client";

/**
 * Kelola Kategori & Satuan profesional (mockup disetujui Diyan 22 Des 2026).
 * Satu modal lebar: pemilih Produk/Jasa, tab Kategori/Satuan, pencarian,
 * filter status, tambah ringkas, daftar baris kompak, drag urutan dari
 * pegangan, panah naik/turun sebagai cadangan HP, edit di tempat, ikon aksi.
 * Database dan aturan existing tetap: master Produk dan Jasa terpisah,
 * rename memperbarui pemakai, hapus ditolak bila masih dipakai,
 * teknisi hanya membaca (panel ini khusus admin).
 */
import { useMemo, useState } from "react";
import {
  ArrowDown, ArrowUp, Ban, Check, GripVertical, Package, Pencil, Plus,
  Search, Trash2, Wrench, X,
} from "lucide-react";
import { Btn, ErrorBox, inputCls } from "./ui";
import { useStore } from "../lib/store";
import type { CatalogMaster, CatalogMasterKind } from "../lib/types";
import { cx } from "../lib/utils";

export type MasterScope = "product" | "service";

const SCOPES: { value: MasterScope; label: string }[] = [
  { value: "product", label: "Produk" },
  { value: "service", label: "Jasa" },
];

export function CatalogMasterManager({ initialScope = "product" }: { initialScope?: MasterScope }) {
  const store = useStore();
  const { db } = store;
  const [scope, setScope] = useState<MasterScope>(initialScope);
  const [kind, setKind] = useState<CatalogMasterKind>("category");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "aktif" | "nonaktif">("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const saveMaster = scope === "product" ? store.saveProductMaster : store.saveServiceMaster;
  const deleteMaster = scope === "product" ? store.deleteProductMaster : store.deleteServiceMaster;
  const moveMaster = scope === "product" ? store.moveProductMaster : store.moveServiceMaster;
  const reorderMaster = scope === "product" ? store.reorderProductMaster : store.reorderServiceMaster;
  const masterError = scope === "product" ? store.productMasterError : store.serviceMasterError;
  const entityLabel = scope === "product" ? "produk" : "jasa";
  const scopeLabel = scope === "product" ? "Produk" : "Jasa";
  const label = kind === "category" ? "kategori" : "satuan";

  const allRows: CatalogMaster[] = useMemo(() => {
    const list = scope === "product"
      ? (kind === "category" ? db.productCategories : db.productUnits)
      : (kind === "category" ? db.serviceCategories : db.serviceUnits);
    return [...(list || [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "id"));
  }, [db, scope, kind]);

  const counts = useMemo(() => ({
    category: (scope === "product" ? db.productCategories : db.serviceCategories)?.length || 0,
    unit: (scope === "product" ? db.productUnits : db.serviceUnits)?.length || 0,
    aktif: allRows.filter((r) => r.is_active).length,
    nonaktif: allRows.filter((r) => !r.is_active).length,
  }), [db, scope, allRows]);

  const usage = useMemo(() => {
    const map = new Map<string, number>();
    const entities = scope === "product" ? db.products : db.services;
    for (const p of entities) {
      const key = (kind === "category" ? p.category : p.unit).trim().toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [db.products, db.services, scope, kind]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((r) =>
      (!q || r.name.toLowerCase().includes(q)) &&
      (!statusFilter || (statusFilter === "aktif") === r.is_active));
  }, [allRows, search, statusFilter]);

  const filtering = !!search.trim() || !!statusFilter;

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError("");
    const res = await action();
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan.");
    return res.ok;
  }

  function switchScope(next: MasterScope) {
    setScope(next); setEditingId(null); setError(""); setNewName("");
  }
  function switchKind(next: CatalogMasterKind) {
    setKind(next); setEditingId(null); setError(""); setNewName("");
  }

  async function add() {
    if (!newName.trim()) return;
    if (await run(() => saveMaster(kind, { name: newName }))) setNewName("");
  }

  async function saveEdit(row: CatalogMaster) {
    if (await run(() => saveMaster(kind, { id: row.id, name: editName, is_active: row.is_active }))) {
      setEditingId(null);
    }
  }

  async function remove(row: CatalogMaster) {
    const used = usage.get(row.name.trim().toLowerCase()) || 0;
    if (!confirm(`Hapus ${label} "${row.name}" permanen?${used > 0 ? ` Saat ini masih dipakai ${used} ${entityLabel}, jadi penghapusan akan ditolak.` : ""}`)) return;
    await run(() => deleteMaster(kind, row.id));
  }

  async function dropOn(targetId: string) {
    const sourceId = dragId;
    setDragId(null); setDragOverId(null);
    if (!sourceId || sourceId === targetId || busy) return;
    const ids = allRows.map((r) => r.id);
    const from = ids.indexOf(sourceId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, sourceId);
    await run(() => reorderMaster(kind, ids));
  }

  const iconBtn = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-slate-300 text-slate-600 transition hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800";

  if (masterError) {
    return (
      <div className="space-y-3">
        <ErrorBox text={masterError} />
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Form {entityLabel} tetap bisa dipakai dengan daftar bawaan selama SQL belum dijalankan.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Ganti nama ikut memperbarui {entityLabel} yang memakainya. Yang masih dipakai {entityLabel} tidak bisa
        dihapus — nonaktifkan saja. Seret pegangan untuk mengubah urutan, atau pakai panah naik/turun.
      </p>

      {/* Pemilih Produk / Jasa */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Jenis katalog" className="flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {SCOPES.map((s) => (
            <button key={s.value} type="button" role="tab" aria-selected={scope === s.value}
              onClick={() => switchScope(s.value)}
              className={cx(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition sm:px-5",
                scope === s.value
                  ? "bg-white text-blue-700 shadow-card dark:bg-slate-900 dark:text-sky-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
              )}>
              {s.value === "product" ? <Package className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-live="polite">
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {counts.aktif} aktif
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            {counts.nonaktif} nonaktif
          </span>
        </div>
      </div>

      {/* Tab Kategori / Satuan */}
      <div role="tablist" aria-label={`Kelola ${scopeLabel}`} className="mt-3 flex border-b border-slate-200 dark:border-slate-700">
        {([
          { value: "category" as const, label: `Kategori ${scopeLabel}`, count: counts.category },
          { value: "unit" as const, label: `Satuan ${scopeLabel}`, count: counts.unit },
        ]).map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={kind === t.value}
            onClick={() => switchKind(t.value)}
            className={cx(
              "-mb-px min-h-[46px] border-b-[3px] px-3 py-2.5 text-sm font-bold transition sm:px-4",
              kind === t.value
                ? "border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
            )}>
            {t.label}
            <span className="ml-1.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-xs font-bold tabular-nums text-blue-700 dark:bg-blue-950/60 dark:text-sky-300">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Pencarian + filter + tambah */}
      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_1fr]">
        <label className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder={`Cari ${label}…`} aria-label={`Cari ${label}`}
            className={`${inputCls} pl-9`} />
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className={`${inputCls} sm:w-40`} aria-label="Filter status">
          <option value="">Semua status</option>
          <option value="aktif">Aktif</option>
          <option value="nonaktif">Nonaktif</option>
        </select>
        <div className="flex min-w-0 gap-2 sm:col-span-2 lg:col-span-1">
          <input value={newName} onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }}
            placeholder={`Nama ${label} baru…`} aria-label={`Nama ${label} baru`} className={inputCls} />
          <Btn onClick={() => void add()} disabled={busy || !newName.trim()} className="shrink-0">
            <Plus className="h-4 w-4" /> Tambah
          </Btn>
        </div>
      </div>

      {error && <div className="mt-3"><ErrorBox text={error} /></div>}

      {/* Daftar baris kompak */}
      <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {rows.map((row) => {
          const used = usage.get(row.name.trim().toLowerCase()) || 0;
          const editing = editingId === row.id;
          const index = allRows.findIndex((r) => r.id === row.id);
          return (
            <li key={row.id}
              onDragOver={(e) => { if (dragId && dragId !== row.id) { e.preventDefault(); setDragOverId(row.id); } }}
              onDrop={(e) => { e.preventDefault(); void dropOn(row.id); }}
              className={cx(
                "min-w-0 px-2 py-1.5 transition sm:px-3",
                dragId === row.id && "opacity-50",
                dragOverId === row.id && dragId !== row.id && "bg-blue-50 dark:bg-blue-950/40",
              )}>
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <span
                  draggable={!busy && !filtering && !editing}
                  onDragStart={(e) => { setDragId(row.id); e.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => { setDragId(null); setDragOverId(null); }}
                  title={filtering ? "Kosongkan pencarian/filter untuk menyeret urutan" : "Seret untuk mengubah urutan"}
                  aria-hidden="true"
                  className={cx(
                    "flex h-11 w-8 shrink-0 items-center justify-center text-slate-400 dark:text-slate-500",
                    !busy && !filtering && !editing ? "cursor-grab active:cursor-grabbing" : "opacity-40",
                  )}>
                  <GripVertical className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  {editing ? (
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); void saveEdit(row); }
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      aria-label={`Edit nama ${label}`} className={inputCls} />
                  ) : (
                    <>
                      <p className={cx("truncate text-sm font-bold", row.is_active ? "text-navy-700 dark:text-slate-50" : "text-slate-400 line-through dark:text-slate-500")}>
                        {row.name}
                      </p>
                      <p className="truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        Dipakai {used} {entityLabel} · Urutan {index + 1}
                      </p>
                    </>
                  )}
                </div>
                {!editing && (
                  <span className={cx(
                    "hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold min-[420px]:inline-flex",
                    row.is_active
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                  )}>
                    {row.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                )}
                {editing ? (
                  <>
                    <button type="button" disabled={busy || !editName.trim()} onClick={() => void saveEdit(row)}
                      aria-label="Simpan" title="Simpan (Enter)"
                      className={cx(iconBtn, "border-blue-600 bg-blue-600 text-white hover:bg-blue-700 dark:border-blue-600 dark:text-white dark:hover:bg-blue-700")}>
                      <Check className="h-4 w-4" />
                    </button>
                    <button type="button" disabled={busy} onClick={() => setEditingId(null)}
                      aria-label="Batal" title="Batal (Esc)" className={iconBtn}>
                      <X className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={busy || index === 0} aria-label={`Naikkan ${row.name}`} title="Naik"
                      onClick={() => void run(() => moveMaster(kind, row.id, -1))} className={cx(iconBtn, "hidden min-[420px]:inline-flex")}>
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" disabled={busy || index === allRows.length - 1} aria-label={`Turunkan ${row.name}`} title="Turun"
                      onClick={() => void run(() => moveMaster(kind, row.id, 1))} className={cx(iconBtn, "hidden min-[420px]:inline-flex")}>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button type="button" disabled={busy} aria-label={`Edit ${row.name}`} title="Edit"
                      onClick={() => { setEditingId(row.id); setEditName(row.name); setError(""); }} className={iconBtn}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" disabled={busy}
                      aria-label={`${row.is_active ? "Nonaktifkan" : "Aktifkan"} ${row.name}`}
                      title={row.is_active ? "Nonaktifkan" : "Aktifkan"}
                      onClick={() => void run(() => saveMaster(kind, { id: row.id, name: row.name, is_active: !row.is_active }))}
                      className={iconBtn}>
                      {row.is_active ? <Ban className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                    </button>
                    <button type="button" disabled={busy} aria-label={`Hapus ${row.name}`} title="Hapus"
                      onClick={() => void remove(row)}
                      className={cx(iconBtn, "border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40")}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
              {/* Panah cadangan HP sempit */}
              {!editing && (
                <div className="flex gap-1.5 pb-1 pl-10 min-[420px]:hidden">
                  <button type="button" disabled={busy || index === 0} aria-label={`Naikkan ${row.name}`}
                    onClick={() => void run(() => moveMaster(kind, row.id, -1))}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[11px] border border-slate-300 text-xs font-bold text-slate-600 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300">
                    <ArrowUp className="h-3.5 w-3.5" /> Naik
                  </button>
                  <button type="button" disabled={busy || index === allRows.length - 1} aria-label={`Turunkan ${row.name}`}
                    onClick={() => void run(() => moveMaster(kind, row.id, 1))}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[11px] border border-slate-300 text-xs font-bold text-slate-600 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300">
                    <ArrowDown className="h-3.5 w-3.5" /> Turun
                  </button>
                </div>
              )}
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {allRows.length === 0
              ? `Belum ada ${label}. Tambahkan lewat kolom di atas.`
              : `Tidak ada ${label} yang cocok dengan pencarian/filter.`}
          </li>
        )}
      </ul>
    </div>
  );
}

export function ProductMasterManager() {
  return <CatalogMasterManager initialScope="product" />;
}

export function ServiceMasterManager() {
  return <CatalogMasterManager initialScope="service" />;
}
