"use client";

/**
 * Stepper progres beranimasi Jadwal → Pekerjaan → Invoice.
 *
 * Tahap selesai terisi teal berurutan dengan centang muncul,
 * tahap aktif berdenyut lembut, garis penghubung terisi
 * beranimasi saat status berubah, durasi tiap tahap tampil
 * di bawah labelnya. Label konsisten: Booking, Survey/RAB,
 * Terjadwal, Berangkat, Dikerjakan, Workshop/Sparepart (bila
 * ada), Siap Diantar, Antar Kembali, Selesai, Invoice, Lunas.
 * Tahap cabang (Survey/RAB, Workshop, Sparepart, Siap Diantar,
 * Antar Kembali, Invoice, Lunas) hanya tampil bila memang
 * dilalui/terhubung, supaya jalur lurus tetap ringkas.
 * Animasi mati saat prefers-reduced-motion (globals.css) dan
 * stepper tidak menangkap klik (pointer-events-none).
 */
import { Check } from "lucide-react";
import type { Invoice, Payment, RabDocument, WorkRecord, WorkStageEvent, WorkStageKey } from "../lib/types";
import { buildCardTimeline, formatDurasi } from "../lib/durasi-tahap";
import { cx } from "../lib/utils";

interface Step {
  key: string;
  label: string;
  stages: WorkStageKey[];
  state: "done" | "active" | "todo";
  durationMs: number | null;
  running: boolean;
}

export function StepperProgres({ work, events, invoice, payments, invoiceTotal, rab, className, workshopMode, locationLabel }: {
  work: WorkRecord;
  events: WorkStageEvent[];
  invoice?: Invoice | null;
  payments?: Payment[];
  invoiceTotal?: number;
  rab?: RabDocument | null;
  className?: string;
  /** Datang ke Workshop: ditunggu = tanpa Siap Diambil/Diambil. */
  workshopMode?: "ditunggu" | "ditinggal" | null;
  /** Nama tempat/alamat jadwal keluar, mis. Office BVS. */
  locationLabel?: string | null;
}) {
  const timeline = buildCardTimeline({
    work, events, invoice, payments, invoiceTotal,
  });
  const pointFor = (stages: WorkStageKey[]) =>
    timeline.points.find((p) => stages.includes(p.stage));
  const hasStage = (stages: WorkStageKey[]) => Boolean(pointFor(stages));
  const flow = work.flow_status || "";
  const workshopPath = hasStage(["barang_workshop", "siap_diantar", "antar_kembali"])
    || ["barang_workshop", "siap_diantar", "antar_kembali"].includes(flow);
  const sparepartPath = hasStage(["menunggu_sparepart", "sparepart_datang"])
    || flow === "menunggu_sparepart";
  const rabPath = Boolean(rab) || hasStage(["survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui"])
    || ["survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui"].includes(flow);

  const datangPath = hasStage(["pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan"])
    || ["pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan"].includes(flow);
  const defsDatang: Array<{ key: string; label: string; stages: WorkStageKey[]; show: boolean }> = [
    { key: "booking", label: "Booking", stages: ["booking"], show: true },
    { key: "datang", label: "Pelanggan Datang", stages: ["pelanggan_datang"], show: true },
    { key: "dikerjakan-workshop", label: workshopMode === "ditunggu" ? "Dikerjakan di Workshop Ditunggu" : "Dikerjakan di Workshop", stages: ["dikerjakan_workshop", "menunggu_sparepart"], show: true },
    { key: "siap-diambil", label: "Siap Diambil", stages: ["siap_diambil"], show: workshopMode !== "ditunggu" },
    { key: "diambil", label: "Diambil Pelanggan", stages: ["diambil_pelanggan"], show: workshopMode !== "ditunggu" },
    { key: "selesai", label: "Selesai", stages: ["selesai_lokasi", "selesai"], show: true },
    { key: "invoice", label: "Invoice", stages: ["invoice_dibuat"], show: Boolean(invoice) || hasStage(["invoice_dibuat"]) },
    { key: "lunas", label: "Lunas", stages: ["lunas"], show: Boolean(invoice) || hasStage(["lunas"]) },
  ];
  const defs: Array<{ key: string; label: string; stages: WorkStageKey[]; show: boolean }> = datangPath ? defsDatang : [
    { key: "booking", label: "Booking", stages: ["booking"], show: true },
    { key: "survey", label: "Survey/RAB", stages: ["survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui"], show: rabPath },
    { key: "terjadwal", label: "Terjadwal", stages: ["terjadwal"], show: true },
    { key: "berangkat", label: "Berangkat", stages: ["berangkat"], show: true },
    { key: "dikerjakan", label: locationLabel ? `Dikerjakan di Lokasi · ${locationLabel}` : "Dikerjakan di Lokasi", stages: ["dikerjakan_lokasi"], show: true },
    { key: "workshop", label: "Barang Dibawa ke Workshop", stages: ["barang_workshop"], show: workshopPath },
    { key: "sparepart", label: "Sparepart", stages: ["menunggu_sparepart", "sparepart_datang"], show: sparepartPath },
    { key: "siap", label: "Siap Diantar", stages: ["siap_diantar"], show: workshopPath },
    { key: "antar", label: "Antar Kembali", stages: ["antar_kembali"], show: workshopPath },
    { key: "selesai", label: workshopPath ? "Selesai" : locationLabel ? `Selesai di Lokasi · ${locationLabel}` : "Selesai di Lokasi", stages: ["selesai_lokasi", "selesai"], show: true },
    { key: "invoice", label: "Invoice", stages: ["invoice_dibuat"], show: Boolean(invoice) || hasStage(["invoice_dibuat"]) },
    { key: "lunas", label: "Lunas", stages: ["lunas"], show: Boolean(invoice) || hasStage(["lunas"]) },
  ];

  // Tahap aktif dari flow/status kartu; titik terakhir garis
  // waktu menjadi cadangan untuk data lama tanpa flow.
  const flowToKey: Record<string, string> = {
    booking: "booking", survey: "survey", rab_dibuat: "survey",
    menunggu_persetujuan_rab: "survey", rab_disetujui: "survey",
    terjadwal: "terjadwal", berangkat: "berangkat",
    dikerjakan_lokasi: "dikerjakan", barang_workshop: "workshop",
    menunggu_sparepart: "sparepart", siap_diantar: "siap",
    antar_kembali: "antar", selesai: "selesai",
    pelanggan_datang: "datang", dikerjakan_workshop: "dikerjakan-workshop",
    siap_diambil: "siap-diambil", diambil_pelanggan: "diambil",
    invoice_dibuat: "invoice",
  };
  const visible = defs.filter((d) => d.show);
  const lunas = hasStage(["lunas"]);
  let activeKey = lunas ? "lunas"
    : work.status === "selesai" && !invoice ? "selesai"
    : flowToKey[flow] || "";
  if (!activeKey || !visible.some((d) => d.key === activeKey)) {
    const lastPoint = timeline.points[timeline.points.length - 1];
    activeKey = visible.find((d) => lastPoint && d.stages.includes(lastPoint.stage))?.key
      || visible[0]?.key || "booking";
  }
  const activeIdx = Math.max(0, visible.findIndex((d) => d.key === activeKey));

  const steps: Step[] = visible.map((d, i) => {
    const point = pointFor(d.stages);
    const state: Step["state"] = lunas && d.key === "lunas" ? "done"
      : i < activeIdx ? "done"
      : i === activeIdx ? (work.status === "selesai" && d.key === "selesai" && !invoice ? "done" : "active")
      : "todo";
    return {
      ...d, state,
      durationMs: point?.durationMs ?? null,
      running: state === "active" && Boolean(point) && timeline.runningMs != null
        && timeline.points[timeline.points.length - 1]?.stage === point?.stage,
    };
  });
  const progressPct = steps.length > 1
    ? (activeIdx / (steps.length - 1)) * 100 : 100;

  return (
    <div className={cx("pointer-events-none overflow-x-auto pb-1", className)}
      role="img"
      aria-label={`Progres pekerjaan: tahap ${steps[activeIdx]?.label || ""}, ${activeIdx + 1} dari ${steps.length} tahap`}>
      <div className="relative" style={{ minWidth: `${steps.length * 76}px` }}>
        {/* Garis penghubung + isian teal beranimasi */}
        <div aria-hidden className="absolute left-[38px] right-[38px] top-[18px] h-1 rounded-full bg-slate-200 dark:bg-slate-700">
          <div className="stepper-fill h-full rounded-full bg-gradient-to-r from-[var(--gtg-accent)] to-[var(--gtg-accent-2)]"
            style={{ width: `${progressPct}%` }} />
        </div>
        <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(76px, 1fr))` }}>
          {steps.map((step, i) => (
            <li key={step.key} className="flex flex-col items-center px-1 text-center"
              aria-current={step.state === "active" ? "step" : undefined}>
              <span className={cx(
                "relative flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-extrabold transition-colors duration-500",
                step.state === "done" && "border-transparent bg-[var(--gtg-accent-2)] text-white",
                step.state === "active" && "stepper-active border-[var(--gtg-accent)] bg-white text-[var(--gtg-accent)] dark:bg-slate-900",
                step.state === "todo" && "border-slate-300 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500",
              )} style={{ transitionDelay: `${i * 70}ms` }}>
                {step.state === "done"
                  ? <Check className="stepper-check h-[18px] w-[18px]" aria-hidden style={{ animationDelay: `${i * 70}ms` }} />
                  : i + 1}
              </span>
              <span className={cx(
                "mt-1.5 text-[11px] font-extrabold leading-tight",
                step.state === "todo" ? "text-slate-400 dark:text-slate-500" : "text-navy-700 dark:text-slate-100",
              )}>
                {step.label}
              </span>
              <span className="mt-0.5 min-h-[14px] text-[10px] font-semibold leading-tight text-slate-500 dark:text-slate-400">
                {step.durationMs != null
                  ? formatDurasi(step.durationMs)
                  : step.running && timeline.runningMs != null
                    ? `berjalan ${formatDurasi(timeline.runningMs)}`
                    : step.state === "active" ? "sekarang" : ""}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
