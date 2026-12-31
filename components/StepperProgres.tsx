"use client";

/**
 * Stepper progres interaktif Jadwal → Pekerjaan → Invoice.
 * Hanya jalur nyata kartu ini yang tampil: cabang workshop/
 * antar kembali/sparepart/survey hanya bila memang dilalui.
 * Selesai di Lokasi tidak menampilkan workshop/antar kembali.
 * Tahap selesai/aktif diklik melihat waktu, durasi, catatan.
 * Tahap berikutnya diklik update status dengan konfirmasi
 * singkat + notice dekat stepper. Tahap jauh nonaktif beralasan.
 * Tombol utama kartu tetap jalan tercepat.
 */
import { useEffect, useState } from "react";
import { Check, Lock, PackageCheck } from "lucide-react";
import Link from "next/link";
import type { Invoice, Payment, RabDocument, WorkFlowStatus, WorkRecord, WorkStageEvent, WorkStageKey } from "../lib/types";
import { buildCardTimeline, formatDurasi, type TimelinePoint } from "../lib/durasi-tahap";
import { cx, formatDateId } from "../lib/utils";
import { invalidWorkshopEvents, validStageEvents } from "../lib/edit-riwayat";
import { EditRiwayatTahap } from "./EditRiwayatTahap";

interface Step {
  key: string; label: string; stages: WorkStageKey[];
  state: "done" | "active" | "next" | "todo";
  point?: TimelinePoint; durationMs: number | null; running: boolean;
  advanceFlow?: WorkFlowStatus; advanceLabel?: string; disabledReason?: string;
}

export function StepperProgres({ work, events, invoice, payments, invoiceTotal, rab, className, workshopMode, locationLabel, onAdvance, receiptAction }: {
  work: WorkRecord; events: WorkStageEvent[]; invoice?: Invoice | null;
  payments?: Payment[]; invoiceTotal?: number; rab?: RabDocument | null;
  className?: string; workshopMode?: "ditunggu" | "ditinggal" | null;
  locationLabel?: string | null;
  onAdvance?: (flow: WorkFlowStatus, label: string) => Promise<{ ok: boolean; text: string }>;
  /** Satu tombol Tanda Terima terhubung pada jalur workshop. */
  receiptAction?: { label: string; href: string } | null;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const invalidEvents = invalidWorkshopEvents(work, events);
  const timeline = buildCardTimeline({ work, events: validStageEvents(work, events), invoice, payments, invoiceTotal });
  const pointFor = (stages: WorkStageKey[]) => timeline.points.find((p) => stages.includes(p.stage));
  const hasStage = (stages: WorkStageKey[]) => Boolean(pointFor(stages));
  const flow = work.flow_status || "";
  const selesaiLokasi = hasStage(["selesai_lokasi"])
    || (work.status === "selesai" && hasStage(["dikerjakan_lokasi"]) && !hasStage(["barang_workshop"]));
  // Jalur workshop hanya nyata bila tahapnya tercatat/aktif DAN
  // kartu tidak berakhir Selesai di Lokasi.
  const workshopPath = !selesaiLokasi && (hasStage(["barang_workshop", "siap_diantar", "antar_kembali"])
    || ["barang_workshop", "siap_diantar"].includes(flow));
  const sparepartPath = hasStage(["menunggu_sparepart", "sparepart_datang"]) || flow === "menunggu_sparepart";
  const rabPath = Boolean(rab) || hasStage(["survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui"])
    || ["survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui"].includes(flow);
  const datangPath = hasStage(["pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan"])
    || ["pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan"].includes(flow)
    || workshopMode != null;

  type Def = { key: string; label: string; stages: WorkStageKey[]; show: boolean; advanceFlow?: WorkFlowStatus; advanceLabel?: string; disabledReason?: string };
  const defsDatang: Def[] = [
    { key: "booking", label: "Booking", stages: ["booking"], show: true },
    { key: "datang", label: "Pelanggan Datang", stages: ["pelanggan_datang"], show: true, advanceFlow: "pelanggan_datang", advanceLabel: "Pelanggan Datang" },
    { key: "dikerjakan-workshop", label: workshopMode === "ditunggu" ? "Dikerjakan di Workshop Ditunggu" : "Dikerjakan di Workshop", stages: ["dikerjakan_workshop"], show: true, advanceFlow: "dikerjakan_workshop", advanceLabel: "Mulai Dikerjakan di Workshop" },
    { key: "sparepart", label: "Menunggu Sparepart", stages: ["menunggu_sparepart", "sparepart_datang"], show: sparepartPath },
    { key: "siap-diambil", label: "Siap Diambil", stages: ["siap_diambil"], show: workshopMode !== "ditunggu", advanceFlow: "siap_diambil", advanceLabel: "Siap Diambil" },
    { key: "diambil", label: "Diambil Pelanggan", stages: ["diambil_pelanggan"], show: workshopMode !== "ditunggu", advanceFlow: "diambil_pelanggan", advanceLabel: "Diambil Pelanggan" },
    { key: "selesai", label: "Selesai", stages: ["selesai_lokasi", "selesai"], show: true, advanceFlow: "selesai", advanceLabel: workshopMode === "ditunggu" ? "Selesai — Pelanggan Menunggu" : "Selesaikan Pekerjaan" },
    { key: "invoice", label: "Invoice", stages: ["invoice_dibuat"], show: Boolean(invoice) || hasStage(["invoice_dibuat"]) || work.status === "selesai", disabledReason: "Buat invoice dari tombol utama kartu." },
    { key: "lunas", label: "Lunas", stages: ["lunas"], show: Boolean(invoice) || hasStage(["lunas"]), disabledReason: "Catat pembayaran di detail Invoice." },
  ];
  const defs: Def[] = datangPath ? defsDatang : [
    { key: "booking", label: "Booking", stages: ["booking"], show: true },
    { key: "survey", label: "Survey/RAB", stages: ["survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui"], show: rabPath, disabledReason: "Survey dan RAB dikerjakan dari kartu/RAB." },
    { key: "terjadwal", label: "Terjadwal", stages: ["terjadwal"], show: true, advanceFlow: "terjadwal", advanceLabel: "Terjadwal Keluar" },
    { key: "berangkat", label: "Berangkat", stages: ["berangkat"], show: true, advanceFlow: "berangkat", advanceLabel: "Berangkat Sekarang" },
    { key: "dikerjakan", label: locationLabel ? `Dikerjakan di Lokasi · ${locationLabel}` : "Dikerjakan di Lokasi", stages: ["dikerjakan_lokasi"], show: true, advanceFlow: "dikerjakan_lokasi", advanceLabel: "Sampai & Mulai Dikerjakan" },
    { key: "workshop", label: "Pengambilan · Barang Dibawa ke Workshop", stages: ["barang_workshop"], show: workshopPath, advanceFlow: "barang_workshop", advanceLabel: "Pengambilan · Barang Dibawa ke Workshop" },
    { key: "dikerjakan-workshop", label: "Dikerjakan di Workshop", stages: ["dikerjakan_workshop"], show: workshopPath, advanceFlow: "dikerjakan_workshop", advanceLabel: "Mulai Dikerjakan di Workshop" },
    { key: "sparepart", label: "Menunggu Sparepart", stages: ["menunggu_sparepart", "sparepart_datang"], show: sparepartPath, disabledReason: "Isi sparepart dan estimasi dari tombol Menunggu Sparepart." },
    { key: "siap", label: "Selesai · Siap Diantar", stages: ["siap_diantar"], show: workshopPath, advanceFlow: "siap_diantar", advanceLabel: "Selesai · Siap Diantar" },
    { key: "antar", label: "Antar Kembali", stages: ["antar_kembali"], show: workshopPath, advanceFlow: "berangkat", advanceLabel: "Berangkat Antar Kembali" },
    { key: "selesai", label: workshopPath ? "Selesai" : locationLabel ? `Selesai di Lokasi · ${locationLabel}` : "Selesai di Lokasi", stages: ["selesai_lokasi", "selesai"], show: true, advanceFlow: "selesai", advanceLabel: workshopPath ? "Selesai" : "Selesai di Lokasi" },
    { key: "invoice", label: "Invoice", stages: ["invoice_dibuat"], show: Boolean(invoice) || hasStage(["invoice_dibuat"]) || work.status === "selesai", disabledReason: "Buat invoice dari tombol utama kartu." },
    { key: "lunas", label: "Lunas", stages: ["lunas"], show: Boolean(invoice) || hasStage(["lunas"]), disabledReason: "Catat pembayaran di detail Invoice." },
  ];

  const flowToKey: Record<string, string> = {
    booking: "booking", survey: "survey", rab_dibuat: "survey",
    menunggu_persetujuan_rab: "survey", rab_disetujui: "survey",
    terjadwal: "terjadwal", berangkat: "berangkat",
    dikerjakan_lokasi: "dikerjakan", barang_workshop: "workshop",
    menunggu_sparepart: "sparepart", siap_diantar: "siap",
    selesai: "selesai", pelanggan_datang: "datang",
    dikerjakan_workshop: "dikerjakan-workshop",
    siap_diambil: "siap-diambil", diambil_pelanggan: "diambil",
    invoice_dibuat: "invoice",
  };
  const visible = defs.filter((d) => d.show);
  const lunas = hasStage(["lunas"]);
  let activeKey = lunas ? "lunas" : flowToKey[flow] || "";
  if (!activeKey || !visible.some((d) => d.key === activeKey)) {
    const lastPoint = timeline.points[timeline.points.length - 1];
    activeKey = visible.find((d) => lastPoint && d.stages.includes(lastPoint.stage))?.key || visible[0]?.key || "booking";
  }
  const activeIdx = Math.max(0, visible.findIndex((d) => d.key === activeKey));
  const finished = lunas || (work.status === "selesai" && activeKey === "selesai" && !invoice);

  const steps: Step[] = visible.map((d, i) => {
    const point = pointFor(d.stages);
    const state: Step["state"] = (lunas && d.key === "lunas") || (finished && i <= activeIdx) ? "done"
      : i < activeIdx ? "done"
      : i === activeIdx ? "active"
      : i === activeIdx + 1 ? "next" : "todo";
    return { ...d, state, point, durationMs: point?.durationMs ?? null,
      running: state === "active" && Boolean(point) && timeline.runningMs != null
        && timeline.points[timeline.points.length - 1]?.stage === point?.stage };
  });
  const progressPct = steps.length > 1 ? (activeIdx / (steps.length - 1)) * 100 : 100;
  const selectedStep = steps.find((s) => s.key === selected) || null;
  const confirmStep = steps.find((s) => s.key === confirmKey) || null;

  async function runAdvance(step: Step) {
    if (!step.advanceFlow || !onAdvance || busy) return;
    setBusy(true); setNotice({ ok: true, text: `Memproses: ${step.advanceLabel || step.label}…` });
    const res = await onAdvance(step.advanceFlow, step.advanceLabel || step.label);
    setBusy(false); setConfirmKey(null); setNotice(res);
    if (res.ok) setSelected(step.key);
  }

  function clickStep(step: Step) {
    setNotice(null);
    if (step.state === "next") {
      if (step.advanceFlow && onAdvance) { setSelected(step.key); setConfirmKey(step.key); }
      else { setSelected(step.key); setConfirmKey(null); }
      return;
    }
    setConfirmKey(null);
    setSelected(selected === step.key ? null : step.key);
  }

  const corePoint = (stages: WorkStageKey[]) => timeline.points.find((pt) => stages.includes(pt.stage));
  const siapPoint = corePoint(["siap_diantar", "siap_diambil"]);
  const antarPoint = timeline.points.find((pt) => pt.stage === "antar_kembali"
    || (pt.stage === "berangkat" && siapPoint && pt.at > siapPoint.at));
  const coreRows: Array<{ label: string; point?: TimelinePoint }> = datangPath ? [
    { label: "Mulai Dikerjakan", point: corePoint(["dikerjakan_workshop"]) },
    { label: "Selesai Dikerjakan", point: corePoint(["siap_diambil"]) || corePoint(["selesai"]) },
    ...(workshopMode === "ditunggu" ? [] : [
      { label: "Siap Diambil", point: corePoint(["siap_diambil"]) },
      { label: "Diambil Pelanggan", point: corePoint(["diambil_pelanggan"]) },
    ]),
  ] : workshopPath ? [
    { label: "Mulai Dikerjakan", point: corePoint(["dikerjakan_lokasi", "dikerjakan_workshop"]) },
    { label: "Selesai Dikerjakan", point: siapPoint || corePoint(["selesai"]) },
    { label: "Siap Diantar", point: corePoint(["siap_diantar"]) },
    { label: "Berangkat Antar Kembali", point: antarPoint },
    { label: "Diterima Pelanggan", point: antarPoint ? corePoint(["selesai"]) : undefined },
  ] : [
    { label: "Mulai Dikerjakan", point: corePoint(["dikerjakan_lokasi"]) },
    { label: "Selesai Dikerjakan", point: corePoint(["selesai_lokasi", "selesai"]) },
  ];
  const timeText = (iso: string) => `${formatDateId(iso.slice(0, 10))} ${new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Makassar" })}`;

  return (
    <div className={className}>
      <div className="overflow-x-auto pb-1" aria-label={`Progres pekerjaan: tahap ${steps[activeIdx]?.label || ""}, ${activeIdx + 1} dari ${steps.length} tahap. Ketuk tahap untuk detail atau update.`}>
        <div className="relative" style={{ minWidth: `${steps.length * 84}px` }}>
          <div aria-hidden className="absolute left-[42px] right-[42px] top-[22px] h-1 rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="stepper-fill h-full rounded-full bg-gradient-to-r from-[var(--gtg-accent)] to-[var(--gtg-accent-2)]" style={{ width: `${progressPct}%` }} />
          </div>
          <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(84px, 1fr))` }}>
            {steps.map((step, i) => {
              const far = step.state === "todo";
              return (
                <li key={step.key} aria-current={step.state === "active" ? "step" : undefined}>
                  <button type="button" disabled={far || busy} onClick={() => clickStep(step)}
                    title={far ? `Belum waktunya: selesaikan tahap ${steps[activeIdx]?.label || "sekarang"} dulu` : step.state === "next" ? `Ketuk untuk update ke ${step.label}` : `Ketuk lihat detail ${step.label}`}
                    aria-label={far ? `${step.label}, belum waktunya` : step.state === "next" ? `Update status ke ${step.label}` : `Detail tahap ${step.label}`}
                    className={cx("flex min-h-[44px] w-full flex-col items-center rounded-2xl px-1 py-1 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gtg-accent)]",
                      far ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/40",
                      selected === step.key && "bg-teal-50 ring-1 ring-inset ring-teal-600/40 dark:bg-teal-950/50")}>
                    <span className={cx("relative flex h-11 w-11 items-center justify-center rounded-full border-2 text-xs font-extrabold transition-colors duration-500",
                      step.state === "done" && "border-transparent bg-[var(--gtg-accent-2)] text-white",
                      step.state === "active" && "stepper-active border-[var(--gtg-accent)] bg-white text-[var(--gtg-accent)] dark:bg-slate-900",
                      step.state === "next" && "border-dashed border-[var(--gtg-accent)] bg-teal-50 text-[var(--gtg-accent)] dark:bg-teal-950/50",
                      step.state === "todo" && "border-slate-300 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500")}
                      style={{ transitionDelay: `${i * 70}ms` }}>
                      {step.state === "done" ? <Check className="stepper-check h-[18px] w-[18px]" aria-hidden style={{ animationDelay: `${i * 70}ms` }} />
                        : far ? <Lock className="h-4 w-4" aria-hidden /> : i + 1}
                    </span>
                    <span className={cx("mt-1.5 text-[11px] font-extrabold leading-tight",
                      step.state === "todo" ? "text-slate-400 dark:text-slate-500" : "text-navy-700 dark:text-slate-100")}>{step.label}</span>
                    <span className="mt-0.5 min-h-[14px] text-[10px] font-semibold leading-tight text-slate-500 dark:text-slate-400">
                      {step.durationMs != null ? formatDurasi(step.durationMs)
                        : step.running && timeline.runningMs != null ? `berjalan ${formatDurasi(timeline.runningMs)}`
                        : step.state === "active" ? "sekarang" : step.state === "next" ? "ketuk update" : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {selectedStep && !confirmStep && (
        <div role="status" className="mt-2 rounded-2xl bg-teal-50 px-3.5 py-3 text-sm leading-relaxed text-teal-950 dark:bg-teal-950/40 dark:text-teal-100">
          <p className="font-extrabold">{selectedStep.label}</p>
          {selectedStep.point ? (
            <p className="mt-0.5 font-semibold">
              {timeText(selectedStep.point.at)}
              {selectedStep.durationMs != null ? ` · lama tahap ${formatDurasi(selectedStep.durationMs)}` : ""}
              {selectedStep.point.backfilled ? " · dicatat belakangan" : selectedStep.point.derived ? " · dari data lama" : ""}
              {work.notes && selectedStep.state !== "next" ? "" : ""}
            </p>
          ) : selectedStep.state === "next" ? (
            <p className="mt-0.5 font-semibold">{selectedStep.disabledReason || (onAdvance ? "Tahap berikutnya. Ketuk lagi untuk konfirmasi update." : "Tahap berikutnya. Update dari tombol utama kartu.")}</p>
          ) : (
            <p className="mt-0.5 font-semibold">Waktu tahap ini belum tercatat.</p>
          )}
          {receiptAction && ["workshop", "dikerjakan-workshop", "siap", "siap-diambil", "diambil"].includes(selectedStep.key) && (
            <div className="mt-2">
              <Link href={receiptAction.href} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-teal-700 bg-white px-3.5 py-2 text-sm font-extrabold text-teal-900 hover:bg-teal-100 dark:bg-slate-900 dark:text-teal-100">
                <PackageCheck className="h-4 w-4" aria-hidden /> {receiptAction.label}
              </Link>
            </div>
          )}
          {selectedStep.state === "active" && selectedStep.key === "dikerjakan" && onAdvance && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => setConfirmKey("selesai")}
                className="min-h-[44px] rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-extrabold text-white hover:bg-teal-800 disabled:opacity-50">Selesai di Lokasi</button>
              <button type="button" disabled={busy} onClick={() => void runAdvance({ ...selectedStep, key: "workshop", label: "Barang Dibawa ke Workshop", advanceFlow: "barang_workshop", advanceLabel: "Pengambilan · Barang Dibawa ke Workshop" })}
                className="min-h-[44px] rounded-xl border-2 border-amber-500 bg-white px-3.5 py-2 text-sm font-extrabold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:bg-slate-900 dark:text-amber-100">Pengambilan · Barang Dibawa ke Workshop</button>
            </div>
          )}
        </div>
      )}

      {confirmStep && (
        <div className="mt-2 rounded-2xl border-2 border-teal-600/40 bg-white px-3.5 py-3 text-sm dark:bg-slate-900" role="alertdialog" aria-label={`Konfirmasi update ke ${confirmStep.label}`}>
          <p className="font-extrabold text-navy-700 dark:text-slate-50">Update status ke {confirmStep.advanceLabel || confirmStep.label}?</p>
          <p className="mt-0.5 font-semibold text-slate-600 dark:text-slate-300">Waktu sekarang tercatat otomatis di history. Tombol utama kartu tetap bisa dipakai.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void runAdvance(confirmStep)}
              className="min-h-[44px] flex-1 rounded-xl bg-teal-700 px-4 py-2 font-extrabold text-white hover:bg-teal-800 disabled:opacity-50 sm:flex-none">{busy ? "Memproses…" : "Ya, Update"}</button>
            <button type="button" disabled={busy} onClick={() => setConfirmKey(null)}
              className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
          </div>
        </div>
      )}

      {coreRows.length > 0 && (
        <div className="mt-2 rounded-2xl bg-navy-50 px-3.5 py-3 dark:bg-navy-800/50" aria-label="Waktu proses inti">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Waktu Proses Inti · WITA</p>
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {coreRows.map((r, i) => {
              const next = coreRows.slice(i + 1).find((x) => x.point)?.point;
              const live = r.point && !next && !lunas && work.status !== "selesai";
              const dur = r.point ? (next ? new Date(next.at).getTime() - new Date(r.point.at).getTime() : live ? nowTick - new Date(r.point.at).getTime() : null) : null;
              return (
                <li key={r.label} className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2 text-sm dark:bg-slate-900/60">
                  <span className="font-extrabold text-navy-700 dark:text-slate-100">{r.label}</span>
                  <span className="text-right font-semibold text-slate-600 dark:text-slate-300">
                    {r.point ? <>{timeText(r.point.at)}{dur != null && dur >= 0 ? <span className="block text-xs font-bold text-teal-700 dark:text-teal-300">{live ? "berjalan " : "durasi "}{formatDurasi(dur)}</span> : null}</> : "belum"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {invalidEvents.length > 0 && (
        <p role="status" className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          Ada {invalidEvents.length} tahap workshop/antar yang tercatat sesudah pekerjaan selesai di lokasi, jadi tidak ditampilkan sebagai jalur nyata. Admin bisa menghapusnya lewat Edit Riwayat Tahap.
        </p>
      )}
      <div className="mt-2"><EditRiwayatTahap work={work} events={events} onNotice={setNotice} /></div>
      {notice && (
        <p role="status" className={cx("mt-2 rounded-xl px-3.5 py-2.5 text-sm font-bold",
          notice.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
            : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200")}>{notice.text}</p>
      )}
    </div>
  );
}
