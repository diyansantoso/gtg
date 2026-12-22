"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Btn, ErrorBox, inputCls } from "./ui";
import { useStore } from "../lib/store";
import type { CatalogMaster, CatalogMasterKind } from "../lib/types";
import { cx } from "../lib/utils";

type MasterRow = CatalogMaster;
export type MasterScope = "product" | "service";

function MasterSection({ scope, kind, title, rows }: {
  scope: MasterScope; kind: CatalogMasterKind; title: string; rows: MasterRow[];
}) {
  const store = useStore();
  const { db } = store;
  const saveMaster = scope === "product" ? store.saveProductMaster : store.saveServiceMaster;
  const deleteMaster = scope === "product" ? store.deleteProductMaster : store.deleteServiceMaster;
  const moveMaster = scope === "product" ? store.moveProductMaster : store.moveServiceMaster;
  const entityLabel = scope === "product" ? "produk" : "jasa";
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = kind === "category" ? "kategori" : "satuan";

  const usage = useMemo(() => {
    const map = new Map<string, number>();
    const entities = scope === "product" ? db.products : db.services;
    for (const p of entities) {
      const key = (kind === "category" ? p.category : p.unit).trim().toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [db.products, db.services, scope, kind]);

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError("");
    const res = await action();
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan.");
    return res.ok;
  }

  async function add() {
    if (!newName.trim()) return;
    if (await run(() => saveMaster(kind, { name: newName }))) setNewName("");
  }

  async function saveEdit(row: MasterRow) {
    if (await run(() => saveMaster(kind, { id: row.id, name: editName, is_active: row.is_active }))) {
      setEditingId(null);
    }
  }

  async function remove(row: MasterRow) {
    const used = usage.get(row.name.trim().toLowerCase()) || 0;
    if (!confirm(`Hapus ${label} "${row.name}" permanen?${used > 0 ? ` Saat ini masih dipakai ${used} ${entityLabel}, jadi penghapusan akan ditolak.` : ""}`)) return;
    await run(() => deleteMaster(kind, row.id));
  }

  const smallBtn = "inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800";

  return (
    <section className="min-w-0">
      <h4 className="text-base font-extrabold text-navy-700 dark:text-slate-50">{title}</h4>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
        Ganti nama ikut memperbarui {entityLabel} yang memakainya. Yang masih dipakai {entityLabel} tidak bisa dihapus — nonaktifkan saja.
      </p>
      <div className="mt-3 flex gap-2">
        <input value={newName} onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }}
          placeholder={`Nama ${label} baru…`} aria-label={`Nama ${label} baru`} className={inputCls} />
        <Btn onClick={() => void add()} disabled={busy || !newName.trim()} className="shrink-0">
          <Plus className="h-4 w-4" /> Tambah
        </Btn>
      </div>
      {error && <div className="mt-3"><ErrorBox text={error} /></div>}
      <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {rows.map((row, index) => {
          const used = usage.get(row.name.trim().toLowerCase()) || 0;
          const editing = editingId === row.id;
          return (
            <li key={row.id} className="min-w-0 px-3 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1 basis-40">
                  {editing ? (
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus
                      aria-label={`Edit nama ${label}`} className={inputCls} />
                  ) : (
                    <>
                      <p className={cx("break-words text-sm font-bold", row.is_active ? "text-navy-700 dark:text-slate-50" : "text-slate-400 line-through dark:text-slate-500")}>
                        {row.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Dipakai {used} {entityLabel} · {row.is_active ? "Aktif" : "Nonaktif"}
                      </p>
                    </>
                  )}
                </div>
                {editing ? (
                  <>
                    <button type="button" disabled={busy || !editName.trim()} onClick={() => void saveEdit(row)} className={smallBtn}>Simpan</button>
                    <button type="button" disabled={busy} onClick={() => setEditingId(null)} className={smallBtn}>Batal</button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={busy || index === 0} aria-label={`Naikkan ${row.name}`} title="Naik"
                      onClick={() => void run(() => moveMaster(kind, row.id, -1))} className={smallBtn}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" disabled={busy || index === rows.length - 1} aria-label={`Turunkan ${row.name}`} title="Turun"
                      onClick={() => void run(() => moveMaster(kind, row.id, 1))} className={smallBtn}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" disabled={busy} aria-label={`Edit ${row.name}`} title="Edit"
                      onClick={() => { setEditingId(row.id); setEditName(row.name); setError(""); }} className={smallBtn}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button type="button" disabled={busy}
                      onClick={() => void run(() => saveMaster(kind, { id: row.id, name: row.name, is_active: !row.is_active }))}
                      className={smallBtn}>
                      {row.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    <button type="button" disabled={busy} aria-label={`Hapus ${row.name}`} title="Hapus"
                      onClick={() => void remove(row)}
                      className={cx(smallBtn, "border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40")}>
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada {label}. Tambahkan lewat kolom di atas.
          </li>
        )}
      </ul>
    </section>
  );
}

/** Panel kelola master kategori & satuan katalog (khusus admin). */
export function CatalogMasterManager({ scope }: { scope: MasterScope }) {
  const { db, productMasterError, serviceMasterError } = useStore();
  const masterError = scope === "product" ? productMasterError : serviceMasterError;
  const entityLabel = scope === "product" ? "produk" : "jasa";
  const scopeLabel = scope === "product" ? "Produk" : "Jasa";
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
    <div className="grid gap-6 lg:grid-cols-2">
      <MasterSection scope={scope} kind="category" title={`Kategori ${scopeLabel}`}
        rows={(scope === "product" ? db.productCategories : db.serviceCategories) || []} />
      <MasterSection scope={scope} kind="unit" title={`Satuan ${scopeLabel}`}
        rows={(scope === "product" ? db.productUnits : db.serviceUnits) || []} />
    </div>
  );
}

export function ProductMasterManager() {
  return <CatalogMasterManager scope="product" />;
}

export function ServiceMasterManager() {
  return <CatalogMasterManager scope="service" />;
}
