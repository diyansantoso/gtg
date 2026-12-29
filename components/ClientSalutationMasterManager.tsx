"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Btn, ErrorBox, inputCls } from "./ui";
import { normalizeClientSalutation } from "../lib/client";
import { useStore } from "../lib/store";
import { cx } from "../lib/utils";

/** Panel kelola master sapaan pelanggan (khusus admin). */
export function ClientSalutationMasterManager() {
  const {
    db, salutationMasterError,
    saveClientSalutationMaster, deleteClientSalutationMaster, moveClientSalutationMaster,
  } = useStore();
  const rows = db.clientSalutations || [];
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const usage = useMemo(() => {
    const map = new Map<string, number>();
    for (const client of db.clients) {
      const key = normalizeClientSalutation(client.salutation).toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [db.clients]);

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError("");
    const res = await action();
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan.");
    return res.ok;
  }

  async function add() {
    if (!newName.trim()) return;
    if (await run(() => saveClientSalutationMaster({ name: newName }))) setNewName("");
  }

  if (salutationMasterError) {
    return (
      <div className="space-y-3">
        <ErrorBox text={salutationMasterError} />
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Form pelanggan tetap bisa memakai Bapak, Ibu, Kak, Bapak/Ibu, dan Tanpa Sapaan selama SQL belum dijalankan.
        </p>
      </div>
    );
  }

  const smallBtn = "inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800";

  return (
    <section className="min-w-0">
      <h4 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Sapaan Pelanggan</h4>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
        Contoh tambahan: Mr., Mrs., Ms., Pak, Bu, Mas, Mbak, atau Om. Ganti nama ikut memperbarui pelanggan yang memakainya. Sapaan yang masih dipakai tidak bisa dihapus — nonaktifkan saja.
      </p>
      <div className="mt-3 flex gap-2">
        <input value={newName} onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }}
          placeholder="Sapaan baru… cth. Mr." aria-label="Nama sapaan baru" className={inputCls} />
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
                      aria-label="Edit nama sapaan" className={inputCls} />
                  ) : (
                    <>
                      <p className={cx("break-words text-sm font-bold", row.is_active ? "text-navy-700 dark:text-slate-50" : "text-slate-400 line-through dark:text-slate-500")}>{row.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Dipakai {used} pelanggan · {row.is_active ? "Aktif" : "Nonaktif"}</p>
                    </>
                  )}
                </div>
                {editing ? (
                  <>
                    <button type="button" disabled={busy || !editName.trim()} className={smallBtn}
                      onClick={() => void run(() => saveClientSalutationMaster({ id: row.id, name: editName, is_active: row.is_active })).then((ok) => { if (ok) setEditingId(null); })}>Simpan</button>
                    <button type="button" disabled={busy} onClick={() => setEditingId(null)} className={smallBtn}>Batal</button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={busy || index === 0} aria-label={`Naikkan ${row.name}`} title="Naik"
                      onClick={() => void run(() => moveClientSalutationMaster(row.id, -1))} className={smallBtn}><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" disabled={busy || index === rows.length - 1} aria-label={`Turunkan ${row.name}`} title="Turun"
                      onClick={() => void run(() => moveClientSalutationMaster(row.id, 1))} className={smallBtn}><ArrowDown className="h-3.5 w-3.5" /></button>
                    <button type="button" disabled={busy} aria-label={`Edit ${row.name}`} title="Edit"
                      onClick={() => { setEditingId(row.id); setEditName(row.name); setError(""); }} className={smallBtn}><Pencil className="h-3.5 w-3.5" /> Edit</button>
                    <button type="button" disabled={busy} className={smallBtn}
                      onClick={() => void run(() => saveClientSalutationMaster({ id: row.id, name: row.name, is_active: !row.is_active }))}>
                      {row.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    <button type="button" disabled={busy} aria-label={`Hapus ${row.name}`} title="Hapus"
                      onClick={() => {
                        if (!confirm(`Hapus sapaan "${row.name}" permanen?${used > 0 ? ` Saat ini masih dipakai ${used} pelanggan, jadi penghapusan akan ditolak.` : ""}`)) return;
                        void run(() => deleteClientSalutationMaster(row.id));
                      }}
                      className={cx(smallBtn, "border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40")}>
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {rows.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">Belum ada sapaan. Tambahkan lewat kolom di atas.</li>}
      </ul>
    </section>
  );
}
