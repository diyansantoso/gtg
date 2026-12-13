"use client";

import {
  DOCUMENT_TITLE_DEFAULT,
  type Invoice, type InvoiceItem, type Paper, type Settings,
} from "../lib/types";
import { formatDateId, formatRp, invoiceNoLabel, STATUS_LABEL, terbilang } from "../lib/utils";
import { Stamp, StampWatermark, stampFromSettings } from "./Stamp";
import { DocumentKop } from "./Brand";
import { SheetStack, paginateItems } from "./SheetStack";

export interface InvoiceViewData {
  no: number; issueDate: string; dueDate: string | null; discount: number; status: string;
  notes: string | null; clientName: string; clientAddress?: string | null; clientWhatsapp?: string | null;
  items: Array<Pick<InvoiceItem, "description" | "detail" | "qty" | "unit_price" | "subtotal">>;
  total: number; paid: number; remaining: number;
}

export function toViewData(inv: Invoice, items: InvoiceItem[], total: number, paid: number, remaining: number, status: string,
  client?: { name: string; address: string | null; whatsapp: string | null } | null): InvoiceViewData {
  return {
    no: inv.no, issueDate: inv.issue_date, dueDate: inv.due_date, discount: inv.discount, status,
    notes: inv.notes, clientName: client?.name || "-", clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
    items, total, paid, remaining,
  };
}

function statusBadgeClass(status: string): string {
  return status === "lunas" ? "border-emerald-600 text-emerald-600" :
    status === "dp" ? "border-amber-600 text-amber-600" :
    status === "batal" ? "border-slate-500 text-slate-500" : "border-red-600 text-red-600";
}

/**
 * Dokumen invoice disamakan dengan dokumen RAB yang sudah rapi:
 * kop kiri, judul bergaris bawah + subjudul, info Nomor/Tanggal/
 * Jatuh Tempo di kiri dan Ditagihkan Kepada di kanan, tabel
 * Uraian Pekerjaan/Barang, terbilang + total/dibayar/sisa,
 * ketentuan pembayaran simpel, tanda tangan dua kolom inset.
 * Tanpa footer bawah. A4 210x297mm dan A5 148x210mm (layout sama
 * diskalakan proporsional 0,704); kop hanya halaman 1, item banyak
 * lanjut lembar berikutnya langsung kepala tabel berulang, dan
 * blok penutup selalu utuh di lembar terakhir. Satu desain seragam
 * untuk semua invoice, tidak lagi per template.
 */
export function InvoicePreview({ data, settings, paper }: { data: InvoiceViewData; settings: Settings; paper: Paper }) {
  const stamp = stampFromSettings(settings);
  const docTitle = (settings.document_title || DOCUMENT_TITLE_DEFAULT).trim().toUpperCase().slice(0, 20) || DOCUMENT_TITLE_DEFAULT;
  const itemsTotal = data.items.reduce((s, i) => s + i.subtotal, 0);
  // Cadangan penutup 11: terbilang/total + ketentuan + tanda tangan.
  const pages = paginateItems(data.items, (i) => 1 + (i.detail ? 0.45 : 0), 20, 28, 11);

  const terms: string[] = [
    data.dueDate
      ? `Pembayaran dilakukan paling lambat ${formatDateId(data.dueDate)}.`
      : "Pembayaran dilakukan setelah pekerjaan selesai dan diuji bersama, kecuali disepakati lain secara tertulis.",
    settings.bank_info
      ? `Pembayaran transfer ke: ${settings.bank_info.replace(/\s*\n\s*/g, " · ")}. Konfirmasi bukti transfer melalui WhatsApp.`
      : "Konfirmasi pembayaran melalui WhatsApp setelah transfer dilakukan.",
    "Garansi hasil pengerjaan 30 hari sejak pekerjaan selesai. Perangkat mengikuti garansi distributor/resmi masing-masing.",
    "Pekerjaan atau perangkat di luar rincian invoice ini dihitung terpisah dan dikonfirmasi terlebih dahulu sebelum dikerjakan.",
  ];

  return (
    <div className="print-area">
      <style>{`@media print { @page { size: ${paper}; margin: 0; } }`}</style>
      <SheetStack targetWidth={paper === "A4" ? 794 : 559}>
        <div className="space-y-6 print:space-y-0">
          {pages.map((items, pageIdx) => {
            const first = pageIdx === 0;
            const last = pageIdx === pages.length - 1;
            const startNo = pages.slice(0, pageIdx).reduce((s, p) => s + p.length, 0);
            return (
              <div key={pageIdx}
                className={`doc-sheet invoice-sheet invoice-${paper.toLowerCase()} relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card print:shadow-none`}>
                {stamp.layer === "belakang" && <StampWatermark config={stamp} paper={paper} />}
                <div className="invoice-body relative z-10">
                  {first && (
                    <>
                      <div className="border-b-4 border-navy-700 pb-4">
                        <DocumentKop whatsapp={settings.whatsapp} />
                      </div>
                      <h1 className="mt-5 text-center text-xl font-extrabold tracking-wide text-navy-700">
                        <span className="border-b-2 border-navy-700 pb-0.5">{docTitle}</span>
                      </h1>
                      <p className="mt-1.5 text-center text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                        Tagihan Jasa &amp; Perangkat
                      </p>
                      <div className="mt-5 grid grid-cols-[1fr_auto] gap-6 text-sm">
                        <div className="space-y-1">
                          <p>
                            <span className="inline-block w-28 font-semibold text-slate-500">Nomor Invoice</span>:{" "}
                            <span className="font-mono font-bold text-navy-700">{invoiceNoLabel(data.no)}</span>{" "}
                            <span className={`ml-1 inline-block rotate-[-3deg] rounded border px-1.5 py-px align-middle text-[10px] font-extrabold uppercase ${statusBadgeClass(data.status)}`}>
                              {STATUS_LABEL[data.status] || data.status}
                            </span>
                          </p>
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Tanggal</span>: {formatDateId(data.issueDate)}</p>
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Jatuh Tempo</span>: {data.dueDate ? formatDateId(data.dueDate) : "-"}</p>
                        </div>
                        <div className="min-w-[200px] text-sm">
                          <p className="text-slate-500">Ditagihkan Kepada</p>
                          <p className="font-bold text-navy-700">{data.clientName}</p>
                          {data.clientWhatsapp && <p className="text-slate-500">WhatsApp {data.clientWhatsapp}</p>}
                          <p className="text-slate-500">{data.clientAddress || "di tempat"}</p>
                        </div>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Dengan hormat, berikut kami sampaikan tagihan atas perangkat dan jasa
                        yang telah dikerjakan, dengan rincian sebagai berikut:
                      </p>
                    </>
                  )}

                  <table className="invoice-items mt-4 w-full text-sm">
                    <thead>
                      <tr className="bg-navy-700 text-left text-white">
                        <th className="rounded-l-lg px-3 py-2 font-bold">No</th>
                        <th className="px-3 py-2 font-bold">Uraian Pekerjaan / Barang</th>
                        <th className="px-3 py-2 text-center font-bold">Volume</th>
                        <th className="px-3 py-2 text-center font-bold">Satuan</th>
                        <th className="px-3 py-2 text-right font-bold">Harga Satuan</th>
                        <th className="rounded-r-lg px-3 py-2 text-right font-bold">Jumlah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((i, idx) => (
                        <tr key={idx} className="border-b border-slate-100 align-top" style={{ breakInside: "avoid" }}>
                          <td className="px-3 py-2.5 text-center">{startNo + idx + 1}</td>
                          <td className="px-3 py-2.5">
                            <span className="font-semibold">{i.description}</span>
                            {i.detail && <span className="block text-xs text-slate-500">{i.detail}</span>}
                          </td>
                          <td className="px-3 py-2.5 text-center">{i.qty}</td>
                          <td className="px-3 py-2.5 text-center">unit</td>
                          <td className="px-3 py-2.5 text-right">{formatRp(i.unit_price)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold">{formatRp(i.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {!last && (
                    <p className="mt-3 text-right text-xs font-semibold italic text-slate-400">
                      Bersambung ke lembar berikutnya…
                    </p>
                  )}

                  {last && (
                    <div style={{ breakInside: "avoid" }}>
                      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_288px] items-start gap-8">
                        <div className="min-w-0 flex-1 text-sm">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Terbilang</p>
                          <p className="mt-1 max-w-md break-words font-semibold italic leading-relaxed text-navy-700">“{terbilang(data.total)}”</p>
                          {data.notes && <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-500">{data.notes}</p>}
                          {settings.invoice_footer && (
                            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-500">{settings.invoice_footer}</p>
                          )}
                        </div>
                        <table className="w-full table-fixed text-sm">
                          <tbody>
                            <tr><td className="py-1 text-slate-500">Subtotal</td><td className="whitespace-nowrap py-1 text-right">{formatRp(itemsTotal)}</td></tr>
                            {data.discount > 0 && <tr><td className="py-1 text-slate-500">Diskon</td><td className="whitespace-nowrap py-1 text-right">-{formatRp(data.discount)}</td></tr>}
                            <tr className="border-t border-slate-200 font-extrabold text-navy-700">
                              <td className="py-1.5">Total</td>
                              <td className="whitespace-nowrap py-1.5 text-right text-base">{formatRp(data.total)}</td>
                            </tr>
                            <tr><td className="py-1 text-slate-500">Dibayar</td><td className="whitespace-nowrap py-1 text-right">{formatRp(data.paid)}</td></tr>
                            <tr className="font-bold"><td className="py-1">Sisa pembayaran</td><td className="whitespace-nowrap py-1 text-right">{formatRp(data.remaining)}</td></tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
                        <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Ketentuan Pembayaran</p>
                        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
                          {terms.map((t, i) => <li key={i}>{t}</li>)}
                        </ol>
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Demikian invoice ini kami sampaikan. Terima kasih atas kepercayaan Anda.
                      </p>

                      <div className="mb-[10px] mt-[11px] flex justify-between gap-5 px-16 text-[12.5px]"
                        style={{ breakInside: "avoid" }}>
                        <div className="relative w-[230px] text-center">
                          <p className="mb-1 leading-5 text-slate-500"><span aria-hidden="true">&nbsp;</span><br />Diterima oleh pelanggan,</p>
                          <div className="h-[76px]" aria-hidden="true" />
                          <p className="font-extrabold text-navy-700 underline underline-offset-[3px]">( {data.clientName} )</p>
                          <p className="mt-0.5 text-xs text-slate-500">Tanda tangan &amp; nama terang</p>
                        </div>
                        <div className="relative flex w-[230px] flex-col items-center text-center">
                          <p className="mb-1 leading-5 text-slate-500">
                            Canggu, {formatDateId(data.issueDate)}<br />Hormat kami.
                          </p>
                          <div className="relative flex h-[76px] items-center justify-center self-center">
                            {stamp.enabled && stamp.layer === "depan" && (
                              <div className="pointer-events-none" aria-hidden="true"
                                style={{ transform: `translate(${stamp.offsetX}px, ${stamp.offsetY}px)` }}>
                                <Stamp config={{ ...stamp, top: "GTG COMPUTER", bottom: "Canggu, Bali", center: "G" }} size={84} />
                              </div>
                            )}
                          </div>
                          <p className="self-center font-extrabold text-navy-700 underline underline-offset-[3px]">Diyan Santoso</p>
                          <p className="mt-0.5 self-center text-xs text-slate-500">GTG COMPUTER</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SheetStack>
    </div>
  );
}

export function PaperToggle({ paper, setPaper }: { paper: Paper; setPaper: (p: Paper) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 print:hidden" role="group" aria-label="Ukuran kertas">
      {(["A5", "A4"] as Paper[]).map((p) => (
        <button key={p} type="button" onClick={() => setPaper(p)}
          className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${paper === p ? "bg-navy-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          {p}
        </button>
      ))}
    </div>
  );
}
