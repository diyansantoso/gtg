"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, FilterBar, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { useStore } from "../../lib/store";
import { RECEIPT_STATUS_OPTIONS, type Receipt } from "../../lib/types";
import { cx, formatDateId, receiptNoLabel } from "../../lib/utils";

export default function TandaTerimaPage() {
  const { db, receiptsError } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useViewMode("tanda-terima");
  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "-";
  const rows = useMemo(() => db.receipts.filter((r) => {
    if (status && r.status !== status) return false;
    const q = search.trim().toLowerCase();
    return !q || [receiptNoLabel(r.no), String(r.no), r.item_name, clientName(r.client_id), r.complaint || ""]
      .join(" ").toLowerCase().includes(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [db, search, status]);

  const editAction = (r: Receipt, compact = false) => (
    <Link href={`/tanda-terima/edit/${r.id}`} aria-label={`Edit tanda terima ${receiptNoLabel(r.no)}`} title="Edit"
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
      <Pencil className="h-4 w-4" />{!compact && " Edit"}
    </Link>
  );

  const card = (r: Receipt, big: boolean) => (
    <div key={r.id} className={cx("min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70", big ? "p-6" : "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/tanda-terima/detail/${r.id}`} className="min-w-0 flex-1 hover:opacity-80">
          <p className={cx("font-mono font-extrabold text-navy-700 dark:text-slate-50", big && "text-lg")}>{receiptNoLabel(r.no)}</p>
          <p className={cx("mt-0.5 truncate font-semibold text-slate-700 dark:text-slate-200", big ? "text-base" : "text-sm")}>{r.item_name}</p>
          <p className={cx("truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{clientName(r.client_id)}</p>
          <p className={cx("truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>
            Diterima {formatDateId(r.received_date)}
            {r.estimated_done ? ` · estimasi ${formatDateId(r.estimated_done)}` : ""}
          </p>
        </Link>
        {r.photo_data && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.photo_data} alt="" className={cx("shrink-0 rounded-2xl border border-slate-200 object-cover dark:border-slate-700", big ? "h-20 w-20" : "h-14 w-14")} />
        )}
        {editAction(r)}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
        <StatusBadge status={r.status} />
        {r.signed_at && <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Sudah ditandatangani</span>}
      </div>
    </div>
  );

  const emptyText = receiptsError
    ? "Tanda terima belum bisa dimuat. Jalankan SQL tanda terima dulu, lalu muat ulang."
    : "Belum ada tanda terima. Buat saat pelanggan menitipkan barang.";

  return (
    <Shell>
      <PageTitle title="Tanda Terima" subtitle="Bukti penyerahan barang pelanggan — laptop, printer, dan perangkat lain yang dititipkan."
        action={<Link href="/tanda-terima/baru"><Btn><Plus className="h-4 w-4" /> Buat Tanda Terima</Btn></Link>} />
      {receiptsError && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {receiptsError}
        </p>
      )}
      <FilterBar>
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor / barang / pelanggan…" className={`${inputCls} pl-9`} />
        </label>
        <div className="flex items-center gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} min-w-0 flex-1 sm:w-48 sm:flex-none`} aria-label="Filter status">
            <option value="">Semua status</option>
            {RECEIPT_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="Tanda Terima" />
        </div>
      </FilterBar>

      {(viewMode === "kartu" || viewMode === "kartu-besar") && (
        <Card><CardBody className={cx("grid gap-3", viewMode === "kartu" ? "md:grid-cols-2" : "lg:grid-cols-2")}>
          {rows.map((r) => card(r, viewMode === "kartu-besar"))}
          {rows.length === 0 && <Empty text={emptyText} />}
        </CardBody></Card>
      )}
      {viewMode === "daftar" && (
        <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
          {rows.map((r) => (
            <div key={r.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
              <Link href={`/tanda-terima/detail/${r.id}`} className="min-w-0 flex-1 hover:opacity-80">
                <p className="truncate font-mono font-extrabold text-navy-700 dark:text-slate-50">{receiptNoLabel(r.no)} <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">· {r.item_name}</span></p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{clientName(r.client_id)} · {formatDateId(r.received_date)}</p>
              </Link>
              <span className="hidden shrink-0 sm:block"><StatusBadge status={r.status} /></span>
              {editAction(r, true)}
            </div>
          ))}
          {rows.length === 0 && <Empty text={emptyText} />}
        </CardBody></Card>
      )}
      {viewMode === "tabel" && (
        <Card><div className="overflow-x-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500">
                <th className="w-[36%] px-3 py-3 font-extrabold sm:px-4">Tanda Terima</th>
                <th className="hidden w-[22%] px-3 py-3 font-extrabold md:table-cell">Pelanggan</th>
                <th className="w-[24%] px-2 py-3 font-extrabold sm:px-3">Status</th>
                <th className="hidden w-[18%] px-3 py-3 font-extrabold lg:table-cell">Estimasi</th>
                <th className="w-[60px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id} className="align-middle">
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <Link href={`/tanda-terima/detail/${r.id}`} className="block break-words font-mono font-extrabold leading-snug text-navy-700 hover:underline dark:text-slate-50">{receiptNoLabel(r.no)}</Link>
                    <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{r.item_name}<span className="md:hidden"> · {clientName(r.client_id)}</span></span>
                  </td>
                  <td className="hidden break-words px-3 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{clientName(r.client_id)}</td>
                  <td className="px-2 py-3 sm:px-3"><StatusBadge status={r.status} /></td>
                  <td className="hidden px-3 py-3 text-slate-600 dark:text-slate-300 lg:table-cell">{r.estimated_done ? formatDateId(r.estimated_done) : "-"}</td>
                  <td className="px-3 py-3 sm:px-4"><div className="flex justify-end">{editAction(r, true)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <Empty text={emptyText} />}
        </div></Card>
      )}
    </Shell>
  );
}
