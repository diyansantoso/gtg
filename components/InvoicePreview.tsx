"use client";

import { useEffect, useState } from "react";

import {
  DOCUMENT_TITLE_DEFAULT,
  type DocumentSignature, type Invoice, type InvoiceItem, type Paper, type Settings,
} from "../lib/types";
import { formatDateId, formatDateTimeId, formatRp, invoiceNoLabel, parseLegacyBankInfo, STATUS_LABEL, terbilang, WARRANTY_TERMS } from "../lib/utils";
import { Stamp, stampFromSettings } from "./Stamp";
import { ClientWhatsapp, DocumentHeader } from "./Brand";
import { SheetStack, paginateItems } from "./SheetStack";
import { clientRecipientName, documentClientCompanyName } from "../lib/client";

export interface InvoiceViewData {
  no: number; issueDate: string; dueDate: string | null; discount: number; status: string;
  notes: string | null; clientName: string; clientSalutation?: string | null;
  clientCompanyName?: string | null; clientAddress?: string | null; clientWhatsapp?: string | null;
  items: Array<Pick<InvoiceItem, "description" | "detail" | "warranty" | "qty" | "unit" | "unit_price" | "subtotal">>;
  total: number; paid: number; remaining: number;
  /** Tanda tangan elektronik pelanggan (terkunci setelah ditandatangani). */
  signature?: DocumentSignature | null;
}

export function toViewData(inv: Invoice, items: InvoiceItem[], total: number, paid: number, remaining: number, status: string,
  client?: { name: string; salutation?: string | null; company_name?: string | null; address: string | null; whatsapp: string | null } | null): InvoiceViewData {
  return {
    no: inv.no, issueDate: inv.issue_date, dueDate: inv.due_date, discount: inv.discount, status,
    notes: inv.notes, clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: documentClientCompanyName(inv, client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
    items, total, paid, remaining,
    signature: inv.signed_at && inv.signature_data
      ? { name: inv.signed_name || client?.name || "-", companyName: inv.signed_company_name ?? null, at: inv.signed_at, data: inv.signature_data }
      : null,
  };
}

function statusBadgeClass(status: string): string {
  return status === "lunas" ? "border-emerald-600 text-emerald-600" :
    status === "dp" ? "border-amber-600 text-amber-600" :
    status === "batal" ? "border-slate-500 text-slate-500" : "border-red-600 text-red-600";
}

/**
 * Kepala invoice seperti desain semula yang disukai Diyan: kop
 * GTG COMPUTER di kiri, judul INVOICE + nomor + tanggal + badge
 * status di kanan atas, lalu Ditagihkan Kepada. Bagian bawah
 * rapi seperti RAB: tabel Uraian Pekerjaan/Barang, terbilang +
 * total/dibayar/sisa, ketentuan pembayaran simpel, tanda tangan
 * dua kolom inset. Tanpa footer bawah. A4 210x297mm dan A5
 * 148x210mm (layout sama diskalakan proporsional 0,704); kop
 * hanya halaman 1, item banyak lanjut lembar berikutnya langsung
 * kepala tabel berulang, dan blok penutup selalu utuh di lembar
 * terakhir. Satu desain seragam untuk semua invoice.
 */
export function InvoicePreview({ data, settings, paper }: { data: InvoiceViewData; settings: Settings; paper: Paper }) {
  const stamp = stampFromSettings(settings);
  const docTitle = (settings.document_title || DOCUMENT_TITLE_DEFAULT).trim().toUpperCase().slice(0, 20) || DOCUMENT_TITLE_DEFAULT;
  const itemsTotal = data.items.reduce((s, i) => s + i.subtotal, 0);
  // Cadangan penutup: terbilang/total + ketentuan + tanda tangan.
  // Kapasitas dikalibrasi dari tinggi cetak nyata agar penutup tidak
  // terpotong; item banyak lanjut halaman berikut dengan kepala tabel.
  // Auto-fit sama seperti RAB: total item sampai 18 dibiarkan satu
  // lembar dulu untuk dirapatkan pas 1 halaman; gagal = paginasi
  // normal banyak lembar ukuran normal.
  const [fitFailed, setFitFailed] = useState(false);
  const dataSignature = JSON.stringify(data);
  useEffect(() => { setFitFailed(false); }, [dataSignature]);
  // Tinggi item dihitung per baris teks (detail multi-baris dari katalog,
  // mis. ruang lingkup Instal Ulang) supaya paginasi A4 tidak memotong.
  const textLines = (t?: string | null) => t ? t.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 58)), 0) : 0;
  const pages = paginateItems(data.items, (i) => 1 + textLines(i.detail) * 0.38 + textLines(i.warranty) * 0.38, 14, 18, 10, fitFailed ? undefined : 18);

  // Kotak Info Pembayaran kecil di bawah terbilang (mockup disetujui
  // Diyan 29 Des 2026): rekening dari Pengaturan, cadangan bank_info lama.
  const legacyBank = parseLegacyBankInfo(settings.bank_info);
  const bankNameRaw = (settings.bank_name || legacyBank.bankName || "").trim();
  const bankName = /^cimb$/i.test(bankNameRaw) ? "CIMB Niaga" : bankNameRaw;
  const bankAccount = (settings.bank_account || legacyBank.bankAccount || "").trim();
  const bankHolder = (settings.bank_holder || legacyBank.bankHolder || "").trim().replace(/^a\.?\s?n\.?\s*/i, "");
  const hasBankBox = Boolean(bankAccount);
  const [copyState, setCopyState] = useState<"idle" | "ok" | "fail">("idle");
  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(bankAccount.replace(/[\s-]/g, ""));
      setCopyState("ok");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = bankAccount.replace(/[\s-]/g, "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        document.execCommand("copy"); ta.remove();
        setCopyState("ok");
      } catch { setCopyState("fail"); }
    }
  }

  // Ketentuan transfer/konfirmasi (dulu no.2) dihapus atas pilihan
  // Diyan 29 Des 2026; info rekening cukup di kotak Info Pembayaran.
  const terms: string[] = [
    "Pembayaran dilakukan setelah pekerjaan selesai dan diuji bersama, kecuali disepakati lain secara tertulis.",
    WARRANTY_TERMS,
  ];
  // Footer pengaturan bawaan berisi kalimat terima kasih yang sama
  // dengan kalimat penutup di bawah ketentuan; tampilkan sekali saja
  // di penutup. Footer khusus yang berbeda tetap ditampilkan.
  const invoiceFooter = (settings.invoice_footer || "").trim();
  const showInvoiceFooter = Boolean(invoiceFooter) &&
    !/^terima kasih atas kepercayaan anda\.?$/i.test(invoiceFooter);

  return (
    <div className="print-area">
      <style>{`@page { size: ${paper}; margin: 0; }`}</style>
      <SheetStack targetWidth={paper === "A4" ? 794 : 559} onAutoFitFailed={() => setFitFailed(true)}>
        <div className="space-y-6 print:space-y-0">
          {pages.map((items, pageIdx) => {
            const first = pageIdx === 0;
            const last = pageIdx === pages.length - 1;
            const startNo = pages.slice(0, pageIdx).reduce((s, p) => s + p.length, 0);
            return (
              <div key={pageIdx}
                className={`doc-sheet invoice-sheet invoice-${paper.toLowerCase()} relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card print:shadow-none`}>
                <div className="invoice-body relative z-10">
                  {first && (
                    <>
                      <DocumentHeader settings={settings} title={docTitle} number={invoiceNoLabel(data.no)}
                        lines={[`Tanggal: ${formatDateId(data.issueDate)}`, data.dueDate ? `Jatuh Tempo: ${formatDateId(data.dueDate)}` : null]}>
                          {/* Belum lunas tidak dilabeli; lunas ditandai stempel
                              LUNAS di area total. Badge kecil hanya untuk DP/Batal. */}
                          {data.status !== "lunas" && data.status !== "belum_lunas" && (
                            <p className="mt-1.5">
                              <span className={`inline-block rotate-[-3deg] rounded border px-1.5 py-px text-[10px] font-extrabold uppercase ${statusBadgeClass(data.status)}`}>
                                {STATUS_LABEL[data.status] || data.status}
                              </span>
                            </p>
                          )}
                      </DocumentHeader>
                      <div className="mt-4 text-sm">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Ditagihkan Kepada</p>
                        <p className="mt-0.5 break-words font-bold text-navy-700">{clientRecipientName(data.clientName, data.clientSalutation)}</p>
                        {data.clientCompanyName && <p className="break-words text-sm font-semibold text-slate-600">{data.clientCompanyName}</p>}
                        <ClientWhatsapp number={data.clientWhatsapp} />
                        <p className="text-slate-500">{data.clientAddress || "di tempat"}</p>
                      </div>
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
                            {i.detail && <span className="block whitespace-pre-line text-xs leading-relaxed text-slate-500">{i.detail}</span>}
                            {i.warranty && <span className="block whitespace-pre-line text-[11px] italic leading-snug text-slate-600">Garansi: {i.warranty.replace(/^garansi\s*:?\s*/i, "")}</span>}
                          </td>
                          <td className="px-3 py-2.5 text-center">{i.qty}</td>
                          <td className="px-3 py-2.5 text-center">{(i.unit || "").trim() || "unit"}</td>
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
                    <div className="doc-closing">
                      <div className="doc-totals mt-4 grid grid-cols-[minmax(0,1fr)_288px] items-start gap-8">
                        <div className="min-w-0 flex-1 text-sm">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Terbilang</p>
                          <p className="mt-1 max-w-md break-words font-semibold italic leading-relaxed text-navy-700">“{terbilang(data.total)}”</p>
                          {hasBankBox && (
                            <section aria-label="Info Pembayaran"
                              className="mt-3 max-w-[340px] rounded-[10px] border-[1.5px] border-[#0e7c86] bg-[#effafb] px-3 py-2.5"
                              style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
                              <h3 className="text-[13px] font-bold text-navy-700">Info Pembayaran</h3>
                              {bankName && <p className="mt-0.5 text-xs text-slate-600">Transfer ke <span className="font-extrabold text-[#0e7c86]">{/^bank\b/i.test(bankName) ? bankName : `Bank ${bankName}`}</span></p>}
                              {/* Tanpa tombol terlihat (maunya Diyan, bersih
                                  untuk print): nomor diketuk untuk menyalin
                                  di layar, notice kecil tidak ikut tercetak. */}
                              <button type="button" onClick={copyAccount} title="Ketuk untuk menyalin nomor rekening"
                                aria-label="Nomor rekening, ketuk untuk menyalin"
                                className="mt-0.5 block max-w-full break-all text-left text-[17px] font-black leading-snug tracking-wide text-navy-700">
                                {bankAccount}
                              </button>
                              {bankHolder && <p className="text-[12.5px] font-bold text-navy-700">a.n. {bankHolder}</p>}
                              {copyState === "ok" && <p role="status" className="mt-1 text-[12px] font-bold text-emerald-700 print:hidden">Nomor rekening tersalin</p>}
                              {copyState === "fail" && <p role="status" className="mt-1 text-[12px] font-bold text-red-600 print:hidden">Gagal menyalin, salin manual nomor di atas</p>}
                            </section>
                          )}
                          {data.notes && <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-500">{data.notes}</p>}
                          {showInvoiceFooter && (
                            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-500">{invoiceFooter}</p>
                          )}
                        </div>
                        <div className="relative">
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
                          {(data.status === "lunas" || (data.total > 0 && data.remaining <= 0)) && (
                            <div aria-hidden="true"
                              className="pointer-events-none absolute left-1/2 top-[48%] z-10 -translate-x-1/2 -translate-y-1/2 -rotate-12 select-none rounded-lg border-4 border-double border-[#16a34a] px-4 py-1 text-2xl font-black uppercase tracking-[3px] text-[#16a34a] opacity-85"
                              style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
                              Lunas
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="doc-keep-closing">
                      <div className="doc-terms mt-5 border-t border-slate-100 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Ketentuan Pembayaran</p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] leading-relaxed text-slate-500">
                          {terms.map((t, i) => <li key={i}>{t}</li>)}
                        </ol>
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Demikian invoice ini kami sampaikan. Terima kasih atas kepercayaan Anda.
                      </p>

                      <div className="doc-signature mb-[10px] mt-[11px] flex justify-between gap-5 px-16 text-[12.5px]"
                        style={{ breakInside: "avoid" }}>
                        <div className="relative w-[230px] text-center">
                          <p className="mb-1 leading-5 text-slate-500"><span aria-hidden="true">&nbsp;</span><br />Diterima oleh pelanggan,</p>
                          <div className="doc-signature-space flex h-[76px] items-center justify-center">
                            {data.signature && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={data.signature.data} alt={`Tanda tangan ${data.signature.name}`}
                                className="max-h-[76px] max-w-[210px] object-contain" />
                            )}
                          </div>
                          <p className="break-words font-extrabold text-navy-700 underline underline-offset-[3px]">{data.signature?.name || data.clientName}</p>
                          {(data.signature ? data.signature.companyName : data.clientCompanyName) && <p className="mt-0.5 break-words text-xs font-semibold text-slate-600">{data.signature ? data.signature.companyName : data.clientCompanyName}</p>}
                          <p className="mt-0.5 text-xs text-slate-500">
                            {data.signature
                              ? `Ditandatangani elektronik ${formatDateTimeId(data.signature.at)}`
                              : "Tanda tangan & nama terang"}
                          </p>
                        </div>
                        <div className="relative flex w-[230px] flex-col items-center text-center">
                          <p className="mb-1 leading-5 text-slate-500">
                            Canggu, {formatDateId(data.issueDate)}<br />Hormat kami.
                          </p>
                          <div className="doc-signature-space relative flex h-[76px] items-center justify-center self-center">
                            {stamp.enabled && (
                              <div className="pointer-events-none" aria-hidden="true">
                                <Stamp config={{ ...stamp, top: "GTG COMPUTER", bottom: "Canggu, Bali", center: "G" }} size={84} />
                              </div>
                            )}
                          </div>
                          <p className="self-center font-extrabold text-navy-700 underline underline-offset-[3px]">Diyan Santoso</p>
                          <p className="mt-0.5 self-center text-xs text-slate-500">GTG COMPUTER</p>
                        </div>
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

