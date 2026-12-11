"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { invoiceSummary, useStore } from "../../lib/store";
import { formatDateId, formatRp, invoiceNoLabel } from "../../lib/utils";

export default function NotaPage() {
  const { db } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "-";
  const rows = useMemo(() => db.invoices
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }))
    .filter(({ inv, sum }) => {
      if (status && sum.status !== status) return false;
      const q = search.trim().toLowerCase();
      return !q || [invoiceNoLabel(inv.no), String(inv.no), clientName(inv.client_id)].join(" ").toLowerCase().includes(q);
    }), [db, search, status]);

  return (
    <Shell>
      <PageTitle title="Invoice" subtitle="Semua invoice GTG Computer beserta status pembayarannya."
        action={<Link href="/invoice/baru"><Btn><Plus className="h-4 w-4" /> Buat Invoice</Btn></Link>} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor invoice / pelanggan…" className={`${inputCls} pl-9`} />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} sm:w-48`} aria-label="Filter status">
          <option value="">Semua status</option>
          <option value="lunas">Lunas</option><option value="dp">DP</option>
          <option value="belum_lunas">Belum Lunas</option><option value="batal">Batal</option>
        </select>
      </div>
      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2">
          {rows.map(({ inv, sum }) => (
            <div key={inv.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/invoice/detail/${inv.id}`} className="min-w-0 flex-1 hover:opacity-80">
                  <p className="font-mono font-extrabold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{clientName(inv.client_id)}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{formatDateId(inv.issue_date)}{inv.due_date ? ` · jatuh tempo ${formatDateId(inv.due_date)}` : ""}</p>
                </Link>
                {sum.status !== "batal" ? (
                  <Link href={`/invoice/edit/${inv.id}`} aria-label={`Edit invoice ${invoiceNoLabel(inv.no)}`} title="Edit invoice"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Pencil className="h-4 w-4" /> Edit
                  </Link>
                ) : (
                  <span title="Aktifkan invoice dulu untuk mengedit" aria-label={`Invoice ${invoiceNoLabel(inv.no)} batal, aktifkan dulu untuk mengedit`}
                    className="inline-flex min-h-[44px] shrink-0 cursor-not-allowed items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm font-bold text-slate-400 dark:text-slate-500 opacity-60">
                    <Pencil className="h-4 w-4" /> Edit
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                <StatusBadge status={sum.status} />
                <div className="shrink-0 text-right">
                  <p className="whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
                  {sum.remaining > 0 && sum.status !== "batal" && <p className="whitespace-nowrap text-xs font-semibold text-red-600 dark:text-red-400">sisa {formatRp(sum.remaining)}</p>}
                </div>
              </div>
            </div>
          ))}
          {rows.length === 0 && <Empty text="Tidak ada invoice yang cocok." />}
        </CardBody>
      </Card>
    </Shell>
  );
}
