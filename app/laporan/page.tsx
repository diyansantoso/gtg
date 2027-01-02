"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight, ArrowUpRight, Banknote, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight,
  Download, Minus, ReceiptText, Wallet,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Empty, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { AreaChart, DonutChart, RankBars, type AreaPoint } from "../../components/charts";
import { invoiceSummary, useStore } from "../../lib/store";
import { clientDisplayName } from "../../lib/client";
import { guestForWork } from "../../lib/schedule-guest";
import {
  BULAN_SINGKAT, addDaysISO, cashAmount, cx, deriveStatus, downloadCsv, formatDateId, formatRp, formatRpSingkat, isRefund,
  invoiceNoLabel, invoiceTotal, todayISO,
} from "../../lib/utils";
import type { Invoice, InvoiceItem } from "../../lib/types";
import type { DB } from "../../lib/demo";
import { itemKind, itemProfit, summarizeProfit } from "../../lib/profit";
import { AnalisaDurasiPanel } from "../../components/AnalisaDurasiPanel";
import { SortMenu, SortableTh, useSortPreference } from "../../components/SortControls";
import { sortRows, type SortColumn } from "../../lib/sort";
import { reportNoLabel } from "../../lib/catatan-masalah";

type Periode = "harian" | "mingguan" | "bulanan" | "tahunan";
type Metrik = "pendapatan" | "invoice" | "pekerjaan";

const PERIODE_LABEL: Record<Periode, string> = {
  harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan", tahunan: "Tahunan",
};
const METRIK_LABEL: Record<Metrik, string> = {
  pendapatan: "Pendapatan", invoice: "Nilai Invoice", pekerjaan: "Pekerjaan",
};

interface Bucket {
  start: string; end: string; label: string; fullLabel: string;
  pendapatan: number; nilaiNota: number; jumlahNota: number; pekerjaan: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const dayMs = 86400000;
const diffDays = (a: string, b: string) =>
  Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / dayMs) + 1;
const tglSingkat = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  return `${d.getDate()} ${BULAN_SINGKAT[d.getMonth()]}`;
};

function GlassCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cx(
      "rise-in min-w-0 rounded-3xl border border-white/70 bg-white/75 dark:border-slate-800 dark:bg-slate-900/85 shadow-soft ring-1 ring-navy-700/5 dark:ring-white/5 backdrop-blur-xl",
      className
    )}>
      {children}
    </section>
  );
}

function DeltaPill({ cur, prev }: { cur: number; prev: number }) {
  if (prev === 0 && cur === 0)
    return <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400"><Minus className="h-3 w-3" /> —</span>;
  if (prev === 0)
    return <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"><ArrowUpRight className="h-3 w-3" /> baru</span>;
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const naik = pct >= 0;
  return (
    <span className={cx(
      "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold",
      naik ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300" : "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300"
    )}>
      {naik ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {naik ? "+" : ""}{pct.toFixed(1).replace(".", ",")}%
    </span>
  );
}


/* ================= Panel Cek Pemasukan (periode spesifik) ================= */

type CekMode = "hari" | "minggu" | "bulan";
const CEK_MODE_LABEL: Record<CekMode, string> = { hari: "Hari", minggu: "Minggu", bulan: "Bulan" };
const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const seninDari = (iso: string) => {
  const dow = new Date(iso + "T00:00:00").getDay();
  return addDaysISO(iso, -((dow + 6) % 7));
};
const namaBulanTahun = (iso: string) => formatDateId(iso).replace(/^\d+ /, "");
const namaBulan = (iso: string) => namaBulanTahun(iso).replace(/ \d+$/, "");

function labelRentangMinggu(start: string, end: string): string {
  const a = new Date(start + "T00:00:00"), b = new Date(end + "T00:00:00");
  if (a.getFullYear() !== b.getFullYear()) return `${formatDateId(start)} – ${formatDateId(end)}`;
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${namaBulanTahun(end)}`;
  return `${a.getDate()} ${namaBulan(start)} – ${b.getDate()} ${namaBulanTahun(end)}`;
}

function CekPemasukanPanel({ db, notaValid, clientName, today }: {
  db: DB;
  notaValid: Array<{ inv: Invoice; total: number; tanggal: string }>;
  clientName: (id: string | null) => string;
  today: string;
}) {
  const [mode, setMode] = useState<CekMode>("hari");
  const [tanggal, setTanggal] = useState(today);          // jangkar mode Hari & Minggu
  const [bulan, setBulan] = useState(today.slice(0, 7)); // "YYYY-MM" mode Bulan

  const kemarin = addDaysISO(today, -1);
  const seninIni = seninDari(today);
  const seninLalu = addDaysISO(seninIni, -7);
  const bulanIni = today.slice(0, 7);
  const geserBulan = (ym: string, delta: number) => {
    const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + delta, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  };
  const bulanLalu = geserBulan(bulanIni, -1);

  /* Rentang terpilih + rentang pembanding sebelumnya yang setara */
  const { start, end, prevStart, prevEnd, label, penanda, vsLabel, nextDisabled } = useMemo(() => {
    if (mode === "hari") {
      const d = new Date(tanggal + "T00:00:00");
      return {
        start: tanggal, end: tanggal,
        prevStart: addDaysISO(tanggal, -1), prevEnd: addDaysISO(tanggal, -1),
        label: `${HARI_ID[d.getDay()]}, ${formatDateId(tanggal)}`,
        penanda: tanggal === today ? "Hari ini" : tanggal === kemarin ? "Kemarin" : null,
        vsLabel: "vs hari sebelumnya",
        nextDisabled: tanggal >= today,
      };
    }
    if (mode === "minggu") {
      const start = seninDari(tanggal);
      const end = addDaysISO(start, 6);
      return {
        start, end,
        prevStart: addDaysISO(start, -7), prevEnd: addDaysISO(start, -1),
        label: labelRentangMinggu(start, end),
        penanda: start === seninIni ? "Minggu ini" : start === seninLalu ? "Minggu lalu" : null,
        vsLabel: "vs minggu sebelumnya",
        nextDisabled: start >= seninIni,
      };
    }
    const y = Number(bulan.slice(0, 4)), m = Number(bulan.slice(5, 7));
    const last = new Date(y, m, 0).getDate();
    const prevYm = geserBulan(bulan, -1);
    const py = Number(prevYm.slice(0, 4)), pm = Number(prevYm.slice(5, 7));
    const prevLast = new Date(py, pm, 0).getDate();
    return {
      start: `${bulan}-01`, end: `${bulan}-${pad2(last)}`,
      prevStart: `${prevYm}-01`, prevEnd: `${prevYm}-${pad2(prevLast)}`,
      label: namaBulanTahun(`${bulan}-01`),
      penanda: bulan === bulanIni ? "Bulan ini" : bulan === bulanLalu ? "Bulan lalu" : null,
      vsLabel: "vs bulan sebelumnya",
      nextDisabled: bulan >= bulanIni,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, tanggal, bulan, today]);

  const hitung = (rStart: string, rEnd: string) => {
    const bayar = db.payments.filter((p) => {
      if (p.voided_at) return false;
      const d = p.paid_at.slice(0, 10);
      return d >= rStart && d <= rEnd;
    });
    return {
      pemasukan: bayar.reduce((s, p) => s + cashAmount(p), 0),
      jumlahBayar: bayar.length,
      nilaiNota: notaValid
        .filter((n) => n.tanggal >= rStart && n.tanggal <= rEnd)
        .reduce((s, n) => s + n.total, 0),
      pekerjaan: db.work.filter((w) => {
        const d = w.work_date.slice(0, 10);
        return w.status === "selesai" && d >= rStart && d <= rEnd;
      }).length,
    };
  };
  const hasil = useMemo(() => hitung(start, end),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [start, end, db.payments, db.work, notaValid]);
  const hasilPrev = useMemo(() => hitung(prevStart, prevEnd),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prevStart, prevEnd, db.payments, db.work, notaValid]);

  /* Rincian pembayaran, terbaru dulu; mode Minggu/Bulan dikelompokkan per hari */
  const rincian = useMemo(() => {
    const invById = new Map(db.invoices.map((i) => [i.id, i]));
    return db.payments
      .filter((p) => { const d = p.paid_at.slice(0, 10); return !p.voided_at && d >= start && d <= end; })
      .sort((a, b) =>
        b.paid_at.slice(0, 10).localeCompare(a.paid_at.slice(0, 10)) ||
        String(b.created_at || "").localeCompare(String(a.created_at || "")))
      .map((p) => ({ p, inv: p.invoice_id ? invById.get(p.invoice_id) : undefined }));
  }, [db.payments, db.invoices, start, end]);

  const kelompok = useMemo(() => {
    if (mode === "hari") return [{ tanggal: start, subtotal: hasil.pemasukan, rows: rincian }];
    const m = new Map<string, typeof rincian>();
    rincian.forEach((r) => {
      const d = r.p.paid_at.slice(0, 10);
      const arr = m.get(d) || [];
      arr.push(r);
      m.set(d, arr);
    });
    return Array.from(m.entries()).map(([tgl, rows]) => ({
      tanggal: tgl,
      subtotal: rows.reduce((s, r) => s + cashAmount(r.p), 0),
      rows,
    }));
  }, [mode, start, rincian, hasil.pemasukan]);

  const jamDari = (createdAt: string | undefined) => {
    if (!createdAt || !createdAt.includes("T")) return null;
    const d = new Date(createdAt);
    if (isNaN(d.getTime())) return null;
    return `${pad2(d.getHours())}.${pad2(d.getMinutes())}`;
  };

  const geser = (delta: number) => {
    if (mode === "hari") setTanggal((t) => addDaysISO(t, delta));
    else if (mode === "minggu") setTanggal((t) => addDaysISO(seninDari(t), delta * 7));
    else setBulan((b) => geserBulan(b, delta));
  };

  const pilCepat = (teks: string, aktif: boolean, onClick: () => void) => (
    <button
      onClick={onClick}
      aria-pressed={aktif}
      className={cx(
        "rounded-full px-3.5 py-2 text-sm font-bold transition",
        aktif
          ? "bg-gradient-to-r from-navy-700 via-brand to-sky2 text-white shadow-soft"
          : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-navy-700"
      )}
    >
      {teks}
    </button>
  );
  const tombolPanah = (delta: number, label: string, disabled = false) => (
    <button
      onClick={() => geser(delta)}
      disabled={disabled}
      aria-label={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-navy-700 dark:text-slate-50 transition hover:border-brand disabled:cursor-not-allowed disabled:opacity-35"
    >
      {delta < 0 ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
    </button>
  );

  const kartuHasil = [
    { label: "Total Pemasukan", icon: Wallet, value: formatRp(hasil.pemasukan), grad: "from-navy-700 to-brand", delta: true },
    { label: "Jumlah Pembayaran", icon: Banknote, value: `${hasil.jumlahBayar}×`, grad: "from-brand to-sky2", delta: false },
    { label: "Nilai Invoice Terbit", icon: ReceiptText, value: formatRp(hasil.nilaiNota), grad: "from-sky2 to-emerald-400", delta: false },
    { label: "Pekerjaan Selesai", icon: CheckCircle2, value: String(hasil.pekerjaan), grad: "from-navy-600 to-sky2", delta: false },
  ];

  return (
    <GlassCard className="mb-5 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Cek Pemasukan</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Pemasukan (pembayaran masuk) pada hari, minggu, atau bulan tertentu.</p>
        </div>
        <div className="inline-flex max-w-full rounded-full border border-white/70 bg-white/70 dark:bg-slate-800/60 p-1 shadow-soft ring-1 ring-navy-700/5 dark:ring-white/5 backdrop-blur-xl" role="tablist" aria-label="Mode cek pemasukan">
          {(Object.keys(CEK_MODE_LABEL) as CekMode[]).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cx(
                "rounded-full px-3.5 py-2 text-sm font-bold transition sm:px-4",
                mode === m
                  ? "bg-gradient-to-r from-navy-700 via-brand to-sky2 text-white shadow-soft"
                  : "text-slate-500 dark:text-slate-400 hover:text-navy-700"
              )}
            >
              {CEK_MODE_LABEL[m]}
            </button>
          ))}
        </div>
      </div>

      {/* Kontrol periode */}
      <div className="flex flex-wrap items-center gap-2">
        {tombolPanah(-1, mode === "hari" ? "Hari sebelumnya" : mode === "minggu" ? "Minggu sebelumnya" : "Bulan sebelumnya")}
        {mode === "hari" && (<>
          {pilCepat("Hari Ini", tanggal === today, () => setTanggal(today))}
          {pilCepat("Kemarin", tanggal === kemarin, () => setTanggal(kemarin))}
          <input
            type="date"
            value={tanggal}
            max={today}
            onChange={(e) => { if (e.target.value) setTanggal(e.target.value); }}
            aria-label="Pilih tanggal"
            className={cx(inputCls, "w-auto min-w-0 flex-1 sm:flex-none")}
          />
        </>)}
        {mode === "minggu" && (<>
          {pilCepat("Minggu Ini", seninDari(tanggal) === seninIni, () => setTanggal(today))}
          {pilCepat("Minggu Lalu", seninDari(tanggal) === seninLalu, () => setTanggal(seninLalu))}
          <input
            type="date"
            value={tanggal}
            max={today}
            onChange={(e) => { if (e.target.value) setTanggal(e.target.value); }}
            aria-label="Lompat ke minggu yang berisi tanggal ini"
            title="Pilih tanggal apa pun, minggu yang memuatnya akan ditampilkan"
            className={cx(inputCls, "w-auto min-w-0 flex-1 sm:flex-none")}
          />
        </>)}
        {mode === "bulan" && (<>
          {pilCepat("Bulan Ini", bulan === bulanIni, () => setBulan(bulanIni))}
          {pilCepat("Bulan Lalu", bulan === bulanLalu, () => setBulan(bulanLalu))}
          <input
            type="month"
            value={bulan}
            max={bulanIni}
            onChange={(e) => { if (e.target.value) setBulan(e.target.value); }}
            aria-label="Pilih bulan"
            className={cx(inputCls, "w-auto min-w-0 flex-1 sm:flex-none")}
          />
        </>)}
        {tombolPanah(1, mode === "hari" ? "Hari berikutnya" : mode === "minggu" ? "Minggu berikutnya" : "Bulan berikutnya", nextDisabled)}
      </div>

      <div className="mb-4 mt-4 flex flex-wrap items-center gap-2">
        <p className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-xl">{label}</p>
        {penanda && (
          <span className="rounded-full bg-gradient-to-r from-navy-700 via-brand to-sky2 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
            {penanda}
          </span>
        )}
      </div>

      {/* Kartu hasil */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {kartuHasil.map((k) => (
          <div key={k.label} className="rounded-3xl border border-white/70 bg-white/75 dark:border-slate-800 dark:bg-slate-900/85 p-4 shadow-soft ring-1 ring-navy-700/5 dark:ring-white/5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2">
              <span className={cx("flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-soft", k.grad)}>
                <k.icon className="h-5 w-5" />
              </span>
              {k.delta && <DeltaPill cur={hasil.pemasukan} prev={hasilPrev.pemasukan} />}
            </div>
            <p className="mt-3 truncate text-xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-2xl" title={k.value}>{k.value}</p>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{k.label}</p>
            {k.delta && <p className="mt-0.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">{vsLabel} ({formatRp(hasilPrev.pemasukan)})</p>}
          </div>
        ))}
      </div>

      {/* Rincian pembayaran masuk */}
      <h3 className="mb-1 text-sm font-extrabold text-navy-700 dark:text-slate-50">
        Rincian Pembayaran Masuk{rincian.length > 0 ? ` (${rincian.length})` : ""}
      </h3>
      {rincian.length === 0 ? (
        <Empty text={mode === "hari" ? "Tidak ada pemasukan pada tanggal ini." : mode === "minggu" ? "Tidak ada pemasukan pada minggu terpilih." : "Tidak ada pemasukan pada bulan terpilih."} />
      ) : (
        <div className="max-h-[28rem] overflow-y-auto pr-1">
          {kelompok.map((g) => (
            <div key={g.tanggal}>
              {mode !== "hari" && (
                <div className="mb-1 mt-3 flex items-center justify-between gap-2 rounded-xl bg-navy-50 dark:bg-navy-800/60 px-3 py-1.5 first:mt-1">
                  <p className="text-xs font-extrabold text-navy-700 dark:text-slate-50">
                    {HARI_ID[new Date(g.tanggal + "T00:00:00").getDay()]}, {formatDateId(g.tanggal)}
                    {g.tanggal === today ? " (Hari ini)" : g.tanggal === kemarin ? " (Kemarin)" : ""}
                  </p>
                  <p className="text-xs font-extrabold text-navy-700 dark:text-slate-50">{formatRp(g.subtotal)}</p>
                </div>
              )}
              {g.rows.map(({ p, inv }) => {
                const jam = jamDari(p.created_at);
                const isi = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-navy-700 dark:text-slate-50">{inv ? clientName(inv.client_id) : p.client_id ? clientName(p.client_id) : p.payer_name || "Tanpa nama"}{isRefund(p) ? " · Refund" : !inv ? " · DP belum teralokasi" : ""}</p>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {inv && <span className="font-mono font-bold text-brand">{invoiceNoLabel(inv.no)}</span>}
                        <span className="rounded-full bg-navy-50 dark:bg-navy-800/60 px-2 py-0.5 text-[11px] font-bold text-navy-700 dark:text-slate-50">{p.method || "Tunai"}</span>
                        <span>{formatDateId(p.paid_at.slice(0, 10))}{jam ? ` · ${jam}` : ""}</span>
                        {p.note ? <span className="italic">“{p.note}”</span> : null}
                      </p>
                    </div>
                    <p className={cx("shrink-0 whitespace-nowrap font-extrabold", isRefund(p) ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400")}>{isRefund(p) ? "-" : "+"}{formatRp(p.amount)}</p>
                  </>
                );
                const rowCls = "flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 py-3 last:border-0";
                return inv ? (
                  <Link key={p.id} href={`/invoice/detail/${inv.id}`} className={cx(rowCls, "hover:opacity-80")}>{isi}</Link>
                ) : (
                  <div key={p.id} className={rowCls}>{isi}</div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

/* ================= Panel Keuntungan Nyata (internal admin) ================= */

function KeuntunganPanel({ db, notaValid, itemsByInvoice, today }: {
  db: DB;
  notaValid: Array<{ inv: Invoice; total: number; tanggal: string }>;
  itemsByInvoice: Map<string, InvoiceItem[]>;
  today: string;
}) {
  const [bulan, setBulan] = useState(today.slice(0, 7));

  const hitungBulan = (ym: string) => {
    const nota = notaValid.filter((n) => n.tanggal.slice(0, 7) === ym);
    const items = nota.flatMap((n) => itemsByInvoice.get(n.inv.id) || []);
    const pf = summarizeProfit(items);
    const diskon = nota.reduce((s, n) => s + n.inv.discount, 0);
    const uangMasuk = db.payments
      .filter((p) => !p.voided_at && p.paid_at.slice(0, 7) === ym)
      .reduce((s, p) => s + cashAmount(p), 0);
    return {
      nota: nota.length,
      nilaiInvoice: nota.reduce((s, n) => s + n.total, 0),
      uangMasuk,
      modal: pf.modal,
      profitProduk: pf.profitProduk,
      profitJasa: pf.profitJasa,
      diskon,
      profit: pf.profit - diskon,
      belumDiisi: pf.itemModalBelumDiisi,
      nilaiBelumDiisi: pf.nilaiModalBelumDiisi,
      items,
    };
  };

  const hasil = useMemo(() => hitungBulan(bulan),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bulan, notaValid, itemsByInvoice, db.payments]);

  const perNama = (kind: "produk" | "jasa") => {
    const m = new Map<string, { profit: number; qty: number; nilai: number }>();
    hasil.items.forEach((i) => {
      if (itemKind(i) !== kind) return;
      const p = itemProfit(i);
      if (p == null) return;
      const key = i.description.trim() || "(tanpa nama)";
      const cur = m.get(key) || { profit: 0, qty: 0, nilai: 0 };
      m.set(key, { profit: cur.profit + p, qty: cur.qty + i.qty, nilai: cur.nilai + Math.round(i.qty * i.unit_price) });
    });
    return Array.from(m.entries())
      .map(([name, v]) => ({ name, value: Math.max(v.profit, 0), display: formatRp(v.profit), sub: `×${v.qty} · jual ${formatRp(v.nilai)}` }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  };
  const topProduk = useMemo(() => perNama("produk"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasil.items]);
  const topJasa = useMemo(() => perNama("jasa"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasil.items]);

  const duaBelasBulan = useMemo(() => {
    const now = new Date(today + "T00:00:00");
    return Array.from({ length: 12 }, (_, k) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (11 - k), 1);
      const ym = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      const h = hitungBulan(ym);
      return { ym, label: `${BULAN_SINGKAT[d.getMonth()]} ${d.getFullYear()}`, ...h };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, notaValid, itemsByInvoice, db.payments]);

  type BulanRow = (typeof duaBelasBulan)[number];
  const sortColumns: SortColumn<BulanRow>[] = [
    { key: "bulan", label: "Bulan", kind: "tanggal", value: (b) => `${b.ym}-01` },
    { key: "uang-masuk", label: "Uang Masuk", kind: "angka", alignRight: true, value: (b) => b.uangMasuk },
    { key: "modal", label: "Modal", kind: "angka", alignRight: true, value: (b) => b.modal },
    { key: "untung-produk", label: "Untung Produk", kind: "angka", alignRight: true, value: (b) => b.profitProduk },
    { key: "untung-jasa", label: "Untung Jasa", kind: "angka", alignRight: true, value: (b) => b.profitJasa },
    { key: "keuntungan", label: "Keuntungan Nyata", kind: "angka", alignRight: true, value: (b) => b.profit },
  ];
  const sortPref = useSortPreference("laporan-keuntungan", sortColumns);
  // Bawaan tabel = kronologis 12 bulan seperti sekarang.
  const duaBelasBulanTerurut = sortRows(duaBelasBulan, sortColumns, sortPref.sort);

  const kartu: Array<[string, string, string]> = [
    ["Uang Masuk", formatRp(hasil.uangMasuk), "Pembayaran diterima bulan ini"],
    ["Nilai Invoice", formatRp(hasil.nilaiInvoice), `${hasil.nota} invoice terbit`],
    ["Modal Tercatat", formatRp(hasil.modal), "Harga beli item yang modalnya diisi"],
    ["Keuntungan Nyata", formatRp(hasil.profit), `Produk ${formatRp(hasil.profitProduk)} · Jasa ${formatRp(hasil.profitJasa)}${hasil.diskon ? ` · diskon -${formatRp(hasil.diskon)}` : ""}`],
  ];

  return (
    <GlassCard className="mb-5 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Keuntungan Nyata per Bulan (Internal Admin)</h2>
          <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Keuntungan = (harga jual − modal per item transaksi) × qty. Uang masuk bukan keuntungan:
            uang masuk adalah pembayaran diterima, keuntungan nyata sesudah dikurangi modal barang.
            Berdasarkan tanggal invoice terbit, di luar invoice batal.
          </p>
        </div>
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Bulan
          <input type="month" value={bulan} max={today.slice(0, 7)} onChange={(e) => e.target.value && setBulan(e.target.value)}
            className={`${inputCls} mt-1`} aria-label="Bulan laporan keuntungan" />
        </label>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kartu.map(([label, value, sub]) => (
          <div key={label} className={`rounded-2xl px-4 py-3 ${label === "Keuntungan Nyata" ? "bg-teal-50 ring-1 ring-teal-200 dark:bg-teal-950/40 dark:ring-teal-800" : "bg-slate-50 dark:bg-slate-800/70"}`}>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
            <p className={`mt-1 truncate text-lg font-extrabold sm:text-xl ${label === "Keuntungan Nyata" ? "text-teal-700 dark:text-teal-300" : "text-navy-700 dark:text-slate-50"}`} title={value}>{value}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
          </div>
        ))}
      </div>

      {hasil.belumDiisi > 0 && (
        <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200" role="alert">
          {hasil.belumDiisi} item produk bulan ini modalnya belum diisi (nilai jual {formatRp(hasil.nilaiBelumDiisi)}),
          jadi keuntungan produk di atas belum termasuk item itu. Buka invoice-nya, Edit, isi Modal per unit.
        </p>
      )}

      <div className="mb-5 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-extrabold text-navy-700 dark:text-slate-50">Keuntungan Produk Terbesar</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">Per nama produk, bulan terpilih.</p>
          <RankBars items={topProduk} emptyText="Belum ada produk dengan modal terisi bulan ini." />
        </div>
        <div>
          <h3 className="mb-1 text-sm font-extrabold text-navy-700 dark:text-slate-50">Keuntungan Jasa Terbesar</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">Per nama jasa, bulan terpilih. Jasa tanpa modal dihitung modal Rp0.</p>
          <RankBars items={topJasa} emptyText="Belum ada jasa bulan ini." />
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">12 Bulan Terakhir</h3>
        <SortMenu label="Keuntungan 12 Bulan" columns={sortColumns} sort={sortPref.sort}
          onToggle={sortPref.toggle} onReset={sortPref.reset}
          notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-700 dark:text-slate-500">
              <SortableTh column={sortColumns[0]} sort={sortPref.sort} onToggle={sortPref.toggle} className="pr-2" />
              <SortableTh column={sortColumns[1]} sort={sortPref.sort} onToggle={sortPref.toggle} className="pr-2 text-right" />
              <SortableTh column={sortColumns[2]} sort={sortPref.sort} onToggle={sortPref.toggle} className="pr-2 text-right" />
              <SortableTh column={sortColumns[3]} sort={sortPref.sort} onToggle={sortPref.toggle} className="pr-2 text-right" />
              <SortableTh column={sortColumns[4]} sort={sortPref.sort} onToggle={sortPref.toggle} className="pr-2 text-right" />
              <SortableTh column={sortColumns[5]} sort={sortPref.sort} onToggle={sortPref.toggle} className="text-right" />
            </tr>
          </thead>
          <tbody>
            {duaBelasBulanTerurut.map((b) => (
              <tr key={b.ym} className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${b.ym === bulan ? "bg-teal-50/70 font-bold dark:bg-teal-950/30" : ""}`}>
                <td className="py-2 pr-3">
                  <button type="button" onClick={() => setBulan(b.ym)} className="font-bold text-brand hover:underline">{b.label}</button>
                  {b.belumDiisi > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">{b.belumDiisi} modal kosong</span>}
                </td>
                <td className="py-2 pr-3 text-right">{formatRp(b.uangMasuk)}</td>
                <td className="py-2 pr-3 text-right">{formatRp(b.modal)}</td>
                <td className="py-2 pr-3 text-right">{formatRp(b.profitProduk)}</td>
                <td className="py-2 pr-3 text-right">{formatRp(b.profitJasa)}</td>
                <td className={`py-2 text-right font-extrabold ${b.profit < 0 ? "text-red-600 dark:text-red-400" : "text-teal-700 dark:text-teal-300"}`}>{formatRp(b.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
}

export default function LaporanPage() {
  const { db, user, stageError } = useStore();
  const today = todayISO();
  const [periode, setPeriode] = useState<Periode>("harian");
  const [metrik, setMetrik] = useState<Metrik>("pendapatan");
  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "Tanpa nama");

  /* ---------- Indeks data ---------- */
  const itemsByInvoice = useMemo(() => {
    const m = new Map<string, InvoiceItem[]>();
    db.items.forEach((i) => {
      const arr = m.get(i.invoice_id) || [];
      arr.push(i);
      m.set(i.invoice_id, arr);
    });
    return m;
  }, [db.items]);

  const notaValid = useMemo(
    () => db.invoices.filter((inv) => inv.status !== "batal").map((inv) => ({
      inv,
      total: invoiceTotal(inv, itemsByInvoice.get(inv.id) || []),
      tanggal: inv.issue_date.slice(0, 10),
    })),
    [db.invoices, itemsByInvoice]
  );

  /* ---------- Kerangka bucket per periode ---------- */
  const rangka = useMemo((): Array<{ start: string; end: string; label: string; fullLabel: string }> => {
    if (periode === "harian") {
      return Array.from({ length: 30 }, (_, i) => {
        const d = addDaysISO(today, i - 29);
        return { start: d, end: d, label: tglSingkat(d), fullLabel: formatDateId(d) };
      });
    }
    if (periode === "mingguan") {
      const dow = new Date(today + "T00:00:00").getDay();
      const seninIni = addDaysISO(today, -((dow + 6) % 7));
      return Array.from({ length: 12 }, (_, i) => {
        const start = addDaysISO(seninIni, (i - 11) * 7);
        const end = addDaysISO(start, 6);
        const s = new Date(start + "T00:00:00"), e = new Date(end + "T00:00:00");
        const label = s.getMonth() === e.getMonth()
          ? `${s.getDate()}–${e.getDate()} ${BULAN_SINGKAT[e.getMonth()]}`
          : `${tglSingkat(start)}–${tglSingkat(end)}`;
        return { start, end, label, fullLabel: `${formatDateId(start)} – ${formatDateId(end)}` };
      });
    }
    if (periode === "bulanan") {
      const now = new Date(today + "T00:00:00");
      return Array.from({ length: 12 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
        const y = d.getFullYear(), m = d.getMonth();
        const last = new Date(y, m + 1, 0).getDate();
        return {
          start: `${y}-${pad2(m + 1)}-01`,
          end: `${y}-${pad2(m + 1)}-${pad2(last)}`,
          label: `${BULAN_SINGKAT[m]} ${y}`,
          fullLabel: formatDateId(`${y}-${pad2(m + 1)}-01`).replace(/^\d+ /, ""),
        };
      });
    }
    // tahunan
    const tahunData = [
      ...db.payments.map((p) => Number(p.paid_at.slice(0, 4))),
      ...notaValid.map((n) => Number(n.tanggal.slice(0, 4))),
      ...db.work.map((w) => Number(w.work_date.slice(0, 4))),
    ].filter((y) => y > 2000);
    const tahunIni = Number(today.slice(0, 4));
    const awal = Math.min(tahunIni, ...(tahunData.length ? tahunData : [tahunIni]));
    return Array.from({ length: tahunIni - awal + 1 }, (_, i) => {
      const y = awal + i;
      return { start: `${y}-01-01`, end: `${y}-12-31`, label: String(y), fullLabel: `Tahun ${y}` };
    });
  }, [periode, today, db.payments, db.work, notaValid]);

  const isiBucket = (r: { start: string; end: string }) => ({
    pendapatan: db.payments
      .filter((p) => { const d = p.paid_at.slice(0, 10); return !p.voided_at && d >= r.start && d <= r.end; })
      .reduce((s, p) => s + cashAmount(p), 0),
    nilaiNota: notaValid
      .filter((n) => n.tanggal >= r.start && n.tanggal <= r.end)
      .reduce((s, n) => s + n.total, 0),
    jumlahNota: notaValid.filter((n) => n.tanggal >= r.start && n.tanggal <= r.end).length,
    pekerjaan: db.work.filter((w) => {
      const d = w.work_date.slice(0, 10);
      return w.status === "selesai" && d >= r.start && d <= r.end;
    }).length,
  });

  const buckets: Bucket[] = useMemo(
    () => rangka.map((r) => ({ ...r, ...isiBucket(r) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rangka, db.payments, db.work, notaValid]
  );

  const jendela = { start: rangka[0].start, end: rangka[rangka.length - 1].end };
  const hariJendela = diffDays(jendela.start, jendela.end);

  const prevRange = useMemo(() => {
    const end = addDaysISO(jendela.start, -1);
    let start: string;
    if (periode === "harian") start = addDaysISO(jendela.start, -30);
    else if (periode === "mingguan") start = addDaysISO(jendela.start, -84);
    else if (periode === "bulanan") {
      const d = new Date(jendela.start + "T00:00:00");
      const p = new Date(d.getFullYear(), d.getMonth() - 12, 1);
      start = `${p.getFullYear()}-${pad2(p.getMonth() + 1)}-01`;
    } else {
      start = `${Number(jendela.start.slice(0, 4)) - rangka.length}-01-01`;
    }
    return { start, end };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periode, jendela.start, rangka.length]);

  const total = useMemo(() => ({
    pendapatan: buckets.reduce((s, b) => s + b.pendapatan, 0),
    nilaiNota: buckets.reduce((s, b) => s + b.nilaiNota, 0),
    pekerjaan: buckets.reduce((s, b) => s + b.pekerjaan, 0),
  }), [buckets]);
  const prev = useMemo(
    () => isiBucket(prevRange),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prevRange, db.payments, db.work, notaValid]
  );
  const hariPrev = diffDays(prevRange.start, prevRange.end);
  const rataHari = total.pendapatan / hariJendela;
  const rataHariPrev = prev.pendapatan / hariPrev;

  const keteranganPeriode =
    periode === "harian" ? "30 hari terakhir" :
    periode === "mingguan" ? "12 minggu terakhir" :
    periode === "bulanan" ? "12 bulan terakhir" :
    rangka.length > 1 ? `${rangka[0].label} – ${rangka[rangka.length - 1].label}` : `Tahun ${rangka[0].label}`;

  /* ---------- Data grafik utama ---------- */
  const chartData: AreaPoint[] = buckets.map((b) => {
    const nilai = metrik === "pendapatan" ? b.pendapatan : metrik === "invoice" ? b.nilaiNota : b.pekerjaan;
    const lines = [
      metrik === "pekerjaan" ? `${b.pekerjaan} pekerjaan selesai` : formatRp(nilai),
    ];
    if (metrik !== "pendapatan") lines.push(`Pendapatan ${formatRp(b.pendapatan)}`);
    lines.push(`${b.jumlahNota} invoice terbit`);
    return { label: b.label, fullLabel: b.fullLabel, value: nilai, tooltipLines: lines };
  });
  const adaDataGrafik = buckets.some((b) => b.pendapatan > 0 || b.nilaiNota > 0 || b.pekerjaan > 0);

  /* ---------- Donat & peringkat (dalam jendela periode) ---------- */
  const notaJendela = notaValid.filter((n) => n.tanggal >= jendela.start && n.tanggal <= jendela.end);

  const komposisi = useMemo(() => {
    let produk = 0, jasaManual = 0;
    notaJendela.forEach(({ inv }) => {
      (itemsByInvoice.get(inv.id) || []).forEach((i) => {
        const v = Math.round(i.qty * i.unit_price);
        if (i.product_id) produk += v; else jasaManual += v;
      });
    });
    return { produk, jasaManual };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notaJendela, itemsByInvoice]);

  const statusSaatIni = useMemo(() => {
    const c = { lunas: 0, dp: 0, belum_lunas: 0 };
    db.invoices.forEach((inv) => {
      if (inv.status === "batal") return;
      const st = deriveStatus(inv, itemsByInvoice.get(inv.id) || [], db.payments.filter((p) => p.invoice_id === inv.id));
      if (st === "lunas" || st === "dp" || st === "belum_lunas") c[st] += 1;
    });
    return c;
  }, [db.invoices, db.payments, itemsByInvoice]);

  const topPelanggan = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    notaJendela.forEach(({ inv, total: t }) => {
      const key = inv.client_id || "-";
      const cur = m.get(key) || { total: 0, count: 0 };
      m.set(key, { total: cur.total + t, count: cur.count + 1 });
    });
    return Array.from(m.entries())
      .map(([id, v]) => ({ name: clientName(id === "-" ? null : id), value: v.total, display: formatRp(v.total), sub: `${v.count} invoice` }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notaJendela, db.clients]);

  const topItem = useMemo(() => {
    const m = new Map<string, { total: number; qty: number }>();
    notaJendela.forEach(({ inv }) => {
      (itemsByInvoice.get(inv.id) || []).forEach((i) => {
        const key = i.description.trim() || "(tanpa nama)";
        const cur = m.get(key) || { total: 0, qty: 0 };
        m.set(key, { total: cur.total + Math.round(i.qty * i.unit_price), qty: cur.qty + i.qty });
      });
    });
    return Array.from(m.entries())
      .map(([name, v]) => ({ name, value: v.total, display: formatRp(v.total), sub: `×${v.qty}` }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notaJendela, itemsByInvoice]);

  /* ---------- Piutang & ekspor (dipertahankan) ---------- */
  const piutang = db.invoices
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }))
    .filter(({ sum }) => sum.status === "belum_lunas" || sum.status === "dp")
    .sort((a, b) => a.inv.issue_date.localeCompare(b.inv.issue_date));
  const ageDays = (iso: string) => Math.max(0, Math.floor((new Date(today).getTime() - new Date(iso).getTime()) / dayMs));

  function exportWork() {
    downloadCsv("catatan-pekerjaan.csv", [
      ["Tanggal", "Pelanggan", "Jenis", "Deskripsi", "Perangkat", "Status", "Biaya Jasa", "Biaya Sparepart", "Total", "Metode Bayar"],
      ...db.work.map((w) => {
        const guest = w.client_id ? null : guestForWork(db.schedules, w.id);
        const pelanggan = guest ? `${guest.name} (Pelanggan Umum)${guest.whatsapp ? ` · WA ${guest.whatsapp}` : ""}` : clientName(w.client_id);
        return [w.work_date, pelanggan, w.job_type, w.description, w.device || "", w.status, String(w.service_fee), String(w.parts_cost), String(w.total), w.payment_method || ""];
      }),
    ]);
  }
  function exportInvoices() {
    downloadCsv("invoice.csv", [
      ["Nomor", "Tanggal", "Jatuh Tempo", "Pelanggan", "Total", "Dibayar", "Sisa", "Status"],
      ...db.invoices.map((inv) => {
        const s = invoiceSummary(db, inv);
        return [invoiceNoLabel(inv.no), inv.issue_date, inv.due_date || "", clientName(inv.client_id), String(s.total), String(s.paid), String(s.remaining), s.status];
      }),
    ]);
  }

  const kartu = [
    { label: "Pendapatan", icon: Wallet, value: formatRp(total.pendapatan), cur: total.pendapatan, prev: prev.pendapatan, grad: "from-navy-700 to-brand" },
    { label: "Nilai Invoice Terbit", icon: ReceiptText, value: formatRp(total.nilaiNota), cur: total.nilaiNota, prev: prev.nilaiNota, grad: "from-brand to-sky2" },
    { label: "Pekerjaan Selesai", icon: CheckCircle2, value: String(total.pekerjaan), cur: total.pekerjaan, prev: prev.pekerjaan, grad: "from-sky2 to-emerald-400" },
    { label: "Rata-rata / Hari", icon: CalendarRange, value: formatRp(rataHari), cur: rataHari, prev: rataHariPrev, grad: "from-navy-600 to-sky2" },
  ];

  return (
    <Shell>
      <div className="relative">
        {/* Aksen gradasi latar */}
        <div aria-hidden className="pointer-events-none absolute -top-10 right-0 h-64 w-64 rounded-full bg-sky2/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute left-0 top-72 h-56 w-56 rounded-full bg-brand/10 blur-3xl" />

        <div className="relative">
          <PageTitle title="Laporan" subtitle="Pendapatan, invoice, pekerjaan, dan piutang GTG COMPUTER."
            action={
              <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
                <Btn variant="outline" onClick={exportWork} className="whitespace-nowrap px-2 text-xs sm:px-4 sm:text-sm"><Download className="h-4 w-4 shrink-0" /> CSV Pekerjaan</Btn>
                <Btn variant="outline" onClick={exportInvoices} className="whitespace-nowrap px-2 text-xs sm:px-4 sm:text-sm"><Download className="h-4 w-4 shrink-0" /> CSV Invoice</Btn>
              </div>
            } />

          <GlassCard className="mb-5 p-4 sm:p-6">
            <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Laporan Hasil Pekerjaan</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Laporan final per kartu pekerjaan (snapshot Catatan Masalah &amp; Hasil). Klik untuk kembali ke kartu asal, tab Laporan Hasil.
            </p>
            {(db.workReports || []).length === 0 ? (
              <p className="mt-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                Belum ada Laporan Hasil. Buat dari detail kartu pekerjaan yang sudah Selesai, tab Laporan Hasil.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {[...(db.workReports || [])].sort((a, b) => b.no - a.no).slice(0, 50).map((r) => {
                  const work = db.work.find((w) => w.id === r.work_record_id);
                  return (
                    <li key={r.id}>
                      <Link href={r.work_record_id ? `/pekerjaan?kartu=${r.work_record_id}&detail=1&tab=laporan` : "/pekerjaan"}
                        className="flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2.5 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:hover:bg-slate-800/60">
                        <span className="text-sm font-extrabold text-navy-700 dark:text-slate-50">{reportNoLabel(r.no)}</span>
                        <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {r.snapshot?.work_description || work?.description || "Pekerjaan"}
                          {r.snapshot?.client_name ? ` · ${r.snapshot.client_name}` : ""}
                        </span>
                        <span className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                          {formatDateId(r.issue_date)} · {r.share_enabled ? "Tautan aktif" : "Tautan nonaktif"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassCard>

          <CekPemasukanPanel db={db} notaValid={notaValid} clientName={clientName} today={today} />

          {user?.role === "admin" && (
            <KeuntunganPanel db={db} notaValid={notaValid} itemsByInvoice={itemsByInvoice} today={today} />
          )}

          <AnalisaDurasiPanel db={db} stageError={stageError} clientName={clientName} />

          {/* Tab periode */}
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <div className="grid w-full max-w-full grid-cols-4 rounded-full border border-white/70 bg-white/70 dark:bg-slate-800/60 p-1 shadow-soft ring-1 ring-navy-700/5 dark:ring-white/5 backdrop-blur-xl sm:inline-flex sm:w-auto" role="tablist" aria-label="Periode laporan">
              {(Object.keys(PERIODE_LABEL) as Periode[]).map((p) => (
                <button
                  key={p}
                  role="tab"
                  aria-selected={periode === p}
                  onClick={() => setPeriode(p)}
                  className={cx(
                    "min-w-0 rounded-full px-1 py-2 text-[13px] font-bold transition sm:px-5 sm:text-sm",
                    periode === p
                      ? "bg-gradient-to-r from-navy-700 via-brand to-sky2 text-white shadow-soft"
                      : "text-slate-500 dark:text-slate-400 hover:text-navy-700"
                  )}
                >
                  {PERIODE_LABEL[p]}
                </button>
              ))}
            </div>
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {keteranganPeriode} · {formatDateId(jendela.start)} – {formatDateId(jendela.end)}
            </p>
          </div>
          <p className="mb-5 text-xs font-semibold text-slate-400 dark:text-slate-500">
            Persen pada kartu membandingkan dengan periode sebelumnya yang sama panjangnya.
          </p>

          {/* Kartu ringkasan */}
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {kartu.map((k) => (
              <GlassCard key={k.label} className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className={cx("flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-soft", k.grad)}>
                    <k.icon className="h-5 w-5" />
                  </span>
                  <DeltaPill cur={k.cur} prev={k.prev} />
                </div>
                <p className="mt-3 truncate text-xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-2xl" title={k.value}>{k.value}</p>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{k.label}</p>
              </GlassCard>
            ))}
          </div>

          {/* Grafik utama */}
          <GlassCard className="mb-5 p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">{METRIK_LABEL[metrik]} {PERIODE_LABEL[periode]}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {metrik === "pendapatan" ? "Berdasarkan pembayaran yang masuk." :
                   metrik === "invoice" ? "Total invoice terbit, di luar invoice batal." :
                   "Catatan pekerjaan berstatus selesai."}
                  {" "}Sentuh grafik untuk rincian.
                </p>
              </div>
              <div className="grid w-full grid-cols-3 rounded-full bg-navy-50 dark:bg-navy-800/60 p-1 sm:inline-flex sm:w-auto" role="group" aria-label="Metrik grafik">
                {(Object.keys(METRIK_LABEL) as Metrik[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMetrik(m)}
                    aria-pressed={metrik === m}
                    className={cx(
                      "min-w-0 rounded-full px-1.5 py-1.5 text-xs font-bold transition sm:px-3 sm:text-sm",
                      metrik === m ? "bg-white dark:bg-slate-900 text-navy-700 dark:text-slate-50 shadow-card" : "text-slate-500 dark:text-slate-400 hover:text-navy-700"
                    )}
                  >
                    {METRIK_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
            {adaDataGrafik ? (
              <AreaChart
                data={chartData}
                animKey={`${periode}-${metrik}`}
                formatAxis={metrik === "pekerjaan" ? (v) => String(Math.round(v)) : formatRpSingkat}
              />
            ) : (
              <div className="flex h-56 flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-navy-50 to-sky2/10 dark:from-navy-800/60 dark:to-sky2/5 text-center">
                <p className="font-extrabold text-navy-700 dark:text-slate-50">Belum ada data pada periode ini</p>
                <p className="mt-1 max-w-sm px-4 text-sm text-slate-500 dark:text-slate-400">
                  Catat pekerjaan, buat invoice, atau terima pembayaran — grafik {PERIODE_LABEL[periode].toLowerCase()} akan terisi otomatis.
                </p>
              </div>
            )}
          </GlassCard>

          {/* Panel pendukung */}
          <div className="mb-5 grid gap-5 md:grid-cols-2">
            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Komposisi Nilai Invoice</h2>
              <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Produk dari katalog vs jasa &amp; item manual, {keteranganPeriode.toLowerCase()}.</p>
              <DonutChart
                centerLabel="Nilai item"
                centerValue={formatRpSingkat(komposisi.produk + komposisi.jasaManual)}
                emptyText="Belum ada invoice pada periode ini"
                segments={[
                  { label: "Produk", value: komposisi.produk, color: "#2563eb", display: formatRp(komposisi.produk) },
                  { label: "Jasa & Manual", value: komposisi.jasaManual, color: "#38bdf8", display: formatRp(komposisi.jasaManual) },
                ]}
              />
            </GlassCard>

            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Status Invoice Saat Ini</h2>
              <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Semua invoice yang pernah terbit, di luar invoice batal.</p>
              <DonutChart
                centerLabel="Total invoice"
                centerValue={String(statusSaatIni.lunas + statusSaatIni.dp + statusSaatIni.belum_lunas)}
                emptyText="Belum ada invoice"
                segments={[
                  { label: "Lunas", value: statusSaatIni.lunas, color: "#10b981", display: `${statusSaatIni.lunas} invoice` },
                  { label: "DP", value: statusSaatIni.dp, color: "#f59e0b", display: `${statusSaatIni.dp} invoice` },
                  { label: "Belum Lunas", value: statusSaatIni.belum_lunas, color: "#ef4444", display: `${statusSaatIni.belum_lunas} invoice` },
                ]}
              />
            </GlassCard>

            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Top 5 Pelanggan</h2>
              <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Berdasarkan nilai invoice, {keteranganPeriode.toLowerCase()}.</p>
              <RankBars items={topPelanggan} emptyText="Belum ada invoice pada periode ini." />
            </GlassCard>

            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Top 5 Item Terlaris</h2>
              <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Produk/jasa berdasarkan nilai penjualan, {keteranganPeriode.toLowerCase()}.</p>
              <RankBars items={topItem} emptyText="Belum ada item terjual pada periode ini." />
            </GlassCard>
          </div>

          {/* Piutang */}
          <GlassCard className="p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Piutang (Invoice Belum Lunas)</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Invoice DP dan belum lunas, terlama di atas.</p>
              </div>
              <span className="whitespace-nowrap rounded-full bg-red-100 dark:bg-red-950/60 px-3 py-1 text-sm font-extrabold text-red-700 dark:text-red-300">
                Total sisa {formatRp(piutang.reduce((s, x) => s + x.sum.remaining, 0))}
              </span>
            </div>
            <div className="space-y-3">
              {piutang.map(({ inv, sum }) => (
                <Link key={inv.id} href={`/invoice/detail/${inv.id}`} className="block min-w-0 border-b border-slate-100 dark:border-slate-800 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-mono font-bold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                    <p className="shrink-0 whitespace-nowrap font-extrabold text-red-600 dark:text-red-400">sisa {formatRp(sum.remaining)}</p>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-xs text-slate-500 dark:text-slate-400">{clientName(inv.client_id)} · terbit {formatDateId(inv.issue_date)} · umur {ageDays(inv.issue_date)} hari{inv.due_date ? ` · jatuh tempo ${formatDateId(inv.due_date)}` : ""}</p>
                    <StatusBadge status={sum.status} />
                  </div>
                </Link>
              ))}
              {piutang.length === 0 && <Empty text="Tidak ada piutang. Semua invoice lunas." />}
            </div>
          </GlassCard>
        </div>
      </div>
    </Shell>
  );
}
