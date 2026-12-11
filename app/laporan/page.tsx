"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, PageTitle, StatusBadge } from "../../components/ui";
import { invoiceSummary, useStore } from "../../lib/store";
import { addDaysISO, downloadCsv, formatDateId, formatRp, invoiceNoLabel, todayISO } from "../../lib/utils";

function BarChart({ data }: { data: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2" role="img" aria-label="Grafik batang pendapatan">
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-bold text-slate-500">{d.value ? formatRp(d.value).replace("Rp", "") : ""}</span>
          <div className="w-full rounded-t-lg bg-brand transition-all" style={{ height: `${Math.max(4, (d.value / max) * 120)}px` }} />
          <span className="text-[11px] font-semibold text-slate-500">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function LaporanPage() {
  const { db } = useStore();
  const today = todayISO();
  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "-";

  const last7 = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(today, i - 6);
    const value = db.payments.filter((p) => p.paid_at === date).reduce((s, p) => s + p.amount, 0);
    const d = new Date(date + "T00:00:00");
    return { label: `${d.getDate()}/${d.getMonth() + 1}`, value };
  }), [db.payments, today]);

  const sumRange = (from: string, to: string) =>
    db.payments.filter((p) => p.paid_at >= from && p.paid_at <= to).reduce((s, p) => s + p.amount, 0);
  const monthStart = today.slice(0, 8) + "01";
  const income = {
    today: sumRange(today, today),
    week: sumRange(addDaysISO(today, -6), today),
    month: sumRange(monthStart, today),
  };

  const byJob = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    db.work.forEach((w) => {
      const cur = map.get(w.job_type) || { count: 0, total: 0 };
      map.set(w.job_type, { count: cur.count + 1, total: cur.total + w.total });
    });
    return Array.from(map.entries()).sort((a, b) => b[1].count - a[1].count);
  }, [db.work]);

  const piutang = db.invoices
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }))
    .filter(({ sum }) => sum.status === "belum_lunas" || sum.status === "dp")
    .sort((a, b) => a.inv.issue_date.localeCompare(b.inv.issue_date));
  const ageDays = (iso: string) => Math.max(0, Math.floor((new Date(today).getTime() - new Date(iso).getTime()) / 86400000));

  function exportWork() {
    downloadCsv("catatan-pekerjaan.csv", [
      ["Tanggal", "Pelanggan", "Jenis", "Deskripsi", "Perangkat", "Status", "Biaya Jasa", "Biaya Sparepart", "Total", "Metode Bayar"],
      ...db.work.map((w) => [w.work_date, clientName(w.client_id), w.job_type, w.description, w.device || "", w.status, String(w.service_fee), String(w.parts_cost), String(w.total), w.payment_method || ""]),
    ]);
  }
  function exportInvoices() {
    downloadCsv("nota.csv", [
      ["Nomor", "Tanggal", "Jatuh Tempo", "Pelanggan", "Total", "Dibayar", "Sisa", "Status"],
      ...db.invoices.map((inv) => {
        const s = invoiceSummary(db, inv);
        return [invoiceNoLabel(inv.no), inv.issue_date, inv.due_date || "", clientName(inv.client_id), String(s.total), String(s.paid), String(s.remaining), s.status];
      }),
    ]);
  }

  return (
    <Shell>
      <PageTitle title="Laporan" subtitle="Pendapatan, jenis pekerjaan, dan piutang GTG Computer."
        action={
          <div className="flex gap-2">
            <Btn variant="outline" onClick={exportWork}><Download className="h-4 w-4" /> CSV Pekerjaan</Btn>
            <Btn variant="outline" onClick={exportInvoices}><Download className="h-4 w-4" /> CSV Nota</Btn>
          </div>
        } />
      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { label: "Pendapatan Hari Ini", value: income.today },
          { label: "7 Hari Terakhir", value: income.week },
          { label: "Bulan Ini", value: income.month },
        ].map((s) => (
          <Card key={s.label}><CardBody>
            <p className="truncate text-lg font-extrabold text-navy-700 sm:text-2xl">{formatRp(s.value)}</p>
            <p className="text-xs font-semibold text-slate-500">{s.label}</p>
          </CardBody></Card>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Pendapatan 7 Hari Terakhir" subtitle="Berdasarkan pembayaran yang masuk." />
          <CardBody><BarChart data={last7} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Pekerjaan per Jenis" />
          <CardBody className="space-y-2.5">
            {byJob.map(([type, v]) => (
              <div key={type} className="flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-700">{type}</span>
                <span className="text-slate-500">{v.count} pekerjaan · <b className="text-navy-700">{formatRp(v.total)}</b></span>
              </div>
            ))}
            {byJob.length === 0 && <Empty text="Belum ada catatan pekerjaan." />}
          </CardBody>
        </Card>
      </div>
      <Card className="mt-5">
        <CardHeader title="Piutang (Nota Belum Lunas)" subtitle={`Total sisa ${formatRp(piutang.reduce((s, x) => s + x.sum.remaining, 0))}`} />
        <CardBody className="space-y-3">
          {piutang.map(({ inv, sum }) => (
            <Link key={inv.id} href={`/nota/detail/${inv.id}`} className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0 hover:opacity-80">
              <div>
                <p className="font-mono font-bold text-navy-700">{invoiceNoLabel(inv.no)}</p>
                <p className="text-xs text-slate-500">{clientName(inv.client_id)} · terbit {formatDateId(inv.issue_date)} · umur {ageDays(inv.issue_date)} hari{inv.due_date ? ` · jatuh tempo ${formatDateId(inv.due_date)}` : ""}</p>
              </div>
              <div className="text-right">
                <StatusBadge status={sum.status} />
                <p className="mt-1 font-extrabold text-red-600">sisa {formatRp(sum.remaining)}</p>
              </div>
            </Link>
          ))}
          {piutang.length === 0 && <Empty text="Tidak ada piutang. Semua nota lunas." />}
        </CardBody>
      </Card>
    </Shell>
  );
}
