"use client";

import Link from "next/link";
import { Briefcase, CalendarDays, FileText, Plus, Wallet } from "lucide-react";
import { Shell } from "../components/Shell";
import { Card, CardBody, CardHeader, Empty, PageTitle, StatusBadge } from "../components/ui";
import { invoiceSummary, useStore } from "../lib/store";
import { addDaysISO, formatDateId, formatRp, invoiceNoLabel, todayISO } from "../lib/utils";

export default function DashboardPage() {
  const { db, user } = useStore();
  const today = todayISO();
  const weekStart = addDaysISO(today, -6);
  const workToday = db.work.filter((w) => w.work_date === today);
  const workWeek = db.work.filter((w) => w.work_date >= weekStart && w.work_date <= today);
  const incomeToday = db.payments.filter((p) => p.paid_at === today).reduce((s, p) => s + p.amount, 0);
  const unpaid = db.invoices
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }))
    .filter(({ sum }) => sum.status === "belum_lunas" || sum.status === "dp");
  const unpaidTotal = unpaid.reduce((s, x) => s + x.sum.remaining, 0);
  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "-";

  const stats = [
    { label: "Pekerjaan Hari Ini", value: String(workToday.length), sub: formatDateId(today), icon: Briefcase },
    { label: "Pendapatan Hari Ini", value: formatRp(incomeToday), sub: "dari pembayaran masuk", icon: Wallet },
    { label: "Nota Belum Lunas", value: String(unpaid.length), sub: `sisa ${formatRp(unpaidTotal)}`, icon: FileText },
    { label: "Pekerjaan Minggu Ini", value: String(workWeek.length), sub: "7 hari terakhir", icon: CalendarDays },
  ];

  return (
    <Shell>
      <PageTitle title={`Halo, ${user?.name?.split(" ")[0] || ""}`} subtitle="Ringkasan pekerjaan dan nota GTG Computer hari ini." />
      <div className="mb-5 grid grid-cols-2 gap-3">
        <Link href="/pekerjaan?baru=1" className="flex items-center justify-center gap-2 rounded-2xl bg-brand px-4 py-3.5 text-sm font-bold text-white shadow-card transition hover:bg-brand-dark">
          <Plus className="h-5 w-5" /> Catat Pekerjaan
        </Link>
        <Link href="/nota/baru" className="flex items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3.5 text-sm font-bold text-white shadow-card transition hover:bg-navy-600">
          <Plus className="h-5 w-5" /> Buat Nota
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardBody>
              <s.icon className="h-6 w-6 text-brand" />
              <p className="mt-2 truncate text-xl font-extrabold text-navy-700 sm:text-2xl">{s.value}</p>
              <p className="text-sm font-semibold text-slate-600">{s.label}</p>
              <p className="text-xs text-slate-400">{s.sub}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Pekerjaan Terbaru" action={<Link href="/pekerjaan" className="text-sm font-bold text-brand hover:underline">Lihat semua</Link>} />
          <CardBody className="space-y-3">
            {db.work.slice(0, 5).map((w) => (
              <div key={w.id} className="flex items-start justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800">{w.description}</p>
                  <p className="truncate text-xs text-slate-500">{clientName(w.client_id)} · {w.job_type} · {formatDateId(w.work_date)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <StatusBadge status={w.status} />
                  <p className="mt-1 text-sm font-bold text-navy-700">{formatRp(w.total)}</p>
                </div>
              </div>
            ))}
            {db.work.length === 0 && <Empty text="Belum ada catatan pekerjaan." />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Nota Terbaru" action={<Link href="/nota" className="text-sm font-bold text-brand hover:underline">Lihat semua</Link>} />
          <CardBody className="space-y-3">
            {db.invoices.slice(0, 5).map((inv) => {
              const sum = invoiceSummary(db, inv);
              return (
                <Link key={inv.id} href={`/nota/detail/${inv.id}`} className="flex items-start justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-navy-700">{invoiceNoLabel(inv.no)}</p>
                    <p className="truncate text-xs text-slate-500">{clientName(inv.client_id)} · {formatDateId(inv.issue_date)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge status={sum.status} />
                    <p className="mt-1 text-sm font-bold text-navy-700">{formatRp(sum.total)}</p>
                  </div>
                </Link>
              );
            })}
            {db.invoices.length === 0 && <Empty text="Belum ada nota." />}
          </CardBody>
        </Card>
      </div>
    </Shell>
  );
}
