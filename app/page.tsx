"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle, ArrowUpRight, Briefcase, CalendarClock, CalendarDays, ChevronRight, Clock3,
  FileText, MapPin, Package, Plus, Receipt, TrendingUp, Wallet,
} from "lucide-react";
import { Shell } from "../components/Shell";
import { Card, CardBody, CardHeader, Empty, StatusBadge } from "../components/ui";
import { invoiceSummary, useStore } from "../lib/store";
import { clientDisplayName } from "../lib/client";
import { scheduleGuestDisplayName } from "../lib/schedule-guest";
import { summarizeProfit } from "../lib/profit";
import {
  addDaysISO, cashAmount, cx, formatDateId, formatDateLongId, formatDurationMinutes, formatRp, isRefund,
  invoiceNoLabel, rabNoLabel, receiptNoLabel, todayISO,
} from "../lib/utils";

/**
 * Beranda tahap visual Prototype 02, memakai data existing apa adanya.
 * Label kartu jujur terhadap sumbernya: "Nilai Invoice" dan
 * "Pembayaran Masuk" (bukan Penjualan/Kas bersih) sampai definisi
 * keuangan disepakati. Teknisi tidak melihat KPI keuangan.
 */
type Period = "hari" | "minggu" | "bulan" | "tahun";
const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "hari", label: "Hari ini" },
  { value: "minggu", label: "Minggu ini" },
  { value: "bulan", label: "Bulan ini" },
  { value: "tahun", label: "Tahun ini" },
];

function periodStart(period: Period, today: string): string {
  if (period === "hari") return today;
  if (period === "minggu") return addDaysISO(today, -6);
  if (period === "bulan") return `${today.slice(0, 7)}-01`;
  return `${today.slice(0, 4)}-01-01`;
}

export default function DashboardPage() {
  const { db, user, schedulesError, modalSqlMissing } = useStore();
  const [period, setPeriod] = useState<Period>("bulan");
  const isAdmin = user?.role === "admin";
  const today = todayISO();
  const start = periodStart(period, today);
  const periodLabel = PERIODS.find((p) => p.value === period)?.label || "Bulan ini";
  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "-");

  const invoiceRows = db.invoices.map((inv) => ({ inv, sum: invoiceSummary(db, inv) }));
  const nilaiInvoice = invoiceRows
    .filter(({ inv, sum }) => sum.status !== "batal" && inv.issue_date >= start && inv.issue_date <= today)
    .reduce((s, x) => s + x.sum.total, 0);
  // Kas bersih: pembayaran + DP belum teralokasi - refund.
  const pembayaranMasuk = db.payments
    .filter((p) => !p.voided_at && p.paid_at >= start && p.paid_at <= today)
    .reduce((s, p) => s + cashAmount(p), 0);
  const unpaid = invoiceRows.filter(({ sum }) => sum.status === "belum_lunas" || sum.status === "dp");
  const piutang = unpaid.reduce((s, x) => s + x.sum.remaining, 0);
  const pekerjaanAktif = db.work.filter((w) => w.status === "menunggu" || w.status === "proses");
  const agendaToday = db.schedules
    .filter((s) => s.scheduled_date === today && s.status === "terjadwal")
    .sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));
  const workToday = db.work.filter((w) => w.work_date === today);
  const next7End = addDaysISO(today, 7);
  const upcomingCount = db.schedules.filter(
    (s) => s.status === "terjadwal" && s.scheduled_date > today && s.scheduled_date <= next7End,
  ).length;

  const overdueInvoices = unpaid.filter(({ inv }) => inv.due_date && inv.due_date < today);
  const rabMenunggu = db.rabs.filter((r) => r.status === "terkirim");
  const stokHabis = db.products.filter((p) => p.is_active && p.track_stock && p.stock <= 0);
  const stokMenipis = db.products.filter((p) => p.is_active && p.track_stock && p.stock > 0 && p.stock <= p.min_stock);
  const stokRendah = [...stokHabis, ...stokMenipis];
  const jadwalTerlewat = db.schedules.filter((s) => s.status === "terjadwal" && s.scheduled_date < today);

  const adminCards = [
    { label: "Nilai Invoice", value: formatRp(nilaiInvoice), sub: periodLabel, href: "/invoice", icon: TrendingUp },
    { label: "Pembayaran Masuk", value: formatRp(pembayaranMasuk), sub: `${periodLabel} · kas bersih`, href: "/pembayaran", icon: Wallet },
    { label: "Piutang", value: formatRp(piutang), sub: "Posisi saat ini", href: "/invoice", icon: Receipt },
    { label: "Pekerjaan Aktif", value: String(pekerjaanAktif.length), sub: "Saat ini", href: "/pekerjaan", icon: Briefcase },
  ];
  const teknisiCards = [
    { label: "Pekerjaan Aktif", value: String(pekerjaanAktif.length), sub: "Saat ini", href: "/pekerjaan", icon: Briefcase },
    { label: "Agenda Hari Ini", value: String(agendaToday.length), sub: formatDateId(today), href: "/jadwal", icon: CalendarDays },
    { label: "Pekerjaan Hari Ini", value: String(workToday.length), sub: formatDateId(today), href: "/pekerjaan", icon: Clock3 },
    { label: "Jadwal 7 Hari", value: String(upcomingCount), sub: "Besok – 7 hari", href: "/jadwal", icon: CalendarClock },
  ];
  const cards = isAdmin ? adminCards : teknisiCards;

  /* Keuntungan Nyata bulan ini (internal admin), hitungan sama dengan
     panel Laporan: invoice terbit bulan ini di luar batal, keuntungan
     item dikurangi diskon, uang masuk = pembayaran diterima bulan ini. */
  const bulanIni = today.slice(0, 7);
  const notaBulanIni = db.invoices.filter((inv) => inv.status !== "batal" && inv.issue_date.slice(0, 7) === bulanIni);
  const notaBulanIniIds = new Set(notaBulanIni.map((inv) => inv.id));
  const profitBulanIni = summarizeProfit(db.items.filter((i) => notaBulanIniIds.has(i.invoice_id)));
  const diskonBulanIni = notaBulanIni.reduce((sum, inv) => sum + inv.discount, 0);
  const uangMasukBulanIni = db.payments
    .filter((pay) => !pay.voided_at && pay.paid_at.slice(0, 7) === bulanIni)
    .reduce((sum, pay) => sum + cashAmount(pay), 0);
  const totalProfitBulanIni = profitBulanIni.profit - diskonBulanIni;
  const namaBulanIni = formatDateId(today).replace(/^\d+ /, "");
  const profitCards: Array<[string, string, string, boolean]> = [
    ["Uang Masuk", formatRp(uangMasukBulanIni), "Pembayaran diterima bulan ini", false],
    ["Keuntungan Produk", formatRp(profitBulanIni.profitProduk), "Sesudah modal barang", false],
    ["Keuntungan Jasa", formatRp(profitBulanIni.profitJasa), "Modal jasa kosong = Rp0", false],
    ["Total Keuntungan Nyata", formatRp(totalProfitBulanIni), diskonBulanIni ? `Sudah dikurangi diskon ${formatRp(diskonBulanIni)}` : "Produk + jasa bulan ini", true],
  ];

  const tindakLanjut = isAdmin
    ? [
        { label: "Invoice lewat jatuh tempo", count: overdueInvoices.length, href: "/invoice", icon: AlertTriangle, tone: "bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-300" },
        { label: "RAB menunggu persetujuan", count: rabMenunggu.length, href: "/rab", icon: FileText, tone: "bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300" },
        { label: "Jadwal terlewat", count: jadwalTerlewat.length, href: "/jadwal", icon: CalendarClock, tone: "bg-orange-100 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300" },
        { label: `Stok habis ${stokHabis.length} · menipis ${stokMenipis.length}`, count: stokRendah.length, href: "/persediaan", icon: Package, tone: "bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300" },
      ]
    : [
        { label: "Jadwal terlewat", count: jadwalTerlewat.length, href: "/jadwal", icon: CalendarClock, tone: "bg-orange-100 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300" },
        { label: "Pekerjaan menunggu", count: db.work.filter((w) => w.status === "menunggu").length, href: "/pekerjaan", icon: Briefcase, tone: "bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300" },
        { label: "Pekerjaan proses", count: db.work.filter((w) => w.status === "proses").length, href: "/pekerjaan", icon: Clock3, tone: "bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300" },
      ];

  const aktivitas = [
    ...db.invoices.map((i) => ({ at: i.created_at, label: "Invoice diterbitkan", sub: `${invoiceNoLabel(i.no)} · ${clientName(i.client_id)}`, href: `/invoice/detail/${i.id}` })),
    ...db.payments.filter((p) => !p.voided_at).map((p) => ({
      at: p.created_at,
      label: isRefund(p) ? "Refund tercatat" : p.invoice_id ? "Pembayaran masuk" : "DP belum teralokasi",
      sub: formatRp(cashAmount(p)),
      href: p.invoice_id ? `/invoice/detail/${p.invoice_id}` : "/pembayaran",
    })),
    ...db.rabs.map((r) => ({ at: r.created_at, label: "RAB dibuat", sub: `${rabNoLabel(r.no)} · ${r.title}`, href: `/rab/detail/${r.id}` })),
    ...db.receipts.map((r) => ({ at: r.created_at, label: "Tanda terima dibuat", sub: `${receiptNoLabel(r.no)} · ${r.item_name}`, href: `/tanda-terima/detail/${r.id}` })),
    ...db.work.map((w) => ({ at: w.created_at, label: "Pekerjaan dicatat", sub: `${w.job_type} · ${clientName(w.client_id)}`, href: "/pekerjaan" })),
  ].filter((a) => a.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

  return (
    <Shell>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-[28px]">Beranda</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400">
            <CalendarDays className="h-4 w-4 shrink-0" />
            {formatDateLongId(today)} · WITA
          </p>
        </div>
        {isAdmin && (
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
            <span className="hidden sm:inline">Penjualan dan kas</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}
              aria-label="Periode ringkasan"
              className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href}
            className="group min-w-0 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lift dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark sm:p-5">
            <span className="flex items-start justify-between gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl gtg-accent-soft-bg gtg-accent-text">
                <c.icon className="h-5 w-5" />
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:gtg-accent-text dark:text-slate-600" />
            </span>
            <span className="mt-3 block truncate text-sm font-semibold text-slate-500 dark:text-slate-400">{c.label}</span>
            <span className="block truncate text-xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-2xl">{c.value}</span>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">{c.sub}</span>
          </Link>
        ))}
      </div>

      {isAdmin && (
        <Card className="mt-5 overflow-hidden">
          <CardHeader
            title={`Keuntungan Nyata — ${namaBulanIni}`}
            subtitle="Internal admin. Uang masuk bukan keuntungan; keuntungan sesudah dikurangi modal per item invoice."
            action={<Link href="/laporan" className="flex min-h-[48px] items-center gap-1 text-sm font-bold gtg-accent-text hover:underline">Lihat Laporan <ArrowUpRight className="h-4 w-4" /></Link>}
          />
          <CardBody>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {profitCards.map(([label, value, sub, highlight]) => (
                <div key={label} className={cx("min-w-0 rounded-2xl px-4 py-3", highlight ? "bg-teal-50 ring-1 ring-teal-200 dark:bg-teal-950/40 dark:ring-teal-800" : "bg-slate-50 dark:bg-slate-800/70")}>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
                  <p className={cx("mt-1 truncate text-lg font-extrabold sm:text-xl", highlight ? (totalProfitBulanIni < 0 ? "text-red-600 dark:text-red-400" : "text-teal-700 dark:text-teal-300") : "text-navy-700 dark:text-slate-50")} title={value}>{value}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
                </div>
              ))}
            </div>
            {modalSqlMissing ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200" role="alert">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>SQL modal per item belum dijalankan, jadi modal belum tersimpan dan keuntungan produk belum akurat. Jalankan SQL modal item invoice sekali di Supabase SQL Editor, lalu isi Modal per unit di invoice produk.</span>
              </p>
            ) : profitBulanIni.itemModalBelumDiisi > 0 ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200" role="alert">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{profitBulanIni.itemModalBelumDiisi} item produk bulan ini modalnya belum diisi (nilai jual {formatRp(profitBulanIni.nilaiModalBelumDiisi)}), jadi keuntungan di atas belum termasuk item itu. Buka invoice-nya, Edit, isi Modal per unit.</span>
              </p>
            ) : null}
          </CardBody>
        </Card>
      )}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Agenda hari ini"
            action={<Link href="/jadwal" className="flex min-h-[48px] items-center text-sm font-bold gtg-accent-text hover:underline">Lihat Jadwal</Link>} />
          <CardBody className="space-y-2">
            {schedulesError ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 dark:bg-amber-950/40">
                <p className="flex items-start gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Fitur jadwal belum aktif di database. Jalankan SQL jadwal agar agenda tampil di sini.
                </p>
                <Link href="/jadwal" className="flex min-h-[48px] items-center rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
                  Buka Panduan SQL
                </Link>
              </div>
            ) : agendaToday.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-7 text-center">
                <CalendarClock className="h-8 w-8 gtg-accent-text" />
                <p className="mt-2 font-extrabold text-navy-700 dark:text-slate-50">Tidak ada agenda hari ini.</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tambahkan jadwal pelanggan agar agenda terlihat di sini.</p>
                <Link href="/jadwal?baru=1" className="mt-3 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl gtg-accent-solid px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">
                  <Plus className="h-4 w-4" /> Tambah Jadwal
                </Link>
              </div>
            ) : agendaToday.map((s) => (
              <Link key={s.id} href={`/jadwal?tanggal=${s.scheduled_date}`}
                className="flex min-h-[64px] items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <span className="w-14 shrink-0 text-center leading-tight">
                  <span className="block text-base font-extrabold text-navy-700 dark:text-slate-50">
                    {s.start_time ? s.start_time.slice(0, 5).replace(":", ".") : "—"}
                  </span>
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">WITA</span>
                </span>
                <span aria-hidden className="w-1 shrink-0 self-stretch rounded-full" style={{ backgroundColor: "var(--gtg-accent)" }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold text-navy-700 dark:text-slate-50">{s.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span className="truncate">{s.client_id ? clientName(s.client_id) : scheduleGuestDisplayName(s) || clientName(s.client_id)}</span>
                    {s.duration_minutes ? (
                      <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{formatDurationMinutes(s.duration_minutes)}</span>
                    ) : null}
                    {s.location && (
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{s.location}</span>
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0"><StatusBadge status={s.status} /></span>
              </Link>
            ))}
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Perlu tindak lanjut"
            action={<span className="text-xs font-semibold text-slate-400 dark:text-slate-500">{tindakLanjut.length} kategori</span>} />
          <CardBody className="space-y-1">
            {tindakLanjut.map((t) => (
              <Link key={t.label} href={t.href}
                className="flex min-h-[52px] items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", t.tone)}>
                  <t.icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{t.label}</span>
                <span className="shrink-0 text-sm font-extrabold text-navy-700 dark:text-slate-50">{t.count}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>

      {isAdmin && stokRendah.length > 0 && (
        <Link href="/persediaan" role="alert"
          className="mt-5 flex min-h-[52px] items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/70">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">
            {stokHabis.length > 0 && <>Stok habis: {stokHabis.map((p) => p.name).join(", ")}. </>}
            {stokMenipis.length > 0 && <>Stok menipis: {stokMenipis.map((p) => `${p.name} sisa ${p.stock} ${p.unit}`).join(", ")}. </>}
            Ketuk untuk membuka Persediaan.
          </span>
        </Link>
      )}

      {isAdmin && (
        <Card className="mt-5 overflow-hidden">
          <CardHeader title="Aktivitas terbaru" subtitle="Dari invoice, pembayaran, RAB, tanda terima, dan pekerjaan" />
          <CardBody className="space-y-1">
            {aktivitas.length === 0 && <Empty text="Belum ada aktivitas." />}
            {aktivitas.map((a, i) => (
              <Link key={`${a.href}-${i}`} href={a.href}
                className="flex min-h-[52px] items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl gtg-accent-soft-bg gtg-accent-text">
                  <FileText className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-bold text-navy-700 dark:text-slate-50">{a.label}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{a.sub}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  {formatDateId(a.at.slice(0, 10))}
                </span>
              </Link>
            ))}
          </CardBody>
        </Card>
      )}
    </Shell>
  );
}
