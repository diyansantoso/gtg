"use client";
/** Panel Hasil Pemeriksaan workshop: empat jalan simple jelas
 * (prototype disetujui Diyan 31 Dec 2026). Satu panel, notice
 * hasil di dekat tombol, penyebab gagal wajib. */
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, PackageSearch, Replace, Wrench, XCircle } from "lucide-react";
import type { WorkFlowStatus, WorkRecord } from "../lib/types";
import { HASIL_LABEL, parseHasil, withHasil, type HasilPemeriksaan } from "../lib/hasil-pemeriksaan";

export function HasilPemeriksaanPanel({ work, mode, rabHref, rabLabel, rabApproved, onSave, onSparepart }: {
  work: WorkRecord;
  /** antar = dibawa dari lokasi; diambil = datang ditinggal; ditunggu = datang ditunggu */
  mode: "antar" | "diambil" | "ditunggu";
  rabHref: string; rabLabel: string; rabApproved: boolean;
  onSave: (patch: Partial<WorkRecord>, notice: string) => Promise<boolean>;
  onSparepart: () => void;
}) {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [gagalOpen, setGagalOpen] = useState(false);
  const [penyebab, setPenyebab] = useState("");
  const current = parseHasil(work.notes);
  const doneFlow: WorkFlowStatus = mode === "antar" ? "siap_diantar" : mode === "diambil" ? "siap_diambil" : "selesai";
  const doneLabel = mode === "antar" ? "Siap Diantar" : mode === "diambil" ? "Siap Diambil" : "Selesai";

  async function run(hasil: HasilPemeriksaan, flow: WorkFlowStatus | null, text: string, cause = "") {
    setBusy(hasil); setNotice({ ok: true, text: "Memproses hasil pemeriksaan…" });
    const ok = await onSave({
      notes: withHasil(work.notes, hasil, cause),
      ...(flow ? { flow_status: flow, status: flow === "selesai" ? "selesai" as const : "proses" as const } : {}),
    }, text);
    setBusy("");
    setNotice(ok ? { ok: true, text } : { ok: false, text: "Gagal menyimpan hasil pemeriksaan. Periksa koneksi lalu coba lagi; status belum berubah." });
    if (ok) setGagalOpen(false);
  }
  const btn = "flex min-h-[56px] items-center gap-2.5 rounded-2xl border-2 px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50";
  return (
    <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900" aria-label="Hasil Pemeriksaan">
      <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Hasil Pemeriksaan</p>
      {current && (
        <p className="mt-1.5 text-sm font-extrabold text-navy-700 dark:text-slate-50">
          {HASIL_LABEL[current.hasil]}{current.penyebab ? <span className="font-semibold text-slate-600 dark:text-slate-300"> — {current.penyebab}</span> : null}
        </p>
      )}
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
        <button type="button" disabled={!!busy} onClick={() => void run("hanya_service", doneFlow,
          `Berhasil: Hanya Service, tanpa ganti part. Barang ${doneLabel}.`)}
          className={`${btn} border-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40`}>
          <Wrench className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden />
          <span><span className="block text-[15px] font-extrabold text-emerald-900 dark:text-emerald-100">{busy === "hanya_service" ? "Memproses…" : "Hanya Service"}</span>
          <span className="block text-[13px] font-semibold text-emerald-800 dark:text-emerald-200">Tanpa ganti part, langsung {doneLabel}</span></span>
        </button>
        <button type="button" disabled={!!busy} onClick={() => void run("ganti_part", rabApproved ? doneFlow : null,
          rabApproved ? `Berhasil: part diganti sesuai RAB disetujui. Barang ${doneLabel}.`
            : "Berhasil dicatat: Perlu Penggantian Part. Buat RAB dan tunggu persetujuan pelanggan sebelum part diganti.")}
          className={`${btn} border-sky-300 bg-sky-50 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40`}>
          <Replace className="h-5 w-5 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden />
          <span><span className="block text-[15px] font-extrabold text-sky-900 dark:text-sky-100">{busy === "ganti_part" ? "Memproses…" : "Perlu Penggantian Part"}</span>
          <span className="block text-[13px] font-semibold text-sky-800 dark:text-sky-200">{rabApproved ? `RAB disetujui, selesai ke ${doneLabel}` : "Lewat RAB, persetujuan pelanggan dulu"}</span></span>
        </button>
        <button type="button" disabled={!!busy} onClick={onSparepart}
          className={`${btn} border-violet-300 bg-violet-50 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/40`}>
          <PackageSearch className="h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300" aria-hidden />
          <span><span className="block text-[15px] font-extrabold text-violet-900 dark:text-violet-100">Menunggu Sparepart</span>
          <span className="block text-[13px] font-semibold text-violet-800 dark:text-violet-200">Catat sparepart dan estimasi datang</span></span>
        </button>
        <button type="button" disabled={!!busy} aria-expanded={gagalOpen} onClick={() => setGagalOpen(!gagalOpen)}
          className={`${btn} border-red-300 bg-red-50 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40`}>
          <XCircle className="h-5 w-5 shrink-0 text-red-700 dark:text-red-300" aria-hidden />
          <span><span className="block text-[15px] font-extrabold text-red-900 dark:text-red-100">Gagal · Tidak Bisa Diservice</span>
          <span className="block text-[13px] font-semibold text-red-800 dark:text-red-200">Penyebab wajib, barang kembali apa adanya</span></span>
        </button>
      </div>
      {current?.hasil === "ganti_part" && !rabApproved && (
        <Link href={rabHref} className="mt-2.5 inline-flex min-h-[48px] items-center rounded-xl bg-navy-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:bg-brand">
          {rabLabel}
        </Link>
      )}
      {gagalOpen && (
        <div className="mt-3 rounded-2xl bg-red-50 p-3.5 dark:bg-red-950/40">
          <label className="block text-sm font-extrabold text-red-900 dark:text-red-100" htmlFor={`penyebab-${work.id}`}>
            Penyebab tidak bisa diservice (wajib)
          </label>
          <textarea id={`penyebab-${work.id}`} value={penyebab} onChange={(e) => setPenyebab(e.target.value)} rows={3}
            placeholder="Contoh: mainboard rusak berat, part pengganti tidak tersedia"
            className="mt-1.5 w-full rounded-xl border border-red-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:border-red-800 dark:bg-slate-900 dark:text-slate-100" />
          <button type="button" disabled={!!busy || !penyebab.trim()}
            onClick={() => void run("gagal", doneFlow,
              `Berhasil: Gagal Tidak Bisa Diservice tercatat dengan penyebabnya. Barang ${doneLabel} dalam keadaan sama; invoice menyebut hasil pemeriksaan ini.`, penyebab)}
            className="mt-2 inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-red-700 px-4 py-3 text-[15px] font-extrabold text-white hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50">
            <CheckCircle2 className="h-5 w-5" aria-hidden /> {busy === "gagal" ? "Memproses…" : `Simpan Gagal, Barang ${doneLabel}`}
          </button>
          {!penyebab.trim() && <p className="mt-1.5 text-[13px] font-semibold text-red-800 dark:text-red-200">Isi penyebabnya dulu supaya pelanggan tahu alasannya.</p>}
        </div>
      )}
      {notice && (
        <p role="status" className={`mt-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold ${notice.ok ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" : "bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100"}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
