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
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor invoice / pelanggan…" className={`${inputCls} pl-9`} />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} sm:w-48`} aria-label="Filter status">
          <option value="">Semua status</option>
          <option value="lunas">Lunas</option><option value="dp">DP</option>
          <option value="belum_lunas">Belum Lunas</option><option value="batal">Batal</option>
        </select>
      </div>
      <Card>
        <CardBody className="space-y-3">
          {rows.map(({ inv, sum }) => (
            <div key={inv.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0">
              <Link href={`/invoice/detail/${inv.id}`} className="min-w-0 flex-1 hover:opacity-80">
                <p className="font-mono font-extrabold text-navy-700">{invoiceNoLabel(inv.no)}</p>
                <p className="truncate text-xs text-slate-500">{clientName(inv.client_id)} · {formatDateId(inv.issue_date)}{inv.due_date ? ` · jatuh tempo ${formatDateId(inv.due_date)}` : ""}</p>
              </Link>
              <div className="flex items-start gap-3">
                <div className="text-right">
                  <StatusBadge status={sum.status} />
                  <p className="mt-1 font-extrabold text-navy-700">{formatRp(sum.total)}</p>
                  {sum.remaining > 0 && sum.status !== "batal" && <p className="text-xs font-semibold text-red-600">sisa {formatRp(sum.remaining)}</p>}
                </div>
                {sum.status !== "batal" ? (
                  <Link href={`/invoice/edit/${inv.id}`} aria-label={`Edit invoice ${invoiceNoLabel(inv.no)}`} title="Edit invoice"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100">
                    <Pencil className="h-4 w-4" /> Edit
                  </Link>
                ) : (
                  <span title="Aktifkan invoice dulu untuk mengedit" aria-label={`Invoice ${invoiceNoLabel(inv.no)} batal, aktifkan dulu untuk mengedit`}
                    className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-400 opacity-60">
                    <Pencil className="h-4 w-4" /> Edit
                  </span>
                )}
              </div>
            </div>
          ))}
          {rows.length === 0 && <Empty text="Tidak ada invoice yang cocok." />}
        </CardBody>
      </Card>
    </Shell>
  );
}
