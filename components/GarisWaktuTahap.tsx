"use client";

import { Clock3 } from "lucide-react";
import { buildCardTimeline, formatDurasi } from "../lib/durasi-tahap";
import { formatDateTimeId } from "../lib/utils";
import type { Invoice, Payment, Profile, WorkRecord, WorkStageEvent } from "../lib/types";

/**
 * Garis waktu tahap satu kartu pekerjaan (detail Pekerjaan).
 * Waktu dicatat otomatis setiap transisi; Diyan tidak mengisi
 * apa pun. Data lama tanpa catatan tampil apa adanya.
 */
export function GarisWaktuTahap({ work, events, invoice, payments, invoiceTotal, stageError, profiles, workshopMode, locationLabel }: {
  work: WorkRecord;
  events: WorkStageEvent[];
  invoice: Invoice | null;
  payments: Payment[];
  invoiceTotal: number;
  stageError: string | null;
  /** Nama petugas per tahap (waktu + siapa yang menekan). */
  profiles?: Profile[];
  workshopMode?: "ditunggu" | "ditinggal" | null;
  /** Nama tempat/alamat jadwal keluar, mis. Office BVS. */
  locationLabel?: string | null;
}) {
  const timeline = buildCardTimeline({ work, events, invoice, payments, invoiceTotal });

  return (
    <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
      <h3 className="flex items-center gap-2 text-sm font-extrabold text-navy-700 dark:text-slate-50">
        <Clock3 className="h-4 w-4 shrink-0" aria-hidden />
        Waktu Tiap Tahap
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Tercatat otomatis setiap tahap berubah, dari Booking Masuk sampai Lunas.
        Tidak ada yang perlu diisi untuk analisa ini.
      </p>

      {stageError && (
        <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[13px] font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {stageError}
        </p>
      )}
      {timeline.backfilled && (
        <p className="mt-3 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          Dicatat belakangan — bawaan tidak ikut rata-rata Laporan
        </p>
      )}

      {timeline.points.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          Waktu tahap belum tercatat untuk kartu ini. Tahap berikutnya yang
          ditekan akan mulai tercatat otomatis.
        </p>
      ) : (
        <>
          {!timeline.hasStageEvents && (
            <p className="mt-3 text-[13px] font-semibold leading-relaxed text-slate-600 dark:text-slate-300">
              Waktu tahap belum tercatat lengkap untuk kartu lama ini; yang
              tampil hanya waktu nyata yang memang sudah ada di data lama.
            </p>
          )}
          <ol className="mt-4 space-y-0">
            {timeline.points.map((point, i) => {
              const last = i === timeline.points.length - 1;
              return (
                <li key={`${point.stage}-${point.at}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
                  {!last && (
                    <span aria-hidden className="absolute left-[7px] top-5 h-[calc(100%-16px)] w-0.5 rounded bg-slate-200 dark:bg-slate-700" />
                  )}
                  <span aria-hidden className={`relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-[3px] ${last && timeline.runningMs != null
                    ? "border-amber-500 bg-amber-100 dark:bg-amber-950"
                    : "border-teal-600 bg-teal-50 dark:bg-teal-950"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <strong className="font-extrabold text-navy-700 dark:text-slate-50">{point.stage === "dikerjakan_workshop" && workshopMode === "ditunggu" ? "Dikerjakan di Workshop Ditunggu" : (point.stage === "dikerjakan_lokasi" || point.stage === "selesai_lokasi") && locationLabel ? `${point.label} · ${locationLabel}` : point.label}</strong>
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {formatDateTimeId(point.at)}
                        {point.createdBy && profiles?.find((x) => x.id === point.createdBy)
                          ? ` · oleh ${profiles.find((x) => x.id === point.createdBy)!.name}`
                          : ""}
                      </span>
                      {point.derived && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          data lama
                        </span>
                      )}
                      {point.backfilled && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                          dicatat belakangan
                        </span>
                      )}
                    </p>
                    {point.durationMs != null && (
                      <p className="mt-0.5 text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                        Lama di tahap ini: {formatDurasi(point.durationMs)}
                      </p>
                    )}
                    {last && timeline.runningMs != null && (
                      <p className="mt-0.5 text-[13px] font-bold text-amber-700 dark:text-amber-300">
                        Sedang berjalan di tahap ini: {formatDurasi(timeline.runningMs)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="rounded-2xl bg-navy-50 px-4 py-3 dark:bg-navy-800/50">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Booking sampai Lunas
              </p>
              <p className="mt-1 text-base font-extrabold text-navy-700 dark:text-slate-50">
                {timeline.totalBookingToLunasMs != null
                  ? formatDurasi(timeline.totalBookingToLunasMs)
                  : timeline.runningMs != null
                    ? "Belum lunas"
                    : "Belum tercatat"}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-800/70">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Booking sampai Selesai
              </p>
              <p className="mt-1 text-base font-extrabold text-navy-700 dark:text-slate-50">
                {timeline.totalBookingToSelesaiMs != null
                  ? formatDurasi(timeline.totalBookingToSelesaiMs)
                  : "Belum tercatat"}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
