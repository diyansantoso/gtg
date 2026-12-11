"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Shell } from "../../../components/Shell";
import { Card, CardBody, CardHeader, Empty, PageTitle, StatusBadge } from "../../../components/ui";
import { invoiceSummary, useStore } from "../../../lib/store";
import { formatDateId, formatRp, invoiceNoLabel, waNumber } from "../../../lib/utils";

export default function PelangganDetailPage() {
  const { db } = useStore();
  const params = useParams();
  const client = db.clients.find((c) => c.id === String(params.id || ""));
  if (!client) return <Shell><PageTitle title="Pelanggan tidak ditemukan" /><Card><Empty text="Data pelanggan ini tidak ada." /></Card></Shell>;

  const work = db.work.filter((w) => w.client_id === client.id);
  const invoices = db.invoices.filter((i) => i.client_id === client.id)
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }));
  const totalTransaksi = invoices.filter(({ sum }) => sum.status !== "batal").reduce((s, x) => s + x.sum.total, 0);
  const sisa = invoices.reduce((s, x) => s + (x.sum.status === "batal" ? 0 : x.sum.remaining), 0);

  return (
    <Shell>
      <PageTitle title={client.name} subtitle={`${client.whatsapp || "-"}${client.address ? ` · ${client.address}` : ""}`}
        action={client.whatsapp ? (
          <a href={`https://wa.me/${waNumber(client.whatsapp)}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
        ) : undefined} />
      {client.notes && <p className="mb-4 rounded-xl bg-sky-50 dark:bg-sky-950/40 px-4 py-3 text-sm text-sky-800 dark:text-sky-200">{client.notes}</p>}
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
    </Shell>
  );
}
