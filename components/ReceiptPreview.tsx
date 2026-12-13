"use client";

import type { DocumentSignature, ReceiptStatus, Settings } from "../lib/types";
import { formatDateId, formatDateTimeId, receiptNoLabel } from "../lib/utils";
import { DocumentKop } from "./Brand";
import { SheetStack } from "./SheetStack";
import { Stamp, stampFromSettings } from "./Stamp";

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
  notes: string | null;
  clientName: string;
  clientAddress?: string | null;
  clientWhatsapp?: string | null;
  signature?: DocumentSignature | null;
}

const STATUS_DOC_LABEL: Record<ReceiptStatus, string> = {
  diterima: "Diterima",
  proses: "Dalam Proses",
  siap_diambil: "Siap Diambil",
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
      <style>{`@media print { @page { size: A4; margin: 0; } }`}</style>
      <SheetStack targetWidth={794}>
        <div className="doc-sheet relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card print:shadow-none">
          <div className="relative z-10">
            <div className="border-b-4 border-navy-700 pb-4">
              <DocumentKop whatsapp={settings.whatsapp} />
            </div>
            <h1 className="mt-5 text-center text-xl font-extrabold tracking-wide text-navy-700">
              <span className="border-b-2 border-navy-700 pb-0.5">TANDA TERIMA BARANG</span>
            </h1>
            <p className="mt-1.5 text-center text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
              Bukti Penyerahan Perangkat untuk Pemeriksaan / Perbaikan
            </p>

            <div className="mt-5 grid grid-cols-[1fr_auto] gap-6 text-sm">
              <div className="space-y-1">
                <p><span className="inline-block w-32 font-semibold text-slate-500">Nomor</span>: <span className="font-mono font-bold text-navy-700">{receiptNoLabel(data.no)}</span></p>
                <p><span className="inline-block w-32 font-semibold text-slate-500">Tanggal Terima</span>: {formatDateId(data.receivedDate)}</p>
                <p><span className="inline-block w-32 font-semibold text-slate-500">Estimasi Selesai</span>: {data.estimatedDone ? formatDateId(data.estimatedDone) : "-"}</p>
                <p><span className="inline-block w-32 font-semibold text-slate-500">Status</span>: <span className="font-semibold">{STATUS_DOC_LABEL[data.status]}</span></p>
              </div>
              <div className="min-w-[200px] text-sm">
                <p className="text-slate-500">Diterima dari:</p>
                <p className="font-bold text-navy-700">{data.clientName}</p>
                {data.clientWhatsapp && <p className="text-slate-500">WhatsApp {data.clientWhatsapp}</p>}
                <p className="text-slate-500">{data.clientAddress || "di tempat"}</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Dengan ini kami menerima barang berikut dari pelanggan untuk
              keperluan pemeriksaan/perbaikan, dengan kondisi dan kelengkapan
              sebagaimana tercatat:
            </p>

            <div className={data.photoData ? "mt-4 grid grid-cols-[minmax(0,1fr)_220px] items-start gap-5" : "mt-4"}>
              <table className="w-full text-sm">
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

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
              <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Ketentuan</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
                {terms.map((t, i) => <li key={i}>{t}</li>)}
              </ol>
            </div>

            <div className="mt-[11px] mb-[10px] flex justify-between gap-5 px-16 text-[12.5px]"
              style={{ breakInside: "avoid" }}>
              <div className="relative w-[230px] text-center">
                <p className="mb-1 leading-5 text-slate-500"><span aria-hidden="true">&nbsp;</span><br />Penyerah,</p>
                <div className="flex h-[76px] items-center justify-center">
                  {data.signature && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.signature.data} alt={`Tanda tangan ${data.signature.name}`}
                      className="max-h-[76px] max-w-[210px] object-contain" />
                  )}
                </div>
                <p className="font-extrabold underline underline-offset-[3px] text-navy-700">( {data.signature?.name || data.clientName} )</p>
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
                <div className="relative flex h-[76px] items-center justify-center self-center">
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
      </SheetStack>
    </div>
  );
}
