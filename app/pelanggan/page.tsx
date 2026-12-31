"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Pencil, Plus, Search, Settings2, Trash2, UserX, UserCheck, Users, X } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { SortMenu, SortableTh, useSortPreference } from "../../components/SortControls";
import { sortRows, type SortColumn } from "../../lib/sort";
import { ClientSharingBadge, ClientSharingField } from "../../components/ClientSharingField";
import { ClientSalutationField } from "../../components/ClientSalutationField";
import { ClientSalutationMasterManager } from "../../components/ClientSalutationMasterManager";
import { invoiceSummary, useStore } from "../../lib/store";
import type { Client } from "../../lib/types";
import { cx, formatRp } from "../../lib/utils";
import { clientCompanyName, clientDisplayName, clientSalutation, clientSearchText, findClientDuplicate } from "../../lib/client";

type Row = { c: Client; workCount: number; invoiceCount: number; remaining: number };

export default function PelangganPage() {
  const { db, user, saveClient, deleteClient, bulkSetClientSharing } = useStore();
  const isAdmin = user?.role === "admin";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Partial<Client> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useViewMode("pelanggan");
  const [managingSalutations, setManagingSalutations] = useState(false);

  const sortColumns: SortColumn<Row>[] = [
    { key: "nama", label: "Nama Pelanggan", value: ({ c }) => c.name },
    { key: "perusahaan", label: "Perusahaan / Tempat", value: ({ c }) => clientCompanyName(c) },
    { key: "whatsapp", label: "WhatsApp", value: ({ c }) => c.whatsapp },
    { key: "riwayat", label: "Riwayat", kind: "angka", ascLabel: "Paling sedikit dulu", descLabel: "Paling banyak dulu", value: ({ workCount, invoiceCount }) => workCount + invoiceCount },
    { key: "sisa", label: "Sisa Tagihan", kind: "angka", alignRight: true, value: ({ remaining }) => remaining },
    { key: "terdaftar", label: "Tanggal Terdaftar", kind: "tanggal", value: ({ c }) => c.created_at },
  ];
  const sortPref = useSortPreference("pelanggan", sortColumns);
  const filteredRows = useMemo<Row[]>(() => db.clients
    // Teknisi melihat pelanggan buatannya sendiri + yang dibagikan
    // admin (bawaan dibagikan). Yang hanya admin tidak tampil.
    .filter((c) => !user || user.role === "admin" || c.created_by === undefined || c.created_by === user.id || c.shared_with_technicians !== false)
    .filter((c) => showInactive || c.is_active)
    .filter((c) => {
      const q = search.trim().toLowerCase();
      return !q || clientSearchText(c).includes(q);
    })
    .map((c) => {
      const invoices = db.invoices.filter((i) => i.client_id === c.id);
      const remaining = invoices.reduce((s, inv) => {
        const sum = invoiceSummary(db, inv);
        return s + (sum.status === "batal" ? 0 : sum.remaining);
      }, 0);
      return { c, workCount: db.work.filter((w) => w.client_id === c.id).length, invoiceCount: invoices.length, remaining };
    }), [db, user, search, showInactive]);
  const rows = useMemo(() => sortRows(filteredRows, sortColumns, sortPref.sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredRows, sortPref.sort]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    const duplicate = findClientDuplicate(db.clients, {
      name: editing.name, company_name: editing.company_name, whatsapp: editing.whatsapp,
    }, editing.id);
    if (duplicate && !confirm(
      `Pelanggan "${clientDisplayName(duplicate.client)}" sudah ada${duplicate.reason === "whatsapp" ? " dengan nomor WhatsApp yang sama" : ""}. Tetap simpan sebagai pelanggan ${editing.id ? "ini" : "baru"}?`
    )) return;
    // Konfirmasi pilihan berbagi saat pelanggan baru dibuat.
    if (!editing.id) {
      const shared = editing.shared_with_technicians !== false;
      const displayName = clientDisplayName({ name: editing.name, company_name: editing.company_name });
      const msg = shared
        ? `Pelanggan baru "${displayName}" akan DIBAGIKAN ke semua teknisi. Lanjutkan?`
        : `Pelanggan baru "${displayName}" hanya untuk ${isAdmin ? "admin" : "kamu"}, teknisi lain tidak melihatnya. Lanjutkan?`;
      if (!confirm(msg)) return;
    }
    setBusy(true); setError("");
    const res = await saveClient(editing as Partial<Client> & { name: string });
    setBusy(false);
    if (res.ok) setEditing(null);
    else setError(res.error || "Gagal menyimpan.");
  }

  async function remove(c: Client) {
    if (!confirm(`Hapus pelanggan "${clientDisplayName(c)}" permanen? Pelanggan yang masih punya riwayat pekerjaan/invoice/RAB/tanda terima tidak bisa dihapus agar dokumen lama tetap utuh — untuk itu gunakan Nonaktifkan.`)) return;
    setError("");
    const res = await deleteClient(c.id);
    if (!res.ok) setError(res.error || "Gagal menghapus pelanggan.");
  }

  const canManage = (c: Client) => isAdmin || !user || c.created_by === undefined || c.created_by === user.id;
  const visibleIds = rows.map((r) => r.c.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  function toggleSelect(id: string) {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function toggleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(visibleIds));
  }
  async function bulkShare(shared: boolean) {
    const ids = [...selected];
    if (ids.length === 0) return;
    if (!confirm(shared
      ? `Bagikan ${ids.length} pelanggan terpilih ke semua teknisi?`
      : `Jadikan ${ids.length} pelanggan terpilih hanya untuk admin? Teknisi tidak akan melihatnya lagi.`)) return;
    setBulkBusy(true); setError(""); setNotice("");
    const res = await bulkSetClientSharing(ids, shared);
    setBulkBusy(false);
    if (res.ok) {
      setSelected(new Set());
      setNotice(shared ? `${ids.length} pelanggan dibagikan ke semua teknisi.` : `${ids.length} pelanggan kini hanya untuk admin.`);
    } else setError(res.error || "Gagal mengubah berbagi pelanggan.");
  }
  const selectBox = (c: Client) => isAdmin ? (
    <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggleSelect(c.id)}
      aria-label={`Pilih ${clientDisplayName(c)}`} className="h-5 w-5 shrink-0 cursor-pointer accent-sky-600" />
  ) : null;

  const actions = (c: Client) => !canManage(c) ? (
    <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">Dibagikan admin</span>
  ) : (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => setEditing(c)} aria-label={`Edit pelanggan ${clientDisplayName(c)}`} title={`Edit pelanggan ${clientDisplayName(c)}`}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
        <Pencil className="h-3.5 w-3.5" /> Edit
      </button>
      <button type="button" onClick={() => { if (!c.is_active || confirm(`Nonaktifkan pelanggan "${clientDisplayName(c)}"? Pelanggan nonaktif disembunyikan dari daftar bawaan, riwayat dokumennya tetap utuh.`)) void saveClient({ ...c, is_active: !c.is_active }); }}
        aria-label={`${c.is_active ? "Nonaktifkan" : "Aktifkan"} ${clientDisplayName(c)}`} title={c.is_active ? `Nonaktifkan pelanggan ${clientDisplayName(c)}` : `Aktifkan pelanggan ${clientDisplayName(c)}`}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
        {c.is_active ? <><UserX className="h-3.5 w-3.5" /> Nonaktifkan</> : <><UserCheck className="h-3.5 w-3.5" /> Aktifkan</>}
      </button>
      <button type="button" onClick={() => void remove(c)} aria-label={`Hapus pelanggan ${clientDisplayName(c)}`} title={`Hapus pelanggan ${clientDisplayName(c)}`}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
        <Trash2 className="h-3.5 w-3.5" /> Hapus
      </button>
    </div>
  );

  const clientCard = ({ c, workCount, invoiceCount, remaining }: Row, big: boolean) => (
    <div key={c.id} className={cx("min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70", big ? "p-6" : "p-4")}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {selectBox(c)}
          <Link href={`/pelanggan/${c.id}`} className={cx("min-w-0 break-words font-bold text-navy-700 hover:underline dark:text-slate-50", big && "text-lg")}>{c.name}</Link>
          {!c.is_active && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">Nonaktif</span>}
          <ClientSharingBadge shared={c.shared_with_technicians !== false} />
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">Sapaan: {clientSalutation(c)}</span>
        </p>
        {clientCompanyName(c) && <p className={cx("mt-0.5 break-words font-semibold text-slate-600 dark:text-slate-300", big ? "text-sm" : "text-xs")}>{clientCompanyName(c)}</p>}
        <p className={cx("mt-0.5 truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{c.whatsapp || "-"}{c.address ? ` · ${c.address}` : ""}</p>
        <p className={cx("text-slate-400 dark:text-slate-500", big ? "text-sm" : "text-xs")}>{workCount} pekerjaan · {invoiceCount} invoice</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
        {remaining > 0 && <span className="mr-auto whitespace-nowrap text-sm font-bold text-red-600 dark:text-red-400">sisa {formatRp(remaining)}</span>}
        {actions(c)}
      </div>
    </div>
  );

  return (
    <Shell>
      <PageTitle title="Pelanggan" subtitle="Data pelanggan GTG Computer beserta riwayat dan sisa tagihannya."
        action={(
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {isAdmin && (
              <Btn variant="outline" className="w-full px-3 sm:w-auto sm:px-4" onClick={() => setManagingSalutations(true)}>
                <Settings2 className="h-4 w-4 shrink-0" /> Kelola Sapaan
              </Btn>
            )}
            <Btn className="w-full px-3 sm:w-auto sm:px-4" onClick={() => setEditing({ is_active: true, shared_with_technicians: true, salutation: "Bapak/Ibu" })}><Plus className="h-4 w-4 shrink-0" /> Tambah Pelanggan</Btn>
          </div>
        )} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / perusahaan / tempat / WhatsApp / alamat…" className={`${inputCls} pl-9`} />
        </label>
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 sm:flex-none">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4" />
            Tampilkan nonaktif
          </label>
          <SortMenu label="Pelanggan" columns={sortColumns} sort={sortPref.sort}
            onToggle={sortPref.toggle} onReset={sortPref.reset}
            notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="Pelanggan" />
        </div>
      </div>

      {error && <div className="mb-4"><ErrorBox text={error} /></div>}
      {notice && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{notice}</p>}
      {isAdmin && rows.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-3xl border border-slate-200/80 bg-white/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="h-5 w-5 cursor-pointer accent-sky-600" />
            Pilih semua
          </label>
          <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{selected.size} dipilih</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Btn variant="navy" disabled={bulkBusy || selected.size === 0} onClick={() => void bulkShare(true)} className="px-3 py-2">
              <Users className="h-4 w-4" /> Bagikan ke Semua Teknisi
            </Btn>
            <Btn variant="outline" disabled={bulkBusy || selected.size === 0} onClick={() => void bulkShare(false)} className="px-3 py-2">
              <Lock className="h-4 w-4" /> Hanya Admin
            </Btn>
            {selected.size > 0 && (
              <Btn variant="outline" disabled={bulkBusy} onClick={() => setSelected(new Set())} className="px-3 py-2">
                <X className="h-4 w-4" /> Batal Pilih
              </Btn>
            )}
          </div>
        </div>
      )}
      {(viewMode === "kartu" || viewMode === "kartu-besar") && (
        <Card><CardBody className={cx("grid gap-3", viewMode === "kartu" ? "md:grid-cols-2" : "lg:grid-cols-2")}>
          {rows.map((r) => clientCard(r, viewMode === "kartu-besar"))}
          {rows.length === 0 && <Empty text="Tidak ada pelanggan yang cocok." />}
        </CardBody></Card>
      )}
      {viewMode === "daftar" && (
        <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
          {rows.map(({ c, workCount, invoiceCount, remaining }) => (
            <div key={c.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
              {selectBox(c)}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/pelanggan/${c.id}`} className="min-w-0 truncate font-bold text-navy-700 hover:underline dark:text-slate-50">{c.name}{!c.is_active ? " · Nonaktif" : ""}</Link>
                  <ClientSharingBadge shared={c.shared_with_technicians !== false} />
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{clientCompanyName(c) ? `${clientCompanyName(c)} · ` : ""}{c.whatsapp || "-"} · {workCount} pekerjaan · {invoiceCount} invoice</p>
              </div>
              {remaining > 0 && <p className="shrink-0 whitespace-nowrap text-sm font-bold text-red-600 dark:text-red-400">sisa {formatRp(remaining)}</p>}
              <div className="shrink-0">{actions(c)}</div>
            </div>
          ))}
          {rows.length === 0 && <Empty text="Tidak ada pelanggan yang cocok." />}
        </CardBody></Card>
      )}
      {viewMode === "tabel" && (
        <Card><div className="overflow-x-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500">
                <SortableTh column={{ ...sortColumns[0], label: "Pelanggan" }} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[34%]" />
                <SortableTh column={sortColumns[2]} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[20%] md:table-cell" />
                <SortableTh column={sortColumns[3]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[20%]" />
                <SortableTh column={{ ...sortColumns[4], label: "Sisa" }} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[20%] text-right" />
                <th className="w-[148px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(({ c, workCount, invoiceCount, remaining }) => (
                <tr key={c.id} className="align-middle">
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <p className="flex flex-wrap items-center gap-2">
                      {selectBox(c)}
                      <Link href={`/pelanggan/${c.id}`} className="min-w-0 break-words font-bold leading-snug text-navy-700 hover:underline dark:text-slate-50">{c.name}</Link>
                      <ClientSharingBadge shared={c.shared_with_technicians !== false} />
                    </p>
                    {clientCompanyName(c) && <span className="block break-words text-xs font-semibold text-slate-600 dark:text-slate-300">{clientCompanyName(c)}</span>}
                    <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{!c.is_active ? "Nonaktif · " : ""}<span className="md:hidden">{c.whatsapp || "-"}</span></span>
                  </td>
                  <td className="hidden break-words px-3 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{c.whatsapp || "-"}</td>
                  <td className="break-words px-2 py-3 text-slate-600 dark:text-slate-300 sm:px-3">{workCount} kerja · {invoiceCount} inv</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right font-bold text-red-600 dark:text-red-400 sm:px-3">{remaining > 0 ? formatRp(remaining) : "-"}</td>
                  <td className="px-3 py-3 sm:px-4"><div className="flex justify-end">{actions(c)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <Empty text="Tidak ada pelanggan yang cocok." />}
        </div></Card>
      )}

      {managingSalutations && isAdmin && (
        <Modal title="Kelola Sapaan" onClose={() => setManagingSalutations(false)}>
          <ClientSalutationMasterManager />
        </Modal>
      )}

      {editing && (
        <Modal title={editing.id ? "Edit Pelanggan" : "Tambah Pelanggan"} onClose={() => setEditing(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Nama pelanggan"><input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} placeholder="Nama orang yang menandatangani" /></Field>
            <ClientSalutationField value={editing.salutation} onChange={(salutation) => setEditing({ ...editing, salutation })} />
            <Field label="Nama perusahaan / tempat (opsional)"><input value={editing.company_name || ""} onChange={(e) => setEditing({ ...editing, company_name: e.target.value || null })} className={inputCls} placeholder="cth. Villa K Berawa" /></Field>
            <Field label="WhatsApp" optional><input value={editing.whatsapp || ""} onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value || null })} className={inputCls} placeholder="08…" /></Field>
            <Field label="Email" optional><input type="email" inputMode="email" value={editing.email || ""} onChange={(e) => setEditing({ ...editing, email: e.target.value || null })} className={inputCls} placeholder="cth. owner@villa.com" /></Field>
            <Field label="Alamat" optional><textarea rows={2} value={editing.address || ""} onChange={(e) => setEditing({ ...editing, address: e.target.value || null })} className={inputCls} /></Field>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Catatan Umum diisi dari detail pelanggan sesudah tersimpan (tersimpan terenkripsi).</p>
            <ClientSharingField shared={editing.shared_with_technicians !== false}
              onChange={(shared) => setEditing({ ...editing, shared_with_technicians: shared })}
              privateLabel={isAdmin ? "Hanya Admin" : "Hanya Saya"} />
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
