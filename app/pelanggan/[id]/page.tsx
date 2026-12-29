"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { Shell } from "../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle, StatusBadge } from "../../../components/ui";
import type { Client } from "../../../lib/types";
import { invoiceSummary, useStore } from "../../../lib/store";
import { ClientSharingBadge, ClientSharingField } from "../../../components/ClientSharingField";
import { ClientSalutationField } from "../../../components/ClientSalutationField";
import { ClientSecretNoteCard } from "../../../components/ClientSecretNoteCard";
import { ClientGeneralNoteCard } from "../../../components/ClientGeneralNoteCard";
import { formatDateId, formatRp, invoiceNoLabel, waNumber } from "../../../lib/utils";
import { clientCompanyName, clientDisplayName, clientSalutation, findClientDuplicate } from "../../../lib/client";

export default function PelangganDetailPage() {
  const { db, user, saveClient, deleteClient } = useStore();
  const params = useParams();
  const router = useRouter();
  const [editing, setEditing] = useState<Partial<Client> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const foundClient = db.clients.find((c) => c.id === String(params.id || ""));
  // Teknisi membuka detail pelanggan buatannya sendiri + yang
  // dibagikan admin; yang hanya admin tidak bisa dibuka.
  const client = foundClient && user && user.role !== "admin"
    && foundClient.created_by !== undefined && foundClient.created_by !== user.id
    && foundClient.shared_with_technicians === false
    ? undefined : foundClient;
  const canManage = !!client && (!user || user.role === "admin" || client.created_by === undefined || client.created_by === user.id);
  if (!client) return <Shell><PageTitle title="Pelanggan tidak ditemukan" /><Card><Empty text="Data pelanggan ini tidak ada." /></Card></Shell>;

  const work = db.work.filter((w) => w.client_id === client.id);
  const invoices = db.invoices.filter((i) => i.client_id === client.id)
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }));
  const totalTransaksi = invoices.filter(({ sum }) => sum.status !== "batal").reduce((s, x) => s + x.sum.total, 0);
  const sisa = invoices.reduce((s, x) => s + (x.sum.status === "batal" ? 0 : x.sum.remaining), 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    const duplicate = findClientDuplicate(db.clients, {
      name: editing.name, company_name: editing.company_name, whatsapp: editing.whatsapp,
    }, editing.id);
    if (duplicate && !confirm(
      `Pelanggan "${clientDisplayName(duplicate.client)}" sudah ada${duplicate.reason === "whatsapp" ? " dengan nomor WhatsApp yang sama" : ""}. Tetap simpan perubahan pelanggan ini?`
    )) return;
    setBusy(true); setError("");
    const res = await saveClient(editing as Partial<Client> & { name: string });
    setBusy(false);
    if (res.ok) setEditing(null);
    else setError(res.error || "Gagal menyimpan.");
  }

  async function remove() {
    if (!confirm(`Hapus pelanggan "${clientDisplayName(client!)}" permanen? Pelanggan yang masih punya riwayat pekerjaan/invoice/RAB/tanda terima tidak bisa dihapus agar dokumen lama tetap utuh — untuk itu gunakan Nonaktifkan di menu Pelanggan.`)) return;
    setError("");
    const res = await deleteClient(client!.id);
    if (res.ok) router.push("/pelanggan");
    else setError(res.error || "Gagal menghapus pelanggan.");
  }

  return (
    <Shell>
      <PageTitle title={client.name} subtitle={`${clientCompanyName(client) ? `${clientCompanyName(client)} · ` : ""}${client.whatsapp || "-"}${client.email ? ` · ${client.email}` : ""}${client.address ? ` · ${client.address}` : ""}`}
        action={(
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap [&>*]:w-full sm:[&>*]:w-auto [&>*]:justify-center">
            {client.whatsapp && (
              <a href={`https://wa.me/${waNumber(client.whatsapp)}`} target="_blank" rel="noreferrer"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            )}
            {canManage && <Btn variant="outline" onClick={() => setEditing(client)}><Pencil className="h-4 w-4" /> Edit</Btn>}
            {canManage && <Btn variant="outline" onClick={() => void remove()} className="!border-red-200 !text-red-600 hover:!bg-red-50 dark:!border-red-900 dark:!text-red-400 dark:hover:!bg-red-950/40"><Trash2 className="h-4 w-4" /> Hapus</Btn>}
          </div>
        )} />
      {error && !editing && <div className="mb-4"><ErrorBox text={error} /></div>}
      <p className="mb-4 flex flex-wrap items-center gap-2">
        <ClientSharingBadge shared={client.shared_with_technicians !== false} />
        <span className="inline-flex shrink-0 items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">Sapaan: {clientSalutation(client)}</span>
        {!canManage && <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pelanggan ini dibagikan admin — bisa dipakai pada dokumenmu, tetapi hanya admin yang bisa mengubahnya.</span>}
      </p>
      <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { label: "Pekerjaan", value: String(work.length) },
          { label: "Total Transaksi", value: formatRp(totalTransaksi) },
          { label: "Sisa Tagihan", value: formatRp(sisa) },
        ].map((s) => (
          <Card key={s.label}><CardBody>
            <p className="truncate text-base font-extrabold tracking-tight text-navy-700 dark:text-slate-50 min-[400px]:text-lg sm:text-xl" title={s.value}>{s.value}</p>
            <p className="text-[11px] font-semibold leading-tight text-slate-500 dark:text-slate-400 sm:text-xs">{s.label}</p>
          </CardBody></Card>
        ))}
      </div>
      <div className="mb-5"><ClientGeneralNoteCard clientId={client.id} legacyNote={client.notes} canEditHint={canManage} /></div>
      {user?.role === "admin" && <div className="mb-5"><ClientSecretNoteCard clientId={client.id} /></div>}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="Riwayat Pekerjaan" />
          <CardBody className="space-y-3">
            {work.map((w) => (
              <div key={w.id} className="min-w-0 border-b border-slate-50 dark:border-slate-800/70 pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="break-words font-semibold leading-snug text-slate-800 dark:text-slate-100">{w.description}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{formatDateId(w.work_date)} · {w.job_type}</p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <StatusBadge status={w.status} />
                  <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(w.total)}</p>
                </div>
              </div>
            ))}
            {work.length === 0 && <Empty text="Belum ada pekerjaan untuk pelanggan ini." />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Daftar Invoice" />
          <CardBody className="space-y-3">
            {invoices.map(({ inv, sum }) => (
              <Link key={inv.id} href={`/invoice/detail/${inv.id}`} className="block min-w-0 border-b border-slate-50 dark:border-slate-800/70 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-mono font-bold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                  <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateId(inv.issue_date)}{sum.remaining > 0 && sum.status !== "batal" ? <span className="font-semibold text-red-600 dark:text-red-400"> · sisa {formatRp(sum.remaining)}</span> : null}</p>
                  <StatusBadge status={sum.status} />
                </div>
              </Link>
            ))}
            {invoices.length === 0 && <Empty text="Belum ada invoice untuk pelanggan ini." />}
          </CardBody>
        </Card>
      </div>
      {editing && (
        <Modal title="Edit Pelanggan" onClose={() => setEditing(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Nama pelanggan"><input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} placeholder="Nama orang yang menandatangani" /></Field>
            <ClientSalutationField value={editing.salutation} onChange={(salutation) => setEditing({ ...editing, salutation })} />
            <Field label="Nama perusahaan / tempat (opsional)"><input value={editing.company_name || ""} onChange={(e) => setEditing({ ...editing, company_name: e.target.value || null })} className={inputCls} placeholder="cth. Villa K Berawa" /></Field>
            <Field label="WhatsApp" optional><input value={editing.whatsapp || ""} onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value || null })} className={inputCls} placeholder="08…" /></Field>
            <Field label="Email" optional><input type="email" inputMode="email" value={editing.email || ""} onChange={(e) => setEditing({ ...editing, email: e.target.value || null })} className={inputCls} placeholder="cth. owner@villa.com" /></Field>
            <Field label="Alamat" optional><textarea rows={2} value={editing.address || ""} onChange={(e) => setEditing({ ...editing, address: e.target.value || null })} className={inputCls} /></Field>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Catatan Umum diisi dari kartu Catatan Umum di halaman ini (tersimpan terenkripsi).</p>
            <ClientSharingField shared={editing.shared_with_technicians !== false}
              onChange={(shared) => setEditing({ ...editing, shared_with_technicians: shared })}
              privateLabel={user?.role === "admin" ? "Hanya Admin" : "Hanya Saya"} />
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
