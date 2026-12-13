"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { rabSummary, useStore } from "../../lib/store";
import { formatDateId, formatRp, rabNoLabel } from "../../lib/utils";

export default function RabPage() {
  const { db, rabsError } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "-";
  const rows = useMemo(() => db.rabs
    .map((rab) => ({ rab, sum: rabSummary(db, rab) }))
    .filter(({ rab }) => {
      if (status && rab.status !== status) return false;
      const q = search.trim().toLowerCase();
      return !q || [rabNoLabel(rab.no), String(rab.no), rab.title, clientName(rab.client_id)].join(" ").toLowerCase().includes(q);
    }), [db, search, status]);

  return (
    <Shell>
      <PageTitle title="RAB" subtitle="Rencana Anggaran Biaya — penawaran harga untuk pelanggan sebelum pekerjaan dimulai."
        action={<Link href="/rab/baru"><Btn><Plus className="h-4 w-4" /> Buat RAB</Btn></Link>} />
      {rabsError && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {rabsError}
        </p>
      )}
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor RAB / perihal / pelanggan…" className={`${inputCls} pl-9`} />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} sm:w-48`} aria-label="Filter status">
          <option value="">Semua status</option>
          <option value="draft">Draft</option><option value="terkirim">Terkirim</option>
          <option value="disetujui">Disetujui</option><option value="batal">Batal</option>
        </select>
      </div>
      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2">
          {rows.map(({ rab, sum }) => (
            <div key={rab.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/rab/detail/${rab.id}`} className="min-w-0 flex-1 hover:opacity-80">
                  <p className="font-mono font-extrabold text-navy-700 dark:text-slate-50">{rabNoLabel(rab.no)}</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{rab.title}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{clientName(rab.client_id)}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {formatDateId(rab.issue_date)}{rab.valid_until ? ` · berlaku s.d. ${formatDateId(rab.valid_until)}` : ""}
                    {rab.invoice_id ? " · sudah jadi invoice" : ""}
                  </p>
                </Link>
                <Link href={`/rab/edit/${rab.id}`} aria-label={`Edit RAB ${rabNoLabel(rab.no)}`} title="Edit RAB"
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Pencil className="h-4 w-4" /> Edit
                </Link>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                <StatusBadge status={rab.status} />
                <p className="shrink-0 whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
              </div>
            </div>
          ))}
          {rows.length === 0 && <Empty text={rabsError ? "RAB belum bisa dimuat. Jalankan SQL RAB dulu, lalu muat ulang." : "Belum ada RAB. Buat RAB pertama untuk penawaran pelanggan."} />}
        </CardBody>
      </Card>
    </Shell>
  );
}
