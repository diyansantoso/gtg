"use client";

/**
 * Lembar Laporan Hasil Pekerjaan (template final disetujui Diyan
 * 2 Jan 2027): kop resmi dokumen it.gtg (DocumentHeader Brand.tsx,
 * desain D bawaan), formal dua kolom label-isi, ringkasan hasil,
 * proses ringkas, 3 foto Sebelum/Proses Kerja/Sesudah, garansi
 * termasuk tanpa hari pasti, tanda tangan teknisi/pelanggan.
 * Cetak: .print-area + .doc-sheet (globals.css) = tepat 1 lembar A4
 * untuk case normal. HP: isi 16px, label di atas isi.
 */
import { DocumentHeader } from "./Brand";
import type { Settings, WorkReportSnapshot } from "../lib/types";
import { WORK_PHOTO_KIND_LABEL, WORK_PROBLEM_STATUS_LABEL } from "../lib/types";
import { reportNoLabel } from "../lib/catatan-masalah";
import { formatDateId, formatPhoneId } from "../lib/utils";

export interface LaporanHasilViewData {
  no: number;
  issueDate: string;
  snapshot: WorkReportSnapshot;
  /** URL foto per photo_id (signed URL privat / data URL demo). */
  photoUrls: Record<string, string>;
}

export function LaporanHasilPreview({ data, settings, printArea = true }: {
  data: LaporanHasilViewData;
  settings: Settings;
  /** false = pratinjau layar saja (cetak lewat salinan portal print-only). */
  printArea?: boolean;
}) {
  const snap = data.snapshot;
  const wa = settings.whatsapp ? formatPhoneId(settings.whatsapp) : "";
  const rows: Array<[string, string]> = [];
  for (const [idx, c] of snap.cases.entries()) {
    const prefix = snap.cases.length > 1 ? `Masalah ${idx + 1} — ` : "";
    if (c.complaint?.trim()) rows.push([`${prefix}Keluhan awal`, c.complaint.trim()]);
    rows.push([`${prefix}Masalah ditemukan`, c.problem_found]);
    if (c.cause?.trim()) rows.push([`${prefix}Penyebab`, c.cause.trim()]);
    if (c.action_taken?.trim()) rows.push([`${prefix}Tindakan dilakukan`, c.action_taken.trim()]);
    if (c.parts?.trim()) rows.push([`${prefix}Alat/part`, c.parts.trim()]);
    if (c.result?.trim()) rows.push([`${prefix}Hasil akhir`, c.result.trim()]);
    if (c.recommendation?.trim()) rows.push([`${prefix}Rekomendasi`, c.recommendation.trim()]);
    rows.push([`${prefix}Status`, WORK_PROBLEM_STATUS_LABEL[c.status] || c.status]);
  }
  const meta: Array<[string, string]> = [
    ["Pelanggan", [snap.client_name, snap.client_company].filter(Boolean).join(" — ")],
    ["Lokasi", snap.location || snap.client_address || "di tempat"],
    ["Tanggal pekerjaan", formatDateId(snap.work_date)],
    ["Status", "Selesai"],
  ];

  return (
    <div className={printArea ? "print-area" : undefined}>
      <article className="doc-sheet relative mx-auto w-full max-w-[820px] overflow-hidden rounded-md border border-slate-200 bg-white px-5 py-6 text-slate-800 shadow-card print:shadow-none sm:px-10 sm:py-8">
        <DocumentHeader
          settings={settings}
          title="LAPORAN HASIL PEKERJAAN"
          number={reportNoLabel(data.no)}
          lines={[formatDateId(data.issueDate), "Status: Selesai"]}
        />
        <p className="mt-3 text-center text-base font-semibold leading-relaxed text-slate-600 sm:text-[12.5px]">
          {snap.work_description}{snap.device ? ` · ${snap.device}` : ""} · {snap.job_type}
        </p>

        <div className="mt-4 grid grid-cols-2 border border-slate-200 bg-slate-50 sm:grid-cols-4">
          {meta.map(([label, value]) => (
            <div key={label} className="border-r border-slate-200 px-3 py-2.5 last:border-r-0">
              <small className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</small>
              <b className="break-words text-base leading-snug text-navy-700 sm:text-sm">{value}</b>
            </div>
          ))}
        </div>

        <p className="mt-3.5 border border-teal-600 bg-emerald-50 px-3.5 py-2.5 text-base leading-[1.65] text-slate-800 sm:text-sm sm:leading-[1.55]">
          <b>Ringkasan hasil:</b> {snap.summary}
        </p>

        <table className="mt-2 w-full border-collapse">
          <tbody>
            {rows.map(([label, value], i) => (
              <tr key={i} className="block border-b border-slate-200 last:border-b-0 sm:table-row">
                <th scope="row" className="block pb-0.5 pt-2.5 text-left align-top text-base font-extrabold text-[#0284C7] sm:table-cell sm:w-[170px] sm:py-2 sm:pr-2.5 sm:text-sm sm:text-navy-700">
                  {label}
                </th>
                <td className="block whitespace-pre-wrap break-words pb-2.5 align-top text-base leading-[1.65] sm:table-cell sm:py-2 sm:pl-3.5 sm:text-sm sm:leading-[1.6]">
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {snap.process_steps.length > 0 && (
          <section className="mt-4 border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <b className="block text-base text-navy-700 sm:text-sm">Proses pekerjaan</b>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-base leading-[1.65] sm:text-sm sm:leading-[1.6]">
              {snap.process_steps.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </section>
        )}

        {snap.photos.length > 0 && (
          <section className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Foto pekerjaan">
            {snap.photos.map((photo) => (
              <figure key={photo.photo_id} className="text-center">
                {data.photoUrls[photo.photo_id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={data.photoUrls[photo.photo_id]}
                    alt={`${WORK_PHOTO_KIND_LABEL[photo.kind]}${photo.caption ? `: ${photo.caption}` : ""}`}
                    className="block aspect-[4/3] w-full rounded border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center rounded border border-slate-200 bg-slate-50 text-xs font-bold text-slate-400">
                    Foto privat
                  </div>
                )}
                <figcaption className="mt-1.5 text-[12.5px] font-bold leading-snug text-slate-500">
                  {WORK_PHOTO_KIND_LABEL[photo.kind]}{photo.caption ? ` — ${photo.caption}` : ""}
                </figcaption>
              </figure>
            ))}
          </section>
        )}

        <section className="doc-keep-closing mt-5 border-t border-slate-200 pt-3 text-base leading-[1.65] sm:text-sm sm:leading-[1.6]">
          <b>Garansi termasuk</b> untuk pekerjaan dan alat yang diganti pada laporan ini,
          sesuai ketentuan layanan GTG COMPUTER.
          {wa ? <> Bila ada kendala pada hasil pekerjaan ini, hubungi WA: {wa}.</> : null}
        </section>

        <section className="doc-signature mt-6 grid grid-cols-1 gap-6 text-base sm:grid-cols-2 sm:text-sm">
          <div>
            Teknisi GTG COMPUTER
            <div className="doc-signature-space mt-[52px] w-[82%] border-b border-slate-800" />
            <small className="mt-1.5 block text-slate-500">{snap.technician_name}</small>
          </div>
          <div>
            Pelanggan
            <div className="doc-signature-space mt-[52px] w-[82%] border-b border-slate-800" />
            <small className="mt-1.5 block text-slate-500">
              {[snap.client_name, snap.client_company].filter(Boolean).join(" — ")}
            </small>
          </div>
        </section>
      </article>
    </div>
  );
}
