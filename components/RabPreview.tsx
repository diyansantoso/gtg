"use client";

import { RAB_GROUP_LABEL, type RabGroup, type Settings } from "../lib/types";
import { formatDateId, formatRp, rabNoLabel, terbilang } from "../lib/utils";
import { DocumentKop } from "./Brand";
import { SheetStack, paginateItems } from "./SheetStack";
import { Stamp, stampFromSettings } from "./Stamp";

export interface RabViewItem {
  group_name: RabGroup;
  description: string;
  detail: string | null;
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
  clientName: string;
  clientAddress?: string | null;
  clientWhatsapp?: string | null;
  items: RabViewItem[];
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
      rows.push({ kind: "item", item, number, height: 1 + (item.detail ? 0.45 : 0) });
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
  const pages = paginateItems(rows, (r) => r.height, 20, 28, 10);
  // Kelompok yang dimulai di halaman sebelumnya ditandai (lanjutan)
  // pada baris pertama halaman berikutnya bila masih kelompok sama.
  const seenGroups = new Set<RabGroup>();

  const terms: string[] = [
    `Harga berlaku sampai ${data.validUntil ? formatDateId(data.validUntil) : "14 hari sejak tanggal penawaran"}. Lewat tanggal tersebut harga dapat berubah mengikuti harga perangkat terbaru.`,
    totals.dp > 0
      ? `Pembayaran: DP ${formatRp(totals.dp)} sebelum pengerjaan, sisa ${formatRp(totals.remaining)} setelah pekerjaan selesai dan diuji bersama.`
      : "Pembayaran dilakukan setelah pekerjaan selesai dan diuji bersama, kecuali disepakati lain secara tertulis.",
    "Pengerjaan dimulai setelah penawaran disetujui dan jadwal disepakati. Estimasi waktu disampaikan sebelum mulai.",
    "Garansi hasil pengerjaan 30 hari sejak pekerjaan selesai. Perangkat mengikuti garansi distributor/resmi masing-masing.",
    "Pekerjaan atau perangkat di luar rincian RAB ini dihitung terpisah dan dikonfirmasi terlebih dahulu sebelum dikerjakan.",
  ];

  return (
    <div className="print-area">
      <style>{`@media print { @page { size: A4; margin: 0; } }`}</style>
      <SheetStack targetWidth={794}>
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
                      <div className="border-b-4 border-navy-700 pb-4">
                        <DocumentKop whatsapp={settings.whatsapp} />
                      </div>
                      <h1 className="mt-5 text-center text-xl font-extrabold tracking-wide text-navy-700">
                        RENCANA ANGGARAN BIAYA
                      </h1>
                      <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                        Surat Penawaran Harga
                      </p>
                      <div className="mt-5 grid grid-cols-[1fr_auto] gap-6 text-sm">
                        <div className="space-y-1">
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Nomor RAB</span>: <span className="font-mono font-bold text-navy-700">{rabNoLabel(data.no)}</span></p>
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Tanggal</span>: {formatDateId(data.issueDate)}</p>
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Masa Berlaku</span>: {data.validUntil ? `s.d. ${formatDateId(data.validUntil)}` : "-"}</p>
                          <p><span className="inline-block w-28 font-semibold text-slate-500">Perihal</span>: <span className="font-semibold">{data.title}</span></p>
                        </div>
                        <div className="min-w-[200px] text-sm">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Kepada</p>
                          <p className="font-bold text-navy-700">{data.clientName}</p>
                          {data.clientAddress && <p className="text-slate-500">{data.clientAddress}</p>}
                          {data.clientWhatsapp && <p className="text-slate-500">WA {data.clientWhatsapp}</p>}
                        </div>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Dengan hormat, berikut kami sampaikan rencana anggaran biaya untuk{" "}
                        <span className="font-semibold text-slate-800">{data.title}</span>.
                        Rincian perangkat, jasa, dan biaya lain-lain adalah sebagai berikut:
                      </p>
                    </>
                  )}

                  <table className="rab-items mt-4 w-full text-sm">
                    <thead>
                      <tr className="bg-navy-700 text-left text-white">
                        <th className="rounded-l-lg px-3 py-2 font-bold">No</th>
                        <th className="px-3 py-2 font-bold">Uraian</th>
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
                              {i.detail && <span className="block text-xs text-slate-500">{i.detail}</span>}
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
                    <div style={{ breakInside: "avoid" }}>
                      <div className="mt-4 flex items-start justify-between gap-6">
                        <div className="min-w-0 flex-1 text-sm">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Terbilang</p>
                          <p className="mt-1 font-semibold italic text-navy-700">“{terbilang(totals.total)}”</p>
                          {data.notes && <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-500">{data.notes}</p>}
                        </div>
                        <table className="w-64 shrink-0 text-sm">
                          <tbody>
                            <tr><td className="py-1 text-slate-500">Subtotal</td><td className="py-1 text-right">{formatRp(totals.subtotal)}</td></tr>
                            {data.discount > 0 && <tr><td className="py-1 text-slate-500">Diskon</td><td className="py-1 text-right">-{formatRp(data.discount)}</td></tr>}
                            {totals.tax > 0 && <tr><td className="py-1 text-slate-500">PPN {data.taxPercent}%</td><td className="py-1 text-right">{formatRp(totals.tax)}</td></tr>}
                            <tr className="border-t border-slate-200 font-extrabold text-navy-700">
                              <td className="py-1.5">Total</td>
                              <td className="py-1.5 text-right text-base">{formatRp(totals.total)}</td>
                            </tr>
                            {totals.dp > 0 && (
                              <>
                                <tr><td className="py-1 text-slate-500">DP</td><td className="py-1 text-right">{formatRp(totals.dp)}</td></tr>
                                <tr className="font-bold"><td className="py-1">Sisa pembayaran</td><td className="py-1 text-right">{formatRp(totals.remaining)}</td></tr>
                              </>
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
                        <p className="text-xs font-extrabold uppercase tracking-wide text-navy-700">Ketentuan Penawaran</p>
                        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
                          {terms.map((t, i) => <li key={i}>{t}</li>)}
                        </ol>
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-slate-600">
                        Demikian penawaran ini kami sampaikan. Terima kasih atas kepercayaan Anda.
                      </p>

                      {/* Blok tanda tangan dua kolom sejajar seperti mockup:
                          label segaris di atas, ruang tanda tangan sama
                          tinggi (cap muat di dalamnya, tidak menimpa label
                          maupun garis nama), baseline nama kiri-kanan sama. */}
                      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_260px] gap-16 text-sm"
                        style={{ breakInside: "avoid" }}>
                        <div className="flex flex-col">
                          <p className="leading-5 text-slate-500">Disetujui oleh pelanggan,</p>
                          <div className="h-[104px]" aria-hidden="true" />
                          <div className="border-t border-slate-300 pt-2">
                            <p className="font-bold leading-5 text-navy-700">{data.clientName}</p>
                            <p className="text-xs leading-4 text-slate-500" aria-hidden="true">&nbsp;</p>
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <p className="leading-5 text-slate-500">Hormat kami,</p>
                          <div className="relative h-[104px]">
                            {stamp.enabled && (
                              <div className="pointer-events-none absolute left-12 top-1.5" aria-hidden="true">
                                <Stamp config={{ ...stamp, top: "GTG COMPUTER", bottom: "Canggu, Bali", center: "G" }} size={92} />
                              </div>
                            )}
                          </div>
                          <div className="border-t border-slate-300 pt-2">
                            <p className="font-bold leading-5 text-navy-700">GTG COMPUTER</p>
                            <p className="text-xs leading-4 text-slate-500">IT Support Canggu, Bali</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <p className="doc-page-number" aria-hidden="true">
                  <span>GTG COMPUTER · IT Support Canggu, Bali</span>
                  <span>{rabNoLabel(data.no)} · Halaman {pageIdx + 1} dari {pages.length}</span>
                </p>
              </div>
            );
          })}
        </div>
      </SheetStack>
    </div>
  );
}
