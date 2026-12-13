"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, UserX, UserCheck } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle } from "../../components/ui";
import { invoiceSummary, useStore } from "../../lib/store";
import type { Client } from "../../lib/types";
import { formatRp } from "../../lib/utils";

export default function PelangganPage() {
  const { db, saveClient } = useStore();
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Partial<Client> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => db.clients
    .filter((c) => showInactive || c.is_active)
    .filter((c) => {
      const q = search.trim().toLowerCase();
      return !q || [c.name, c.whatsapp || "", c.address || ""].join(" ").toLowerCase().includes(q);
    })
    .map((c) => {
      const invoices = db.invoices.filter((i) => i.client_id === c.id);
      const remaining = invoices.reduce((s, inv) => {
        const sum = invoiceSummary(db, inv);
        return s + (sum.status === "batal" ? 0 : sum.remaining);
      }, 0);
      return { c, workCount: db.work.filter((w) => w.client_id === c.id).length, invoiceCount: invoices.length, remaining };
    }), [db, search, showInactive]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name) return;
    setBusy(true); setError("");
    const res = await saveClient(editing as Partial<Client> & { name: string });
    setBusy(false);
    if (res.ok) setEditing(null);
    else setError(res.error || "Gagal menyimpan.");
  }

  return (
    <Shell>
      <PageTitle title="Pelanggan" subtitle="Data pelanggan GTG Computer beserta riwayat dan sisa tagihannya."
        action={<Btn onClick={() => setEditing({ is_active: true })}><Plus className="h-4 w-4" /> Tambah Pelanggan</Btn>} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / WhatsApp / alamat…" className={`${inputCls} pl-9`} />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4" />
          Tampilkan nonaktif
        </label>
      </div>
      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2">
          {rows.map(({ c, workCount, invoiceCount, remaining }) => (
            <div key={c.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/pelanggan/${c.id}`} className="min-w-0 break-words font-bold text-navy-700 dark:text-slate-50 hover:underline">{c.name}</Link>
                  {!c.is_active && <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">Nonaktif</span>}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{c.whatsapp || "-"}{c.address ? ` · ${c.address}` : ""}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500">{workCount} pekerjaan · {invoiceCount} invoice</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                {remaining > 0 && <span className="mr-auto whitespace-nowrap text-sm font-bold text-red-600 dark:text-red-400">sisa {formatRp(remaining)}</span>}
                <button type="button" onClick={() => setEditing(c)} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button type="button" onClick={() => void saveClient({ ...c, is_active: !c.is_active })}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  {c.is_active ? <><UserX className="h-3.5 w-3.5" /> Nonaktifkan</> : <><UserCheck className="h-3.5 w-3.5" /> Aktifkan</>}
                </button>
              </div>
            </div>
          ))}
          {rows.length === 0 && <Empty text="Tidak ada pelanggan yang cocok." />}
        </CardBody>
      </Card>

      {editing && (
        <Modal title={editing.id ? "Edit Pelanggan" : "Tambah Pelanggan"} onClose={() => setEditing(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Nama pelanggan"><input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} /></Field>
            <Field label="WhatsApp" optional><input value={editing.whatsapp || ""} onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value || null })} className={inputCls} placeholder="08…" /></Field>
            <Field label="Alamat" optional><textarea rows={2} value={editing.address || ""} onChange={(e) => setEditing({ ...editing, address: e.target.value || null })} className={inputCls} /></Field>
            <Field label="Catatan" optional><textarea rows={2} value={editing.notes || ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value || null })} className={inputCls} /></Field>
            <ErrorBox text={error} />
            <FormActions>
              <Btn type="submit" variant="navy" disabled={busy} className="flex-1">{busy ? "Menyimpan…" : "Simpan Pelanggan"}</Btn>
              <Btn variant="outline" onClick={() => setEditing(null)}>Batal</Btn>
            </FormActions>
          </form>
        </Modal>
      )}
    </Shell>
  );
}
