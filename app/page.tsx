"use client";

import Link from "next/link";
import { AlertTriangle, Briefcase, CalendarClock, CalendarDays, Clock3, FileText, MapPin, Plus, Wallet } from "lucide-react";
import { Shell } from "../components/Shell";
import { Card, CardBody, CardHeader, Empty, PageTitle, StatusBadge } from "../components/ui";
import { invoiceSummary, useStore } from "../lib/store";
import { clientDisplayName } from "../lib/client";
import { addDaysISO, dayNameId, formatDateId, formatDurationMinutes, formatRp, invoiceNoLabel, todayISO } from "../lib/utils";

export default function DashboardPage() {
  const { db, user, schedulesError } = useStore();
  const today = todayISO();
  const weekStart = addDaysISO(today, -6);
  const workToday = db.work.filter((w) => w.work_date === today);
  const workWeek = db.work.filter((w) => w.work_date >= weekStart && w.work_date <= today);
  const incomeToday = db.payments.filter((p) => p.paid_at === today).reduce((s, p) => s + p.amount, 0);
  const unpaid = db.invoices
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }))
    .filter(({ sum }) => sum.status === "belum_lunas" || sum.status === "dp");
  const unpaidTotal = unpaid.reduce((s, x) => s + x.sum.remaining, 0);
  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "-");
  const tomorrow = addDaysISO(today, 1);
  const next7End = addDaysISO(today, 7);
  const upcomingSchedules = db.schedules
    .filter((s) => s.status === "terjadwal" && s.scheduled_date >= tomorrow && s.scheduled_date <= next7End)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || (a.start_time || "").localeCompare(b.start_time || ""))
    .slice(0, 5);
  const overdueSchedules = db.schedules.filter((s) => s.status === "terjadwal" && s.scheduled_date < today).length;

  const stats = [
    { label: "Pekerjaan Hari Ini", value: String(workToday.length), sub: formatDateId(today), icon: Briefcase },
    { label: "Pendapatan Hari Ini", value: formatRp(incomeToday), sub: "dari pembayaran masuk", icon: Wallet },
    { label: "Invoice Belum Lunas", value: String(unpaid.length), sub: `sisa ${formatRp(unpaidTotal)}`, icon: FileText },
    { label: "Pekerjaan Minggu Ini", value: String(workWeek.length), sub: "7 hari terakhir", icon: CalendarDays },
  ];

  return (
    <Shell>
      <PageTitle title={`Halo, ${user?.name?.split(" ")[0] || ""}`} subtitle="Ringkasan pekerjaan dan invoice GTG Computer hari ini." />
      <div className="mb-5 grid grid-cols-2 gap-3">
        <Link href="/pekerjaan?baru=1" className="flex min-h-[52px] min-w-0 items-center justify-center gap-2 rounded-3xl bg-aurora px-3 py-3.5 text-center sm:px-4 text-sm font-bold text-white shadow-glow transition hover:-translate-y-0.5 hover:brightness-110">
          <Plus className="h-5 w-5 shrink-0" /> <span className="min-w-0">Catat Pekerjaan</span>
        </Link>
        <Link href="/invoice/baru" className="flex min-h-[52px] min-w-0 items-center justify-center gap-2 rounded-3xl bg-navy-700 px-3 py-3.5 text-center sm:px-4 text-sm font-bold text-white shadow-card transition hover:-translate-y-0.5 hover:bg-navy-600 dark:bg-navy-600 dark:hover:bg-navy-500">
          <Plus className="h-5 w-5 shrink-0" /> <span className="min-w-0">Buat Invoice</span>
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s, i) => (
          <Card key={s.label} className="group min-w-0 overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-card-dark">
            <CardBody className="relative">
              <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-aurora-soft opacity-0 transition duration-300 group-hover:opacity-100" />
              <span className={`relative flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-glow ${i % 2 === 0 ? "bg-aurora" : "bg-gradient-to-br from-sky2 via-brand to-navy-700"}`}>
                <s.icon className="h-6 w-6" />
              </span>
              <p className="relative mt-3 truncate text-[22px] font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-[28px]">{s.value}</p>
              <p className="relative break-words text-sm font-bold text-slate-600 dark:text-slate-300">{s.label}</p>
              <p className="relative truncate text-xs text-slate-400 dark:text-slate-500">{s.sub}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card className="mt-5 overflow-hidden">
        <CardHeader title="Jadwal Terdekat" subtitle={`Besok sampai 7 hari ke depan (${formatDateId(tomorrow)} – ${formatDateId(next7End)})`}
          action={<Link href="/jadwal" className="text-sm font-bold text-brand hover:underline">Lihat jadwal</Link>} />
        <CardBody className="space-y-3">
          {schedulesError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 px-4 py-3">
              <p className="flex items-start gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Fitur jadwal belum aktif di database. Jalankan SQL jadwal agar agenda tampil di sini.
              </p>
              <Link href="/jadwal" className="rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
                Buka Panduan SQL
              </Link>
            </div>
          ) : (
            <>
              {overdueSchedules > 0 && (
                <Link href="/jadwal" className="flex items-center gap-2 rounded-2xl bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm font-bold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/60">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {overdueSchedules} jadwal terlewat — klik untuk menjadwalkan ulang.
                </Link>
              )}
              {upcomingSchedules.map((s) => (
                <Link key={s.id} href={`/jadwal?tanggal=${s.scheduled_date}`}
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white/70 dark:bg-slate-800/60 px-3 py-3 transition hover:border-brand/30 hover:shadow-soft">
                  <span className="flex w-14 shrink-0 flex-col items-center sm:w-16 rounded-2xl bg-gradient-to-br from-navy-700 via-brand to-sky2 px-2 py-2.5 text-center text-white">
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-white/85">
                      {s.scheduled_date === tomorrow ? "Besok" : dayNameId(s.scheduled_date)}
                    </span>
                    <span className="text-lg font-extrabold leading-tight">{Number(s.scheduled_date.slice(8, 10))}</span>
                    <span className="text-[10px] font-semibold text-white/85">{formatDateId(s.scheduled_date).split(" ").slice(1).join(" ")}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold text-navy-700 dark:text-slate-50">{s.title}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{clientName(s.client_id)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" />
                        {s.start_time ? s.start_time.slice(0, 5) : "Sepanjang hari"}
                        {s.duration_minutes ? ` · ${formatDurationMinutes(s.duration_minutes)}` : ""}
                      </span>
                      {s.location && <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{s.location}</span></span>}
                    </span>
                  </span>
                  <span className="shrink-0"><StatusBadge status={s.status} /></span>
                </Link>
              ))}
              {upcomingSchedules.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-navy-50 to-sky2/10 dark:from-navy-800/60 dark:to-sky2/5 px-4 py-7 text-center">
                  <CalendarClock className="h-8 w-8 text-brand" />
                  <p className="mt-2 font-extrabold text-navy-700 dark:text-slate-50">Tidak ada jadwal besok sampai 7 hari ke depan.</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tambahkan jadwal pelanggan agar agenda minggu ini terlihat profesional.</p>
                  <Link href="/jadwal?baru=1" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
                    <Plus className="h-4 w-4" /> Tambah Jadwal
                  </Link>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="Pekerjaan Terbaru" action={<Link href="/pekerjaan" className="text-sm font-bold text-brand hover:underline">Lihat semua</Link>} />
          <CardBody className="space-y-3">
            {db.work.slice(0, 5).map((w) => (
              <div key={w.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
                <div className="min-w-0">
                  <p className="line-clamp-2 break-words font-semibold text-slate-800 dark:text-slate-100">{w.description}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{clientName(w.client_id)} · {w.job_type} · {formatDateId(w.work_date)}</p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                  <StatusBadge status={w.status} />
                  <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(w.total)}</p>
                </div>
              </div>
            ))}
            {db.work.length === 0 && <Empty text="Belum ada catatan pekerjaan." />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Invoice Terbaru" action={<Link href="/invoice" className="text-sm font-bold text-brand hover:underline">Lihat semua</Link>} />
          <CardBody className="space-y-3">
            {db.invoices.slice(0, 5).map((inv) => {
              const sum = invoiceSummary(db, inv);
              return (
                <Link key={inv.id} href={`/invoice/detail/${inv.id}`} className="block min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{clientName(inv.client_id)} · {formatDateId(inv.issue_date)}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                    <StatusBadge status={sum.status} />
                    <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
                  </div>
                </Link>
              );
            })}
            {db.invoices.length === 0 && <Empty text="Belum ada invoice." />}
          </CardBody>
        </Card>
      </div>
    </Shell>
  );
}
