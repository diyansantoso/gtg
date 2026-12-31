"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Clock3 } from "lucide-react";
import type { DB } from "../lib/demo";
import {
  analyzeDurations, formatDurasi, type DurationStat,
} from "../lib/durasi-tahap";
import { cx, formatDateId, invoiceTotal } from "../lib/utils";
import { inputCls } from "./ui";

/**
 * Analisa Durasi di Laporan: rata-rata, tercepat, terlama, dan
 * jumlah data dihitung per tahap + total Booking sampai Lunas.
 * Waktu tahap tercatat otomatis; panel ini hanya membaca.
 * Ketuk satu baris untuk melihat kartu penyumbang angkanya.
 */
export function AnalisaDurasiPanel({ db, stageError, clientName }: {
  db: DB;
  stageError: string | null;
  clientName: (id: string | null) => string;
}) {
  const [jobType, setJobType] = useState("");
  const [month, setMonth] = useState("");
  const [includeBackfilled, setIncludeBackfilled] = useState(false);
  const [expanded, setExpanded] = useState("");

  const analysis = useMemo(() => {
    const invoiceTotals: Record<string, number> = {};
    db.invoices.forEach((inv) => {
      invoiceTotals[inv.id] = invoiceTotal(inv, db.items.filter((i) => i.invoice_id === inv.id));
    });
    return analyzeDurations({
      work: db.work,
      events: db.workStageEvents || [],
      invoices: db.invoices,
      payments: db.payments,
      invoiceTotals,
      jobType: jobType || undefined,
      month: month || undefined,
      includeBackfilled,
    });
  }, [db, jobType, month, includeBackfilled]);

  const workById = useMemo(() => new Map(db.work.map((w) => [w.id, w])), [db.work]);
  const monthLabel = (ym: string) => formatDateId(`${ym}-01`).replace(/^\d+ /, "");

  const statRow = (stat: DurationStat, strong = false) => {
    const open = expanded === stat.key;
    return (
      <div key={stat.key} className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${strong ? "rounded-2xl border border-teal-200 bg-teal-50/70 px-3 dark:border-teal-900 dark:bg-teal-950/30" : ""}`}>
        <button
          type="button"
          disabled={stat.count === 0}
          aria-expanded={open}
          onClick={() => setExpanded(open ? "" : stat.key)}
          className="grid min-h-[56px] w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 text-left disabled:cursor-default sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"
        >
          <span className={`min-w-0 break-words text-sm ${strong ? "font-extrabold text-teal-900 dark:text-teal-100" : "font-bold text-slate-800 dark:text-slate-100"}`}>
            {stat.label}
            <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              {stat.count > 0 ? `${stat.count} data dihitung · ketuk untuk kartu penyumbangnya` : "belum ada data"}
            </span>
          </span>
          <span className="text-right sm:text-left">
            <span className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">Rata-rata</span>
            <strong className={`text-[15px] ${strong ? "text-teal-800 dark:text-teal-200" : "text-navy-700 dark:text-slate-50"}`}>
              {stat.avgMs != null ? formatDurasi(stat.avgMs) : "-"}
            </strong>
          </span>
          <span className="hidden sm:block">
            <span className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">Tercepat</span>
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {stat.minMs != null ? formatDurasi(stat.minMs) : "-"}
            </span>
          </span>
          <span className="hidden sm:block">
            <span className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">Terlama</span>
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {stat.maxMs != null ? formatDurasi(stat.maxMs) : "-"}
            </span>
          </span>
          {stat.count > 0 && (
            <ChevronDown aria-hidden className={`hidden h-4 w-4 shrink-0 text-slate-400 transition sm:block ${open ? "rotate-180" : ""}`} />
          )}
          {stat.count > 0 && (
            <span className="col-span-2 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:hidden">
              Tercepat {stat.minMs != null ? formatDurasi(stat.minMs) : "-"} · Terlama {stat.maxMs != null ? formatDurasi(stat.maxMs) : "-"}
            </span>
          )}
        </button>
        {open && stat.count > 0 && (
          <ul className="space-y-1 pb-3">
            {stat.contributors.slice(0, 20).map((c, i) => {
              const w = workById.get(c.workId);
              if (!w) return null;
              return (
                <li key={`${c.workId}-${i}`}>
                  <Link
                    href={`/pekerjaan?kartu=${w.id}&detail=1`}
                    className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800"
                  >
                    <span className="min-w-0">
                      <span className="block break-words font-bold text-slate-800 dark:text-slate-100">{w.description}</span>
                      <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {clientName(w.client_id)} · {w.job_type}
                      </span>
                    </span>
                    <strong className="shrink-0 whitespace-nowrap text-navy-700 dark:text-slate-50">
                      {formatDurasi(c.durationMs)}
                    </strong>
                  </Link>
                </li>
              );
            })}
            {stat.contributors.length > 20 && (
              <li className="px-3 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Menampilkan 20 terlama dari {stat.contributors.length} data.
              </li>
            )}
          </ul>
        )}
      </div>
    );
  };

  return (
    <section className="rise-in mb-5 min-w-0 rounded-3xl border border-white/70 bg-white/75 p-4 shadow-soft ring-1 ring-navy-700/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85 dark:ring-white/5 sm:p-6">
      <div className="mb-1 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-white">
          <Clock3 className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Analisa Durasi Pekerjaan</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Rata-rata lama tiap tahap, dari Booking Masuk sampai Lunas.
            Waktu tahap tercatat otomatis setiap tombol tahap ditekan —
            tidak ada yang perlu diisi.
          </p>
        </div>
      </div>

      {stageError && (
        <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {stageError}
        </p>
      )}

      {/* Saringan sederhana: jenis pekerjaan, bulan booking, belakangan */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
          Jenis pekerjaan
          <select value={jobType} onChange={(e) => setJobType(e.target.value)} className={`${inputCls} mt-1`} aria-label="Jenis pekerjaan analisa durasi">
            <option value="">Semua jenis</option>
            {analysis.jobTypes.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
          Bulan Booking Masuk
          <select value={month} onChange={(e) => setMonth(e.target.value)} className={`${inputCls} mt-1`} aria-label="Bulan analisa durasi">
            <option value="">Semua bulan</option>
            {analysis.months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <label className="flex min-h-[48px] cursor-pointer items-center gap-3 self-end rounded-2xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-700">
          <input
            type="checkbox"
            checked={includeBackfilled}
            onChange={(e) => setIncludeBackfilled(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-teal-600"
          />
          <span className="text-sm font-bold leading-snug text-slate-700 dark:text-slate-200">
            Ikutkan dicatat belakangan
            <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Bawaan tidak ikut, supaya rata-rata tetap jujur
            </span>
          </span>
        </label>
      </div>

      <div className="mt-4 space-y-2">
        {statRow(analysis.totalBookingToLunas, true)}
        {statRow(analysis.totalBookingToSelesai)}
      </div>

      <h3 className="mb-1 mt-5 text-sm font-extrabold text-navy-700 dark:text-slate-50">
        Lama di Tiap Tahap
      </h3>
      {analysis.perStage.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          Belum ada tahap yang selesai tercatat pada pilihan ini. Begitu
          pekerjaan bergerak dari satu tahap ke tahap berikutnya, lama
          tahapnya langsung masuk hitungan di sini.
        </p>
      ) : (
        <div>
          <p className="mt-2 text-xs font-extrabold uppercase tracking-wide text-teal-700 dark:text-teal-300">Di Lokasi Pelanggan</p>
          {analysis.perStage.filter((s) => ["terjadwal","berangkat","dikerjakan_lokasi","selesai_lokasi"].includes(s.key)).map((stat) => statRow(stat))}
          <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-teal-700 dark:text-teal-300">Di Workshop GTG</p>
          {analysis.perStage.filter((s) => ["barang_workshop","pelanggan_datang","dikerjakan_workshop","siap_diambil","diambil_pelanggan","siap_diantar","antar_kembali"].includes(s.key)).map((stat) => statRow(stat))}
          <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-teal-700 dark:text-teal-300">Tahap Lain</p>
          {analysis.perStage.filter((s) => !["terjadwal","berangkat","dikerjakan_lokasi","selesai_lokasi","barang_workshop","pelanggan_datang","dikerjakan_workshop","siap_diambil","diambil_pelanggan","siap_diantar","antar_kembali"].includes(s.key)).map((stat) => statRow(stat))}
        </div>
      )}

      {(analysis.withoutEvents > 0 || analysis.backfilledExcluded > 0) && (
        <p className="mt-3 text-xs font-semibold leading-relaxed text-slate-500 dark:text-slate-400">
          {analysis.withoutEvents > 0 && `${analysis.withoutEvents} kartu lama belum punya catatan waktu tahap, tidak dihitung dan tidak dikarang. `}
          {analysis.backfilledExcluded > 0 && `${analysis.backfilledExcluded} kartu dicatat belakangan tidak ikut hitungan (centang pilihan di atas bila ingin mengikutkannya).`}
        </p>
      )}

      <h3 className="mb-1 mt-6 text-sm font-extrabold text-navy-700 dark:text-slate-50">
        Sedang Berjalan{analysis.running.length > 0 ? ` (${analysis.running.length})` : ""}
      </h3>
      <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        Belum selesai, jadi tidak masuk rata-rata. Diurutkan dari yang
        paling lama menunggu di tahap sekarang.
      </p>
      {analysis.running.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          Tidak ada pekerjaan tercatat yang sedang berjalan pada pilihan ini.
        </p>
      ) : (
        <ul className="space-y-1">
          {analysis.running.slice(0, 10).map((r) => {
            const w = workById.get(r.workId);
            if (!w) return null;
            return (
              <li key={r.workId}>
                <Link
                  href={`/pekerjaan?kartu=${w.id}&detail=1`}
                  className={cx(
                    "flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-slate-200 px-3.5 py-2.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/70",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-bold text-slate-800 dark:text-slate-100">{w.description}</span>
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {clientName(w.client_id)} · {w.job_type} · sekarang {r.stageLabel}
                      {r.backfilled ? " · dicatat belakangan" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <strong className="block whitespace-nowrap text-sm text-amber-700 dark:text-amber-300">
                      {formatDurasi(r.stageMs)}
                    </strong>
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      total berjalan {formatDurasi(r.totalMs)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {analysis.running.length > 10 && (
            <li className="px-1 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Menampilkan 10 terlama dari {analysis.running.length} pekerjaan berjalan.
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
