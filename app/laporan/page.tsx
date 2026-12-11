"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight, ArrowUpRight, CalendarRange, CheckCircle2, Download, Minus, ReceiptText, Wallet,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Empty, PageTitle, StatusBadge } from "../../components/ui";
import { AreaChart, DonutChart, RankBars, type AreaPoint } from "../../components/charts";
import { invoiceSummary, useStore } from "../../lib/store";
import {
  BULAN_SINGKAT, addDaysISO, cx, deriveStatus, downloadCsv, formatDateId, formatRp, formatRpSingkat,
  invoiceNoLabel, invoiceTotal, todayISO,
} from "../../lib/utils";
import type { InvoiceItem } from "../../lib/types";

type Periode = "harian" | "mingguan" | "bulanan" | "tahunan";
type Metrik = "pendapatan" | "nota" | "pekerjaan";

const PERIODE_LABEL: Record<Periode, string> = {
  harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan", tahunan: "Tahunan",
};
const METRIK_LABEL: Record<Metrik, string> = {
  pendapatan: "Pendapatan", nota: "Nilai Nota", pekerjaan: "Pekerjaan",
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
      "rise-in rounded-3xl border border-white/70 bg-white/75 shadow-soft ring-1 ring-navy-700/5 backdrop-blur-xl",
      className
    )}>
      {children}
    </section>
  );
}

function DeltaPill({ cur, prev }: { cur: number; prev: number }) {
  if (prev === 0 && cur === 0)
    return <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500"><Minus className="h-3 w-3" /> —</span>;
  if (prev === 0)
    return <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700"><ArrowUpRight className="h-3 w-3" /> baru</span>;
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const naik = pct >= 0;
  return (
    <span className={cx(
      "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold",
      naik ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
    )}>
      {naik ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {naik ? "+" : ""}{pct.toFixed(1).replace(".", ",")}%
    </span>
  );
}

export default function LaporanPage() {
  const { db } = useStore();
  const today = todayISO();
  const [periode, setPeriode] = useState<Periode>("harian");
  const [metrik, setMetrik] = useState<Metrik>("pendapatan");
  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "Tanpa nama";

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
      .filter((p) => { const d = p.paid_at.slice(0, 10); return d >= r.start && d <= r.end; })
      .reduce((s, p) => s + p.amount, 0),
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
    const nilai = metrik === "pendapatan" ? b.pendapatan : metrik === "nota" ? b.nilaiNota : b.pekerjaan;
    const lines = [
      metrik === "pekerjaan" ? `${b.pekerjaan} pekerjaan selesai` : formatRp(nilai),
    ];
    if (metrik !== "pendapatan") lines.push(`Pendapatan ${formatRp(b.pendapatan)}`);
    lines.push(`${b.jumlahNota} nota terbit`);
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
      .map(([id, v]) => ({ name: clientName(id === "-" ? null : id), value: v.total, display: formatRp(v.total), sub: `${v.count} nota` }))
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

  const kartu = [
    { label: "Pendapatan", icon: Wallet, value: formatRp(total.pendapatan), cur: total.pendapatan, prev: prev.pendapatan, grad: "from-navy-700 to-brand" },
    { label: "Nilai Nota Terbit", icon: ReceiptText, value: formatRp(total.nilaiNota), cur: total.nilaiNota, prev: prev.nilaiNota, grad: "from-brand to-sky2" },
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
          <PageTitle title="Laporan" subtitle="Pendapatan, nota, pekerjaan, dan piutang GTG COMPUTER."
            action={
              <div className="flex gap-2">
                <Btn variant="outline" onClick={exportWork}><Download className="h-4 w-4" /> CSV Pekerjaan</Btn>
                <Btn variant="outline" onClick={exportInvoices}><Download className="h-4 w-4" /> CSV Nota</Btn>
              </div>
            } />

          {/* Tab periode */}
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <div className="inline-flex max-w-full rounded-full border border-white/70 bg-white/70 p-1 shadow-soft ring-1 ring-navy-700/5 backdrop-blur-xl" role="tablist" aria-label="Periode laporan">
              {(Object.keys(PERIODE_LABEL) as Periode[]).map((p) => (
                <button
                  key={p}
                  role="tab"
                  aria-selected={periode === p}
                  onClick={() => setPeriode(p)}
                  className={cx(
                    "rounded-full px-3.5 py-2 text-sm font-bold transition sm:px-5",
                    periode === p
                      ? "bg-gradient-to-r from-navy-700 via-brand to-sky2 text-white shadow-soft"
                      : "text-slate-500 hover:text-navy-700"
                  )}
                >
                  {PERIODE_LABEL[p]}
                </button>
              ))}
            </div>
            <p className="text-sm font-semibold text-slate-500">
              {keteranganPeriode} · {formatDateId(jendela.start)} – {formatDateId(jendela.end)}
            </p>
          </div>
          <p className="mb-5 text-xs font-semibold text-slate-400">
            Persen pada kartu membandingkan dengan periode sebelumnya yang sama panjangnya.
          </p>

          {/* Kartu ringkasan */}
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kartu.map((k) => (
              <GlassCard key={k.label} className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className={cx("flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-soft", k.grad)}>
                    <k.icon className="h-5 w-5" />
                  </span>
                  <DeltaPill cur={k.cur} prev={k.prev} />
                </div>
                <p className="mt-3 truncate text-xl font-extrabold tracking-tight text-navy-700 sm:text-2xl" title={k.value}>{k.value}</p>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{k.label}</p>
              </GlassCard>
            ))}
          </div>

          {/* Grafik utama */}
          <GlassCard className="mb-5 p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-navy-700">{METRIK_LABEL[metrik]} {PERIODE_LABEL[periode]}</h2>
                <p className="text-sm text-slate-500">
                  {metrik === "pendapatan" ? "Berdasarkan pembayaran yang masuk." :
                   metrik === "nota" ? "Total nota terbit, di luar nota batal." :
                   "Catatan pekerjaan berstatus selesai."}
                  {" "}Sentuh grafik untuk rincian.
                </p>
              </div>
              <div className="inline-flex rounded-full bg-navy-50 p-1" role="group" aria-label="Metrik grafik">
                {(Object.keys(METRIK_LABEL) as Metrik[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMetrik(m)}
                    aria-pressed={metrik === m}
                    className={cx(
                      "rounded-full px-3 py-1.5 text-xs font-bold transition sm:text-sm",
                      metrik === m ? "bg-white text-navy-700 shadow-card" : "text-slate-500 hover:text-navy-700"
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
              <div className="flex h-56 flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-navy-50 to-sky2/10 text-center">
                <p className="font-extrabold text-navy-700">Belum ada data pada periode ini</p>
                <p className="mt-1 max-w-sm px-4 text-sm text-slate-500">
                  Catat pekerjaan, buat nota, atau terima pembayaran — grafik {PERIODE_LABEL[periode].toLowerCase()} akan terisi otomatis.
                </p>
              </div>
            )}
          </GlassCard>

          {/* Panel pendukung */}
          <div className="mb-5 grid gap-5 md:grid-cols-2">
            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700">Komposisi Nilai Nota</h2>
              <p className="mb-4 text-sm text-slate-500">Produk dari katalog vs jasa &amp; item manual, {keteranganPeriode.toLowerCase()}.</p>
              <DonutChart
                centerLabel="Nilai item"
                centerValue={formatRpSingkat(komposisi.produk + komposisi.jasaManual)}
                emptyText="Belum ada nota pada periode ini"
                segments={[
                  { label: "Produk", value: komposisi.produk, color: "#2563eb", display: formatRp(komposisi.produk) },
                  { label: "Jasa & Manual", value: komposisi.jasaManual, color: "#38bdf8", display: formatRp(komposisi.jasaManual) },
                ]}
              />
            </GlassCard>

            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700">Status Nota Saat Ini</h2>
              <p className="mb-4 text-sm text-slate-500">Semua nota yang pernah terbit, di luar nota batal.</p>
              <DonutChart
                centerLabel="Total nota"
                centerValue={String(statusSaatIni.lunas + statusSaatIni.dp + statusSaatIni.belum_lunas)}
                emptyText="Belum ada nota"
                segments={[
                  { label: "Lunas", value: statusSaatIni.lunas, color: "#10b981", display: `${statusSaatIni.lunas} nota` },
                  { label: "DP", value: statusSaatIni.dp, color: "#f59e0b", display: `${statusSaatIni.dp} nota` },
                  { label: "Belum Lunas", value: statusSaatIni.belum_lunas, color: "#ef4444", display: `${statusSaatIni.belum_lunas} nota` },
                ]}
              />
            </GlassCard>

            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700">Top 5 Pelanggan</h2>
              <p className="mb-4 text-sm text-slate-500">Berdasarkan nilai nota, {keteranganPeriode.toLowerCase()}.</p>
              <RankBars items={topPelanggan} emptyText="Belum ada nota pada periode ini." />
            </GlassCard>

            <GlassCard className="p-4 sm:p-6">
              <h2 className="text-base font-extrabold text-navy-700">Top 5 Item Terlaris</h2>
              <p className="mb-4 text-sm text-slate-500">Produk/jasa berdasarkan nilai penjualan, {keteranganPeriode.toLowerCase()}.</p>
              <RankBars items={topItem} emptyText="Belum ada item terjual pada periode ini." />
            </GlassCard>
          </div>

          {/* Piutang */}
          <GlassCard className="p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-navy-700">Piutang (Nota Belum Lunas)</h2>
                <p className="text-sm text-slate-500">Nota DP dan belum lunas, terlama di atas.</p>
              </div>
              <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-extrabold text-red-700">
                Total sisa {formatRp(piutang.reduce((s, x) => s + x.sum.remaining, 0))}
              </span>
            </div>
            <div className="space-y-3">
              {piutang.map(({ inv, sum }) => (
                <Link key={inv.id} href={`/nota/detail/${inv.id}`} className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0 hover:opacity-80">
                  <div className="min-w-0">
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
            </div>
          </GlassCard>
        </div>
      </div>
    </Shell>
  );
}
