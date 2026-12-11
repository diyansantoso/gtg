"use client";

import { DOCUMENT_TITLE_DEFAULT, type Invoice, type InvoiceItem, type Paper, type Settings } from "../lib/types";
import { formatDateId, formatRp, invoiceNoLabel, STATUS_LABEL } from "../lib/utils";
import { StampOnInvoice, StampWatermark, stampFromSettings, stampRenderSize } from "./Stamp";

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

export function InvoicePreview({ data, settings, paper }: { data: InvoiceViewData; settings: Settings; paper: Paper }) {
  const itemsTotal = data.items.reduce((s, i) => s + i.subtotal, 0);
  const statusColor = data.status === "lunas" ? "text-emerald-600 border-emerald-600" :
    data.status === "dp" ? "text-amber-600 border-amber-600" :
    data.status === "batal" ? "text-slate-500 border-slate-500" : "text-red-600 border-red-600";
  const stamp = stampFromSettings(settings);
  const docTitle = (settings.document_title || DOCUMENT_TITLE_DEFAULT).trim().toUpperCase().slice(0, 20) || DOCUMENT_TITLE_DEFAULT;
  const docTitleSize = docTitle.length <= 8 ? "text-lg" : docTitle.length <= 12 ? "text-base" : "text-sm";
  return (
    <div className={`invoice-sheet invoice-${paper.toLowerCase()} relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card`}>
      <style>{`@media print { @page { size: ${paper}; margin: 0; } }`}</style>
      {/* Watermark: cap transparan di belakang seluruh teks invoice.
          SVG (bukan background CSS) agar ikut tercetak; overflow-hidden
          pada lembar memotongnya rapi di tepi kertas A4/A5. */}
      {stamp.layer === "belakang" && <StampWatermark config={stamp} paper={paper} />}
      <div className="relative z-10">
      <div className="flex items-start justify-between gap-4 border-b-4 border-navy-700 pb-4">
        <div>
          <p className="text-2xl font-extrabold tracking-tight text-navy-700">{settings.business_name || "GTG COMPUTER"}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {settings.address}<br />
            WA {settings.whatsapp}{settings.phone ? ` · Telp ${settings.phone}` : ""}<br />
            {settings.email}
          </p>
        </div>
        <div className="text-right">
          <p className={`${docTitleSize} font-extrabold tracking-wide text-brand`}>{docTitle}</p>
          <p className="font-mono text-sm font-bold text-navy-700">{invoiceNoLabel(data.no)}</p>
          <p className="mt-1 text-xs text-slate-500">Tanggal: {formatDateId(data.issueDate)}</p>
          {data.dueDate && <p className="text-xs text-slate-500">Jatuh tempo: {formatDateId(data.dueDate)}</p>}
          <span className={`mt-2 inline-block rotate-[-4deg] rounded border-2 px-2 py-0.5 text-xs font-extrabold uppercase ${statusColor}`}>
            {STATUS_LABEL[data.status] || data.status}
          </span>
        </div>
      </div>

      <div className="mt-4 text-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Ditagihkan kepada</p>
        <p className="font-bold text-navy-700">{data.clientName}</p>
        {data.clientAddress && <p className="text-slate-500">{data.clientAddress}</p>}
        {data.clientWhatsapp && <p className="text-slate-500">WA {data.clientWhatsapp}</p>}
      </div>

      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="bg-navy-700 text-left text-white">
            <th className="rounded-l-lg px-3 py-2 font-bold">Deskripsi</th>
            <th className="px-3 py-2 text-center font-bold">Qty</th>
            <th className="px-3 py-2 text-right font-bold">Harga</th>
            <th className="rounded-r-lg px-3 py-2 text-right font-bold">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((i, idx) => (
            <tr key={idx} className="border-b border-slate-100 align-top">
              <td className="px-3 py-2.5">
                <span className="font-semibold">{i.description}</span>
                {i.detail && <span className="block text-xs text-slate-500">{i.detail}</span>}
              </td>
              <td className="px-3 py-2.5 text-center">{i.qty}</td>
              <td className="px-3 py-2.5 text-right">{formatRp(i.unit_price)}</td>
              <td className="px-3 py-2.5 text-right font-semibold">{formatRp(i.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div
        className="relative mt-4 flex items-end justify-between gap-4"
        style={stamp.enabled && stamp.layer === "depan" ? { minHeight: Math.max(118, Math.round(stampRenderSize(stamp, paper) * 0.95)) } : undefined}
      >
        <div className="min-h-[118px] flex-1 text-xs leading-relaxed text-slate-500">
          {data.notes && <p className="mb-2 whitespace-pre-line">{data.notes}</p>}
          <p className="whitespace-pre-line">{settings.invoice_footer}</p>
          {settings.bank_info && <p className="mt-2 whitespace-pre-line font-semibold text-slate-600">{settings.bank_info}</p>}
        </div>
        {/* Cap stempel SVG di atas teks; posisi/geser/ukuran diatur
            pemilik di Pengaturan. Mode watermark dirender di belakang
            seluruh konten pada akar lembar, bukan di sini. */}
        {stamp.layer === "depan" && <StampOnInvoice config={stamp} paper={paper} />}
        <table className="w-56 shrink-0 text-sm">
          <tbody>
            <tr><td className="py-1 text-slate-500">Subtotal</td><td className="py-1 text-right">{formatRp(itemsTotal)}</td></tr>
            {data.discount > 0 && <tr><td className="py-1 text-slate-500">Diskon</td><td className="py-1 text-right">-{formatRp(data.discount)}</td></tr>}
            <tr className="border-t border-slate-200 font-extrabold text-navy-700">
              <td className="py-1.5">Total</td><td className="py-1.5 text-right">{formatRp(data.total)}</td>
            </tr>
            <tr><td className="py-1 text-slate-500">Dibayar</td><td className="py-1 text-right">{formatRp(data.paid)}</td></tr>
            <tr className="font-bold"><td className="py-1">Sisa</td><td className="py-1 text-right">{formatRp(data.remaining)}</td></tr>
          </tbody>
        </table>
      </div>
      </div>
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
