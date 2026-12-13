"use client";

import {
  DOCUMENT_TITLE_DEFAULT, invoiceTemplateFromSettings,
  type Invoice, type InvoiceItem, type InvoiceTemplate, type Paper, type Settings,
} from "../lib/types";
import { formatDateId, formatRp, invoiceNoLabel, STATUS_LABEL, terbilang } from "../lib/utils";
import { Stamp, StampWatermark, stampFromSettings, type StampConfig } from "./Stamp";
import { DocumentKop, GtgLogo, HeadsetBadge, WhatsAppIcon } from "./Brand";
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

interface Ctx {
  data: InvoiceViewData;
  settings: Settings;
  paper: Paper;
  stamp: StampConfig;
  docTitle: string;
  docTitleSize: string;
  itemsTotal: number;
  businessName: string;
}

const GOLD = "#C9A227";

function statusBadgeClass(status: string): string {
  return status === "lunas" ? "text-emerald-600 border-emerald-600" :
    status === "dp" ? "text-amber-600 border-amber-600" :
    status === "batal" ? "text-slate-500 border-slate-500" : "text-red-600 border-red-600";
}

function StatusStamp({ status, onDark = false }: { status: string; onDark?: boolean }) {
  return (
    <span className={`mt-2 inline-block rotate-[-4deg] rounded border-2 px-2 py-0.5 text-xs font-extrabold uppercase ${
      onDark ? "border-white/80 text-white" : statusBadgeClass(status)
    }`}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${statusBadgeClass(status)}`}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

function ClientBlock({ data, labelClass, nameClass }: { data: InvoiceViewData; labelClass: string; nameClass: string }) {
  return (
    <div className="text-sm">
      <p className={labelClass}>Ditagihkan kepada</p>
      <p className={nameClass}>{data.clientName}</p>
      {data.clientAddress && <p className="text-slate-500">{data.clientAddress}</p>}
      {data.clientWhatsapp && <p className="text-slate-500">WA {data.clientWhatsapp}</p>}
    </div>
  );
}

function ItemsTable({ variant, items }: { variant: InvoiceTemplate; items: InvoiceViewData["items"] }) {
  const headCls =
    variant === "klasik" ? "bg-navy-700 text-left text-white" :
    variant === "modern" ? "bg-brand/5 text-left text-[11px] uppercase tracking-[0.12em] text-navy-700" :
    variant === "minimalis" ? "border-y border-slate-200 text-left text-[10px] uppercase tracking-[0.22em] text-slate-400" :
    "bg-navy-800 text-left text-white";
  const headCell = variant === "minimalis" ? "px-2 py-2.5 font-bold" : "px-3 py-2 font-bold";
  const cellPad = variant === "minimalis" ? "px-2 py-3.5" : "px-3 py-2.5";
  return (
    <table className="invoice-items w-full text-sm">
      <thead>
        <tr className={headCls} style={variant === "premium" ? { borderBottom: `2px solid ${GOLD}` } : undefined}>
          <th className={`${variant === "klasik" ? "rounded-l-lg " : ""}${headCell}`}>Deskripsi</th>
          <th className={`${headCell} text-center`}>Qty</th>
          <th className={`${headCell} text-right`}>Harga</th>
          <th className={`${variant === "klasik" ? "rounded-r-lg " : ""}${headCell} text-right`}>Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {items.map((i, idx) => (
          <tr key={idx} className="border-b border-slate-100 align-top" style={{ breakInside: "avoid" }}>
            <td className={cellPad}>
              <span className="font-semibold">{i.description}</span>
              {i.detail && <span className="block text-xs text-slate-500">{i.detail}</span>}
            </td>
            <td className={`${cellPad} text-center`}>{i.qty}</td>
            <td className={`${cellPad} text-right`}>{formatRp(i.unit_price)}</td>
            <td className={`${cellPad} text-right font-semibold`}>{formatRp(i.subtotal)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TotalsBlock({ ctx, variant }: { ctx: Ctx; variant: InvoiceTemplate }) {
  const { data, itemsTotal } = ctx;
  if (variant === "modern") {
    return (
      <div className="invoice-totals w-60 shrink-0 rounded-2xl p-4 text-white shadow-card"
        style={{ background: "linear-gradient(135deg,#142B4A 0%,#2563EB 62%,#38BDF8 130%)", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
        <div className="flex justify-between text-sm text-white/80"><span>Subtotal</span><span>{formatRp(itemsTotal)}</span></div>
        {data.discount > 0 && <div className="mt-1 flex justify-between text-sm text-white/80"><span>Diskon</span><span>-{formatRp(data.discount)}</span></div>}
        <div className="mt-2 flex items-baseline justify-between border-t border-white/25 pt-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.14em]">Total</span>
          <span className="text-lg font-extrabold">{formatRp(data.total)}</span>
        </div>
        <div className="mt-1 flex justify-between text-sm text-white/80"><span>Dibayar</span><span>{formatRp(data.paid)}</span></div>
        <div className="flex justify-between text-sm font-bold"><span>Sisa</span><span>{formatRp(data.remaining)}</span></div>
      </div>
    );
  }
  if (variant === "minimalis") {
    return (
      <div className="invoice-totals w-56 shrink-0 text-sm">
        <div className="flex justify-between py-1 text-slate-500"><span className="text-[11px] font-bold uppercase tracking-[0.18em]">Subtotal</span><span>{formatRp(itemsTotal)}</span></div>
        {data.discount > 0 && <div className="flex justify-between py-1 text-slate-500"><span className="text-[11px] font-bold uppercase tracking-[0.18em]">Diskon</span><span>-{formatRp(data.discount)}</span></div>}
        <div className="mt-2 border-t border-slate-900 pt-2.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">Total</p>
          <p className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-900">{formatRp(data.total)}</p>
        </div>
        <div className="mt-1 flex justify-between py-0.5 text-slate-500"><span>Dibayar</span><span>{formatRp(data.paid)}</span></div>
        <div className="flex justify-between py-0.5 font-bold text-slate-900"><span>Sisa</span><span>{formatRp(data.remaining)}</span></div>
      </div>
    );
  }
  const premium = variant === "premium";
  return (
    <table className={`${premium ? "invoice-totals-premium w-44" : "invoice-totals w-56"} shrink-0 text-sm`}>
      <tbody>
        <tr><td className="py-1 text-slate-500">Subtotal</td><td className="py-1 text-right">{formatRp(itemsTotal)}</td></tr>
        {data.discount > 0 && <tr><td className="py-1 text-slate-500">Diskon</td><td className="py-1 text-right">-{formatRp(data.discount)}</td></tr>}
        <tr className="font-extrabold text-navy-700" style={premium ? { borderTop: `2px solid ${GOLD}` } : undefined}>
          <td className={`${premium ? "border-t-0" : "border-t border-slate-200"} py-1.5`}>Total</td>
          <td className={`${premium ? "border-t-0" : "border-t border-slate-200"} py-1.5 text-right ${premium ? "text-base" : ""}`}>{formatRp(data.total)}</td>
        </tr>
        <tr><td className="py-1 text-slate-500">Dibayar</td><td className="py-1 text-right">{formatRp(data.paid)}</td></tr>
        <tr className="font-bold"><td className="py-1">Sisa</td><td className="py-1 text-right">{formatRp(data.remaining)}</td></tr>
      </tbody>
    </table>
  );
}

/**
 * Blok penutup invoice, serapi RAB: terbilang + catatan/pembayaran
 * di kiri, total/dibayar/sisa di kanan, lalu blok tanda tangan
 * dengan cap di posisi wajar (bukan melayang absolut). Hanya di
 * lembar terakhir dan tidak terpotong halaman.
 */
function InvoiceFooter({ ctx, variant, includeBank = true }: { ctx: Ctx; variant: InvoiceTemplate; includeBank?: boolean }) {
  const { data, settings, stamp } = ctx;
  return (
    <div className="invoice-footer mt-4" style={{ breakInside: "avoid" }}>
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0 flex-1 break-words text-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Terbilang</p>
          <p className="mt-1 max-w-md font-semibold italic leading-relaxed text-navy-700">“{terbilang(data.total)}”</p>
          <div className="mt-3 text-xs leading-relaxed text-slate-500">
            {data.notes && <p className="mb-2 whitespace-pre-line">{data.notes}</p>}
            <p className="whitespace-pre-line">{settings.invoice_footer}</p>
            {includeBank && settings.bank_info && (
              <p className="mt-2 whitespace-pre-line font-semibold text-slate-600">{settings.bank_info}</p>
            )}
          </div>
        </div>
        <TotalsBlock ctx={ctx} variant={variant} />
      </div>

      <div className="mb-[10px] mt-2 flex justify-between gap-5 px-16 text-[12.5px]"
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
                <Stamp config={stamp} size={84} />
              </div>
            )}
          </div>
          <p className="self-center font-extrabold text-navy-700 underline underline-offset-[3px]">Diyan Santoso</p>
          <p className="mt-0.5 self-center text-xs text-slate-500">GTG COMPUTER</p>
        </div>
      </div>
    </div>
  );
}

interface PageProps { ctx: Ctx; items: InvoiceViewData["items"]; first: boolean; last: boolean; }

function ContinuationLabel({ ctx }: { ctx: Ctx }) {
  return (
    <p className="mb-2 text-right text-[11px] font-semibold text-slate-400">
      Lanjutan {ctx.docTitle} {invoiceNoLabel(ctx.data.no)}
    </p>
  );
}

function KlasikPage({ ctx, items, first, last }: PageProps) {
  const { data, settings } = ctx;
  return (
    <>
      {first ? (
        <>
          <div className="flex items-start justify-between gap-4 border-b-4 border-navy-700 pb-4">
            <DocumentKop whatsapp={settings.whatsapp} />
            <div className="shrink-0 text-right">
              <p className={`${ctx.docTitleSize} font-extrabold tracking-wide text-brand`}>{ctx.docTitle}</p>
              <p className="font-mono text-sm font-bold text-navy-700">{invoiceNoLabel(data.no)}</p>
              <p className="mt-1 text-xs text-slate-500">Tanggal: {formatDateId(data.issueDate)}</p>
              {data.dueDate && <p className="text-xs text-slate-500">Jatuh tempo: {formatDateId(data.dueDate)}</p>}
              <StatusStamp status={data.status} />
            </div>
          </div>
          <div className="mt-4">
            <ClientBlock data={data} labelClass="text-xs font-bold uppercase tracking-wide text-slate-400" nameClass="font-bold text-navy-700" />
          </div>
        </>
      ) : <ContinuationLabel ctx={ctx} />}
      <div className="mt-4"><ItemsTable variant="klasik" items={items} /></div>
      {last && <InvoiceFooter ctx={ctx} variant="klasik" />}
    </>
  );
}

function ModernPage({ ctx, items, first, last }: PageProps) {
  const { data, settings } = ctx;
  return (
    <>
      {first ? (
        <>
          <div className="rounded-2xl p-5 text-white"
            style={{ background: "linear-gradient(120deg,#142B4A 0%,#2563EB 58%,#38BDF8 135%)", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
            <div className="flex items-start justify-between gap-4">
              <DocumentKop whatsapp={settings.whatsapp} dark />
              <div className="shrink-0 text-right">
                <p className={`${ctx.docTitleSize} font-extrabold tracking-[0.18em]`}>{ctx.docTitle}</p>
                <p className="font-mono text-sm font-bold text-white/90">{invoiceNoLabel(data.no)}</p>
                <StatusStamp status={data.status} onDark />
              </div>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
            <ClientBlock data={data} labelClass="text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand" nameClass="mt-0.5 text-base font-extrabold text-navy-700" />
            <div className="text-right text-xs leading-relaxed text-slate-500">
              <p>Tanggal<br /><span className="text-sm font-bold text-navy-700">{formatDateId(data.issueDate)}</span></p>
              {data.dueDate && <p className="mt-2">Jatuh tempo<br /><span className="text-sm font-bold text-navy-700">{formatDateId(data.dueDate)}</span></p>}
            </div>
          </div>
        </>
      ) : <ContinuationLabel ctx={ctx} />}
      <div className="mt-4"><ItemsTable variant="modern" items={items} /></div>
      {last && <InvoiceFooter ctx={ctx} variant="modern" />}
    </>
  );
}

function MinimalisPage({ ctx, items, first, last }: PageProps) {
  const { data, settings } = ctx;
  const label = "text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400";
  return (
    <>
      {first ? (
        <>
          <div className="flex items-start justify-between gap-4">
            <DocumentKop whatsapp={settings.whatsapp} compact />
            <div className="shrink-0 text-right">
              <p className="text-[30px] font-light leading-none tracking-[0.08em] text-slate-900">{ctx.docTitle}</p>
              <p className="mt-2 font-mono text-xs text-slate-400">{invoiceNoLabel(data.no)}</p>
              <StatusPill status={data.status} />
            </div>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3">
            <ClientBlock data={data} labelClass={label} nameClass="mt-1 font-bold text-slate-900" />
            <div>
              <p className={label}>Tanggal</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{formatDateId(data.issueDate)}</p>
            </div>
            {data.dueDate && (
              <div>
                <p className={label}>Jatuh tempo</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatDateId(data.dueDate)}</p>
              </div>
            )}
          </div>
        </>
      ) : <ContinuationLabel ctx={ctx} />}
      <div className="mt-6"><ItemsTable variant="minimalis" items={items} /></div>
      {last && <InvoiceFooter ctx={ctx} variant="minimalis" />}
    </>
  );
}

function PremiumPage({ ctx, items, first, last }: PageProps) {
  const { data, settings } = ctx;
  const sideLabel = "text-[10px] font-extrabold uppercase tracking-[0.22em]";
  if (!first) {
    return (
      <>
        <ContinuationLabel ctx={ctx} />
        <ItemsTable variant="premium" items={items} />
        {last && <InvoiceFooter ctx={ctx} variant="premium" />}
      </>
    );
  }
  return (
    <div className="flex flex-1 overflow-hidden rounded-[20px] border border-slate-200">
      <aside className="invoice-premium-side flex w-[32%] shrink-0 flex-col p-5 text-white"
        style={{ background: "linear-gradient(165deg,#0A1829 0%,#142B4A 55%,#1E4A73 130%)", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
        <GtgLogo size={46} />
        <p className="mt-3 break-words text-lg font-extrabold leading-tight tracking-tight">
          GTG <span className="text-sky-300">COMPUTER</span>
        </p>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-teal-300">
          <HeadsetBadge size={16} /> IT Support Canggu, Bali
        </p>
        <div className="mt-3 h-0.5 w-10 rounded" style={{ backgroundColor: GOLD, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} />
        <p className="mt-4 text-xs leading-relaxed text-white/75">
          {settings.address}<br />
          <span className="inline-flex items-center gap-1.5"><WhatsAppIcon size={14} /> {settings.whatsapp}</span>
          {settings.phone ? <><br />Telp {settings.phone}</> : null}<br />
          <span className="break-all">{settings.email}</span>
        </p>
        {settings.bank_info && (
          <div className="mt-6">
            <p className={sideLabel} style={{ color: GOLD }}>Info Transfer</p>
            <p className="mt-1.5 whitespace-pre-line break-words text-xs font-semibold leading-relaxed text-white/90">{settings.bank_info}</p>
          </div>
        )}
        <p className="mt-auto pt-8 text-[10px] uppercase tracking-[0.22em] text-white/40">Terima kasih</p>
      </aside>
      <div className="invoice-premium-main min-w-0 flex-1 bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`${ctx.docTitleSize} font-extrabold tracking-[0.14em] text-navy-700`}>{ctx.docTitle}</p>
            <p className="font-mono text-sm font-bold" style={{ color: GOLD }}>{invoiceNoLabel(data.no)}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-slate-500">Tanggal: {formatDateId(data.issueDate)}</p>
            {data.dueDate && <p className="text-xs text-slate-500">Jatuh tempo: {formatDateId(data.dueDate)}</p>}
            <StatusPill status={data.status} />
          </div>
        </div>
        <div className="mt-5">
          <ClientBlock data={data} labelClass="text-[10px] font-extrabold uppercase tracking-[0.22em] text-slate-400" nameClass="mt-0.5 font-extrabold text-navy-700" />
        </div>
        <div className="mt-4"><ItemsTable variant="premium" items={items} /></div>
        {last && <InvoiceFooter ctx={ctx} variant="premium" includeBank={false} />}
      </div>
    </div>
  );
}

/**
 * Pratinjau invoice per lembar kertas yang sebenarnya:
 * A4 210x297mm, A5 148x210mm (layout sama, diskalakan proporsional
 * 0,704 agar font/spasi/kolom mengecil merata dan tetap terbaca).
 * Item banyak lanjut lembar berikutnya tanpa kop; total, tanda
 * tangan, dan cap selalu utuh di lembar terakhir.
 */
export function InvoicePreview({ data, settings, paper }: { data: InvoiceViewData; settings: Settings; paper: Paper }) {
  const stamp = stampFromSettings(settings);
  const docTitle = (settings.document_title || DOCUMENT_TITLE_DEFAULT).trim().toUpperCase().slice(0, 20) || DOCUMENT_TITLE_DEFAULT;
  const ctx: Ctx = {
    data, settings, paper, stamp, docTitle,
    docTitleSize: docTitle.length <= 8 ? "text-lg" : docTitle.length <= 12 ? "text-base" : "text-sm",
    itemsTotal: data.items.reduce((s, i) => s + i.subtotal, 0),
    businessName: settings.business_name || "GTG COMPUTER",
  };
  const template = invoiceTemplateFromSettings(settings);
  // Cadangan penutup 8: blok terbilang/total + tanda tangan ber-cap.
  const pages = paginateItems(data.items, (i) => 1 + (i.detail ? 0.45 : 0), 23, 28, 8);
  const Page = template === "modern" ? ModernPage
    : template === "minimalis" ? MinimalisPage
    : template === "premium" ? PremiumPage
    : KlasikPage;
  return (
    <div className="print-area">
      <style>{`@media print { @page { size: ${paper}; margin: 0; } }`}</style>
      <SheetStack targetWidth={paper === "A4" ? 794 : 559}>
        <div className="space-y-6 print:space-y-0">
          {pages.map((items, idx) => (
            <div key={idx}
              className={`doc-sheet invoice-sheet invoice-${paper.toLowerCase()} relative mx-auto overflow-hidden bg-white text-slate-800 shadow-card print:shadow-none`}>
              {stamp.layer === "belakang" && <StampWatermark config={stamp} paper={paper} />}
              <div className="invoice-body relative z-10">
                <Page ctx={ctx} items={items} first={idx === 0} last={idx === pages.length - 1} />
              </div>
            </div>
          ))}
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
