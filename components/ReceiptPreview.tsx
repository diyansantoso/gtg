"use client";

import type { DocumentSignature, ReceiptEstimateEvent, ReceiptStatus, ReceiptStatusEvent, Settings } from "../lib/types";
import { formatDateId, formatDateTimeId, receiptNoLabel } from "../lib/utils";
import { ClientWhatsapp, DocumentHeader } from "./Brand";
import { SheetStack } from "./SheetStack";
import { Stamp, stampFromSettings } from "./Stamp";
import { clientRecipientName } from "../lib/client";

export interface ReceiptViewData {
  no: number;
  itemName: string;
  accessories: string | null;
  condition: string | null;
  complaint: string | null;
  purpose: string | null;
  receivedDate: string;
  estimatedDone: string | null;
  photoData?: string | null;
  status: ReceiptStatus;
  statusLabel?: string;
  notes: string | null;
  clientName: string; clientSalutation?: string | null;
  clientCompanyName?: string | null;
  clientAddress?: string | null;
  clientWhatsapp?: string | null;
  signature?: DocumentSignature | null;
  /** Riwayat waktu perjalanan barang (Diterima -> ... -> Sudah Diambil). */
  statusHistory?: ReceiptStatusEvent[];
  /** Riwayat Update Estimasi & Berita (lama -> baru + alasan + waktu). */
  estimateHistory?: ReceiptEstimateEvent[];
}

const STATUS_DOC_LABEL: Record<ReceiptStatus, string> = {
  diterima: "Diterima",
  proses: "Dalam Proses",
  siap_diambil: "Siap Diambil/Diantar",
  sudah_diambil: "Sudah Diambil",
};

/**
 * Dokumen Tanda Terima Barang A4, kop dan blok tanda tangan sama
 * seperti invoice/RAB: penyerah di kiri, penerima + cap di kanan.
 */
export function ReceiptPreview({ data, settings }: { data: ReceiptViewData; settings: Settings }) {
  const stamp = stampFromSettings(settings);
  const rows: Array<[string, string | null]> = [
    ["Barang", data.itemName],
    ["Kelengkapan", data.accessories],
    ["Kondisi saat diterima", data.condition],
    ["Keluhan", data.complaint],
    ["Keperluan", data.purpose],
  ];
  const terms = [
    "Barang diambil kembali dengan menunjukkan tanda terima ini (atau tautan resminya). Pengambilan oleh orang lain wajib membawa persetujuan pemilik barang.",
    "Kondisi dan kelengkapan barang yang tercatat di atas adalah keadaan saat barang diterima. Kerusakan/kehilangan di luar catatan ini dikonfirmasi bersama sebelum pengerjaan.",
    "Data di dalam perangkat menjadi tanggung jawab pemilik. Backup data disarankan sebelum perbaikan; GTG Computer tidak bertanggung jawab atas kehilangan data akibat kerusakan perangkat atau proses perbaikan yang telah disetujui.",
    data.estimatedDone
      ? `Estimasi selesai ${formatDateId(data.estimatedDone)}. Bila ada perubahan jadwal atau biaya, pelanggan dikonfirmasi terlebih dahulu melalui WhatsApp.`
      : "Estimasi selesai dan biaya dikonfirmasi melalui WhatsApp setelah pemeriksaan.",
  ];

  return (
    <div className="print-area">
      <style>{`@page { size: A4; margin: 0; }`}</style>
      <SheetStack targetWidth={794}>
        <div className="doc-sheet relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card print:shadow-none">
          <div className="relative z-10">
            <DocumentHeader settings={settings} title="TANDA TERIMA" number={receiptNoLabel(data.no)}
              lines={[`Tanggal: ${formatDateId(data.receivedDate)}`, data.estimatedDone ? `Estimasi Selesai: ${formatDateId(data.estimatedDone)}` : null]} />

            <div className="mt-5 grid grid-cols-[1fr_auto] gap-6 text-sm">
              <div className="space-y-1">
                <p><span className="inline-block w-32 font-semibold text-slate-500">Status</span>: <span className="font-semibold">{data.statusLabel || STATUS_DOC_LABEL[data.status]}</span></p>
              </div>
              <div className="min-w-[200px] text-sm">
                <p className="text-slate-500">Diterima dari:</p>
                <p className="break-words font-bold text-navy-700">{clientRecipientName(data.clientName, data.clientSalutation)}</p>
                          {data.clientCompanyName && <p className="break-words text-sm font-semibold text-slate-600">{data.clientCompanyName}</p>}
                <ClientWhatsapp number={data.clientWhatsapp} />
                <p className="text-slate-500">{data.clientAddress || "di tempat"}</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Dengan ini kami menerima barang berikut dari pelanggan untuk
              keperluan pemeriksaan/perbaikan, dengan kondisi dan kelengkapan
              sebagaimana tercatat:
            </p>

            <div className={data.photoData ? "mt-4 grid grid-cols-[minmax(0,1fr)_220px] items-start gap-5" : "mt-4"}>
              <table className="receipt-items w-full text-sm">
                <tbody>
                  {rows.map(([label, value]) => (
                    <tr key={label} className="border-b border-slate-100 align-top">
                      <td className="w-44 px-3 py-2.5 font-semibold text-slate-500">{label}</td>
                      <td className="whitespace-pre-line px-3 py-2.5 font-medium">{value?.trim() ? value : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.photoData && (
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={data.photoData} alt={`Foto barang ${data.itemName}`}
                    className="max-h-[220px] w-full rounded-xl border border-slate-200 object-cover"
                    style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} />
                  <figcaption className="mt-1 text-center text-[11px] text-slate-400">Foto barang saat diterima</figcaption>
                </figure>
              )}
            </div>

            {data.notes && (
              <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-500">{data.notes}</p>
            )}

            {data.statusHistory && data.statusHistory.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Riwayat Perjalanan Barang</p>
                <ol className="mt-2 space-y-0">
                  {data.statusHistory.map((e, i) => (
                    <li key={`${e.status}-${e.at}-${i}`} className="relative flex gap-3 pb-3 last:pb-0">
                      {i < (data.statusHistory?.length || 0) - 1 && (
                        <span aria-hidden="true" className="absolute left-[5px] top-4 h-full w-px bg-slate-200" />
                      )}
                      <span aria-hidden="true" className={`relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2 ${i === (data.statusHistory?.length || 0) - 1 ? "border-teal-600 bg-teal-500" : "border-slate-300 bg-white"}`}
                        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} />
                      <span className="text-sm">
                        <span className="font-semibold">{STATUS_DOC_LABEL[e.status]}</span>
                        <span className="text-slate-500"> · {formatDateTimeId(e.at)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {data.estimateHistory && data.estimateHistory.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Riwayat Estimasi & Berita</p>
                <ol className="mt-2 space-y-0">
                  {data.estimateHistory.map((e, i) => (
                    <li key={`${e.at}-${i}`} className="relative flex gap-3 pb-3 last:pb-0">
                      {i < (data.estimateHistory?.length || 0) - 1 && (
                        <span aria-hidden="true" className="absolute left-[5px] top-4 h-full w-px bg-slate-200" />
                      )}
                      <span aria-hidden="true" className={`relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2 ${i === (data.estimateHistory?.length || 0) - 1 ? "border-amber-600 bg-amber-500" : "border-slate-300 bg-white"}`}
                        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} />
                      <span className="text-sm">
                        <span className="font-semibold">
                          {e.from !== e.to
                            ? `Estimasi ${e.from ? formatDateId(e.from) : "belum ditentukan"} → ${e.to ? formatDateId(e.to) : "belum ditentukan"}`
                            : "Berita (estimasi tetap)"}
                        </span>
                        <span className="text-slate-500"> · {formatDateTimeId(e.at)}</span>
                        <span className="block text-slate-600">Alasan: {e.reason}</span>
                        {e.note && <span className="block whitespace-pre-line text-slate-600">{e.note}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="doc-keep-closing">
            <div className="doc-terms mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
              <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Ketentuan</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
                {terms.map((t, i) => <li key={i}>{t}</li>)}
              </ol>
            </div>

            <div className="doc-signature mt-[11px] mb-[10px] flex justify-between gap-5 px-16 text-[12.5px]"
              style={{ breakInside: "avoid" }}>
              <div className="relative w-[230px] text-center">
                <p className="mb-1 leading-5 text-slate-500"><span aria-hidden="true">&nbsp;</span><br />Penyerah,</p>
                <div className="doc-signature-space flex h-[76px] items-center justify-center">
                  {data.signature && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.signature.data} alt={`Tanda tangan ${data.signature.name}`}
                      className="max-h-[76px] max-w-[210px] object-contain" />
                  )}
                </div>
                <p className="break-words font-extrabold underline underline-offset-[3px] text-navy-700">{data.signature?.name || data.clientName}</p>
                          {(data.signature ? data.signature.companyName : data.clientCompanyName) && <p className="mt-0.5 break-words text-xs font-semibold text-slate-600">{data.signature ? data.signature.companyName : data.clientCompanyName}</p>}
                <p className="mt-0.5 text-xs text-slate-500">
                  {data.signature
                    ? `Ditandatangani elektronik ${formatDateTimeId(data.signature.at)}`
                    : "Tanda tangan & nama terang"}
                </p>
              </div>
              <div className="relative flex w-[230px] flex-col items-center text-center">
                <p className="mb-1 leading-5 text-slate-500">
                  Canggu, {formatDateId(data.receivedDate)}<br />Penerima,
                </p>
                <div className="doc-signature-space relative flex h-[76px] items-center justify-center self-center">
                  {stamp.enabled && (
                    <div className="pointer-events-none" aria-hidden="true">
                      <Stamp config={{ ...stamp, top: "GTG COMPUTER", bottom: "Canggu, Bali", center: "G" }} size={84} />
                    </div>
                  )}
                </div>
                <p className="self-center font-extrabold underline underline-offset-[3px] text-navy-700">Diyan Santoso</p>
                <p className="mt-0.5 self-center text-xs text-slate-500">GTG COMPUTER</p>
              </div>
            </div>
            </div>
          </div>
        </div>
      </SheetStack>
    </div>
  );
}
