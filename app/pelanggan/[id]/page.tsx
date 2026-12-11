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
      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { label: "Pekerjaan", value: String(work.length) },
          { label: "Total Transaksi", value: formatRp(totalTransaksi) },
          { label: "Sisa Tagihan", value: formatRp(sisa) },
        ].map((s) => (
          <Card key={s.label}><CardBody>
            <p className="truncate text-lg font-extrabold text-navy-700 dark:text-slate-50 sm:text-xl">{s.value}</p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{s.label}</p>
          </CardBody></Card>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Riwayat Pekerjaan" />
          <CardBody className="space-y-3">
            {work.map((w) => (
              <div key={w.id} className="flex items-start justify-between gap-3 border-b border-slate-50 dark:border-slate-800/70 pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{w.description}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateId(w.work_date)} · {w.job_type}</p>
                </div>
                <div className="shrink-0 text-right"><StatusBadge status={w.status} /><p className="mt-1 text-sm font-bold text-navy-700 dark:text-slate-50">{formatRp(w.total)}</p></div>
              </div>
            ))}
            {work.length === 0 && <Empty text="Belum ada pekerjaan untuk pelanggan ini." />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Daftar Invoice" />
          <CardBody className="space-y-3">
            {invoices.map(({ inv, sum }) => (
              <Link key={inv.id} href={`/invoice/detail/${inv.id}`} className="flex items-start justify-between gap-3 border-b border-slate-50 dark:border-slate-800/70 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                <div>
                  <p className="font-mono font-bold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateId(inv.issue_date)}</p>
                </div>
                <div className="text-right">
                  <StatusBadge status={sum.status} />
                  <p className="mt-1 text-sm font-bold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
                  {sum.remaining > 0 && sum.status !== "batal" && <p className="text-xs font-semibold text-red-600 dark:text-red-400">sisa {formatRp(sum.remaining)}</p>}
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
