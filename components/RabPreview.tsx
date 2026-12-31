"use client";

import { useEffect, useState } from "react";

import { RAB_GROUP_LABEL, type DocumentSignature, type RabGroup, type Settings } from "../lib/types";
import { formatDateId, formatDateTimeId, formatRp, rabNoLabel, terbilang, WARRANTY_TERMS } from "../lib/utils";
import { ClientWhatsapp, DocumentHeader } from "./Brand";
import { SheetStack, paginateItems } from "./SheetStack";
import { Stamp, stampFromSettings } from "./Stamp";
import { clientRecipientName } from "../lib/client";

export interface RabViewItem {
  group_name: RabGroup;
  description: string;
  detail: string | null;
  warranty?: string | null;
  volume: number;
  unit: string;
  unit_price: number;
  subtotal: number;
}

export interface RabViewData {
  no: number;
  title: string;
  issueDate: string;
  validUntil: string | null;
  discount: number;
  taxPercent: number;
  dpAmount: number;
  notes: string | null;
  clientName: string; clientSalutation?: string | null;
  clientCompanyName?: string | null;
  clientAddress?: string | null;
  clientWhatsapp?: string | null;
  items: RabViewItem[];
  /** Tanda tangan elektronik pelanggan (terkunci setelah ditandatangani). */
  signature?: DocumentSignature | null;
}

const GROUP_ORDER: RabGroup[] = ["perangkat", "jasa", "lain"];

type Row =
  | { kind: "group"; group: RabGroup; continued: boolean; height: number }
  | { kind: "item"; item: RabViewItem; number: number; height: number }
  | { kind: "subtotal"; group: RabGroup; amount: number; height: number };

export function rabViewTotals(data: RabViewData) {
  const subtotal = data.items.reduce((s, i) => s + i.subtotal, 0);
  const afterDiscount = Math.max(subtotal - data.discount, 0);
  const tax = Math.round((afterDiscount * data.taxPercent) / 100);
  const total = afterDiscount + tax;
  const dp = Math.min(Math.max(data.dpAmount, 0), total);
  return { subtotal, tax, total, dp, remaining: total - dp };
}

/** Susun baris tabel berkelompok dengan nomor item berlanjut. */
function buildRows(items: RabViewItem[]): Row[] {
  const rows: Row[] = [];
  let number = 0;
  for (const group of GROUP_ORDER) {
    const groupItems = items.filter((i) => i.group_name === group);
    if (groupItems.length === 0) continue;
    rows.push({ kind: "group", group, continued: false, height: 0.8 });
    for (const item of groupItems) {
      number += 1;
      // Tinggi per baris teks detail multi-baris agar paginasi A4 akurat.
      const textLines = (t?: string | null) => t ? t.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 58)), 0) : 0;
      rows.push({ kind: "item", item, number, height: 1 + textLines(item.detail) * 0.38 + textLines(item.warranty) * 0.38 });
    }
    rows.push({
      kind: "subtotal", group,
      amount: groupItems.reduce((s, i) => s + i.subtotal, 0),
      height: 0.8,
    });
  }
  return rows;
}

/**
 * Dokumen RAB PDF A4 potret 210x297mm, margin 13mm kiri-kanan dan
 * 10mm atas-bawah. Kop hanya halaman 1; halaman berikutnya langsung
 * kepala tabel berulang, nomor item berlanjut, kelompok yang
 * bersambung ditandai "(lanjutan)". Total, terbilang, DP, ketentuan,
 * tanda tangan, dan cap selalu di lembar terakhir. Tanpa badge
 * status di lembar dokumen.
 */
export function RabPreview({ data, settings }: { data: RabViewData; settings: Settings }) {
  const stamp = stampFromSettings(settings);
  const totals = rabViewTotals(data);
  const rows = buildRows(data.items);
  // Kapasitas dikalibrasi dari tinggi cetak nyata: kop+intro+penutup
  // (total, ketentuan 5 poin, tanda tangan) memakan sebagian besar
  // halaman pertama. Bila tidak muat, lanjut halaman berikut utuh.
  // Auto-fit: total baris sampai 17 dibiarkan satu lembar dulu agar
  // SheetStack merapatkan sampai pas 1 halaman. Bila gagal (lewat
  // jauh), kembali ke paginasi normal banyak lembar ukuran normal.
  const [fitFailed, setFitFailed] = useState(false);
  const dataSignature = JSON.stringify(data);
  useEffect(() => { setFitFailed(false); }, [dataSignature]);
  const pages = paginateItems(rows, (r) => r.height, 13, 18, 10.8, fitFailed ? undefined : 17);
  // Judul kelompok tidak boleh tertinggal sendirian di bawah halaman:
  // pindahkan ke awal halaman berikutnya bersama itemnya.
  for (let i = 0; i < pages.length - 1; i++) {
    while (pages[i].length > 1 && pages[i][pages[i].length - 1].kind === "group") {
      pages[i + 1].unshift(pages[i].pop()!);
    }
  }
  // Kelompok yang dimulai di halaman sebelumnya ditandai (lanjutan)
  // pada baris pertama halaman berikutnya bila masih kelompok sama.
  const seenGroups = new Set<RabGroup>();

  const terms: string[] = [
    `Harga berlaku sampai ${data.validUntil ? formatDateId(data.validUntil) : "14 hari sejak tanggal penawaran"}. Lewat tanggal tersebut harga dapat berubah mengikuti harga perangkat terbaru.`,
    totals.dp > 0
      ? `Pembayaran: DP ${formatRp(totals.dp)} sebelum pengerjaan, sisa ${formatRp(totals.remaining)} setelah pekerjaan selesai dan diuji bersama.`
      : "Pembayaran dilakukan setelah pekerjaan selesai dan diuji bersama, kecuali disepakati lain secara tertulis.",
    "Pengerjaan dimulai setelah penawaran disetujui dan jadwal disepakati. Estimasi waktu disampaikan sebelum mulai.",
    WARRANTY_TERMS,
    "Pekerjaan atau perangkat di luar rincian RAB ini dihitung terpisah dan dikonfirmasi terlebih dahulu sebelum dikerjakan.",
  ];

  return (
    <div className="print-area">
      <style>{`@page { size: A4; margin: 0; }`}</style>
      <SheetStack targetWidth={794} onAutoFitFailed={() => setFitFailed(true)}>
        <div className="space-y-6 print:space-y-0">
          {pages.map((pageRows, pageIdx) => {
            const first = pageIdx === 0;
            const last = pageIdx === pages.length - 1;
            const firstRow = pageRows[0];
            const continuedGroup =
              !first && firstRow?.kind === "item" && seenGroups.has(firstRow.item.group_name)
                ? firstRow.item.group_name
                : null;
            pageRows.forEach((r) => {
              if (r.kind === "group") seenGroups.add(r.group);
              if (r.kind === "item") seenGroups.add(r.item.group_name);
            });
            return (
              <div key={pageIdx}
                className="doc-sheet rab-sheet relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card print:shadow-none">
                <div className="rab-body relative z-10">
                  {first && (
                    <>
                      <DocumentHeader settings={settings} title="RAB" number={rabNoLabel(data.no)}
                        lines={[`Tanggal: ${formatDateId(data.issueDate)}`, data.validUntil ? `Masa Berlaku: s.d. ${formatDateId(data.validUntil)}` : null]} />
                      <div className="mt-5 grid grid-cols-[1fr_auto] gap-6 text-sm">
                        <div className="space-y-1">
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Perihal</span>: <span className="font-semibold">{data.title}</span></p>
                        </div>
                        <div className="min-w-[200px] text-sm">
                          <p className="text-slate-500">Kepada Yth.</p>
                          <p className="break-words font-bold text-navy-700">{clientRecipientName(data.clientName, data.clientSalutation)}</p>
                          {data.clientCompanyName && <p className="break-words text-sm font-semibold text-slate-600">{data.clientCompanyName}</p>}
                          <ClientWhatsapp number={data.clientWhatsapp} />
                          <p className="text-slate-500">{data.clientAddress || "di tempat"}</p>
                        </div>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Dengan hormat, sehubungan dengan rencana pekerjaan{" "}
                        <span className="font-semibold text-slate-800">{data.title}</span>,
                        berikut kami sampaikan Rencana Anggaran Biaya (RAB) beserta rincian
                        perangkat, jasa, dan biaya lain-lain sebagai berikut:
                      </p>
                    </>
                  )}

                  <table className="rab-items mt-4 w-full text-sm">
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
                      {continuedGroup && (
                        <tr className="bg-brand/5">
                          <td colSpan={6} className="px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-navy-700">
                            {RAB_GROUP_LABEL[continuedGroup]} (lanjutan)
                          </td>
                        </tr>
                      )}
                      {pageRows.map((row, idx) => {
                        if (row.kind === "group") {
                          return (
                            <tr key={idx} className="bg-brand/5">
                              <td colSpan={6} className="px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-navy-700">
                                {RAB_GROUP_LABEL[row.group]}
                              </td>
                            </tr>
                          );
                        }
                        if (row.kind === "subtotal") {
                          return (
                            <tr key={idx} className="border-b border-slate-200 font-bold text-navy-700">
                              <td colSpan={5} className="px-3 py-1.5 text-right">
                                Subtotal {RAB_GROUP_LABEL[row.group].replace(/^[A-C]\. /, "")}
                              </td>
                              <td className="px-3 py-1.5 text-right">{formatRp(row.amount)}</td>
                            </tr>
                          );
                        }
                        const i = row.item;
                        return (
                          <tr key={idx} className="border-b border-slate-100 align-top" style={{ breakInside: "avoid" }}>
                            <td className="px-3 py-2.5 text-center">{row.number}</td>
                            <td className="px-3 py-2.5">
                              <span className="font-semibold">{i.description}</span>
                              {i.detail && <span className="block whitespace-pre-line text-xs leading-relaxed text-slate-500">{i.detail}</span>}
                              {i.warranty && <span className="block whitespace-pre-line text-[11px] italic leading-snug text-slate-600">Garansi: {i.warranty.replace(/^garansi\s*:?\s*/i, "")}</span>}
                            </td>
                            <td className="px-3 py-2.5 text-center">{i.volume}</td>
                            <td className="px-3 py-2.5 text-center">{i.unit}</td>
                            <td className="px-3 py-2.5 text-right">{formatRp(i.unit_price)}</td>
                            <td className="px-3 py-2.5 text-right font-semibold">{formatRp(i.subtotal)}</td>
                          </tr>
                        );
                      })}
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
                          <p className="mt-1 max-w-md break-words font-semibold italic leading-relaxed text-navy-700">“{terbilang(totals.total)}”</p>
                          {data.notes && <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-500">{data.notes}</p>}
                        </div>
                        <table className="w-full table-fixed text-sm">
                          <tbody>
                            <tr><td className="py-1 text-slate-500">Subtotal</td><td className="whitespace-nowrap py-1 text-right">{formatRp(totals.subtotal)}</td></tr>
                            {data.discount > 0 && <tr><td className="py-1 text-slate-500">Diskon</td><td className="whitespace-nowrap py-1 text-right">-{formatRp(data.discount)}</td></tr>}
                            {totals.tax > 0 && <tr><td className="py-1 text-slate-500">PPN {data.taxPercent}%</td><td className="whitespace-nowrap py-1 text-right">{formatRp(totals.tax)}</td></tr>}
                            <tr className="border-t border-slate-200 font-extrabold text-navy-700">
                              <td className="py-1.5">Total</td>
                              <td className="whitespace-nowrap py-1.5 text-right text-base">{formatRp(totals.total)}</td>
                            </tr>
                            {totals.dp > 0 && (
                              <>
                                <tr><td className="py-1 text-slate-500">DP</td><td className="whitespace-nowrap py-1 text-right">{formatRp(totals.dp)}</td></tr>
                                <tr className="font-bold"><td className="py-1">Sisa pembayaran</td><td className="whitespace-nowrap py-1 text-right">{formatRp(totals.remaining)}</td></tr>
                              </>
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="doc-keep-closing">
                      <div className="doc-terms mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
                        <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Ketentuan Penawaran</p>
                        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
                          {terms.map((t, i) => <li key={i}>{t}</li>)}
                        </ol>
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Demikian penawaran ini kami sampaikan. Terima kasih atas kepercayaan Anda.
                      </p>

                      {/* Blok tanda tangan persis mockup: dua kotak 230px
                          masuk ke dalam (inset 64px (~9% lebar dokumen) dari tepi konten,
                          sejajar margin ketentuan), ruang 60px,
                          cap 84px di atas nama kanan. */}
                      <div className="doc-signature mt-[11px] mb-[10px] flex justify-between gap-5 px-16 text-[12.5px]"
                        style={{ breakInside: "avoid" }}>
                        <div className="relative w-[230px] text-center">
                          <p className="mb-1 leading-5 text-slate-500"><span aria-hidden="true">&nbsp;</span><br />Disetujui oleh pelanggan,</p>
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
                            Canggu, {formatDateId(data.issueDate)}<br />Hormat kami.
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
