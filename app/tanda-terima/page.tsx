"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircle, Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, FilterBar, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { SortMenu, SortableTh, useSortPreference } from "../../components/SortControls";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";
import { useStore } from "../../lib/store";
import { clientDisplayName, documentClientCompanyName } from "../../lib/client";
import { RECEIPT_STATUS_OPTIONS, type Receipt } from "../../lib/types";
import { nextReceiptStatus, receiptSyncLabel, receiptWaHref } from "../../lib/receipt-flow";
import { cx, formatDateId, receiptNoLabel } from "../../lib/utils";

export default function TandaTerimaPage() {
  const { db, receiptsError, setReceiptStatus } = useStore();
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useViewMode("tanda-terima");
  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "-");
  const sortColumns: SortColumn<Receipt>[] = [
    { key: "nomor", label: "Nomor Tanda Terima", kind: "angka", value: (r) => r.no },
    { key: "barang", label: "Barang", value: (r) => r.item_name },
    { key: "pelanggan", label: "Pelanggan", value: (r) => clientName(r.client_id) === "-" ? null : clientName(r.client_id) },
    { key: "diterima", label: "Tanggal Diterima", kind: "tanggal", value: (r) => r.received_date },
    { key: "estimasi", label: "Estimasi Selesai", kind: "tanggal", value: (r) => r.estimated_done },
    { key: "status", label: "Status", ascLabel: "Tahap awal dulu", descLabel: "Tahap akhir dulu", value: (r) => statusRank(RECEIPT_STATUS_OPTIONS.map((o) => o.value), r.status) },
  ];
  const sortPref = useSortPreference("tanda-terima", sortColumns);
  const filteredRows = useMemo(() => db.receipts.filter((r) => {
    if (status && r.status !== status) return false;
    const q = search.trim().toLowerCase();
    return !q || [receiptNoLabel(r.no), String(r.no), r.item_name, clientName(r.client_id), r.complaint || ""]
      .join(" ").toLowerCase().includes(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [db, search, status]);
  const rows = useMemo(() => sortRows(filteredRows, sortColumns, sortPref.sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredRows, sortPref.sort]);

  const syncLabel = (r: Receipt) => receiptSyncLabel({ receipt: r,
    work: r.work_record_id ? db.work.find((w) => w.id === r.work_record_id) : null,
    schedules: db.schedules.filter((x) => x.work_record_id === r.work_record_id),
    events: (db.workStageEvents || []).filter((e) => e.work_record_id === r.work_record_id) });
  // Tombol cepat: lanjut tahap berikutnya + kirim WA tautan yang sama.
  const quickActions = (r: Receipt) => {
    const next = nextReceiptStatus(r.status);
    const nextLabel = next ? RECEIPT_STATUS_OPTIONS.find((o) => o.value === next)?.label : null;
    const client = db.clients.find((c) => c.id === r.client_id);
    const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/tanda-terima/${r.share_token}` : `/tanda-terima/${r.share_token}`;
    return (
      <span className="flex shrink-0 items-center gap-2">
        {next && nextLabel && (
          <button type="button" disabled={busyId === r.id} title={`Ubah status ke ${nextLabel}`}
            onClick={() => {
              setBusyId(r.id); setError(""); setNotice(`Memproses sync Tanda Terima ${receiptNoLabel(r.no)} dan kartu…`);
              void setReceiptStatus(r.id, next).then((res) => {
                setBusyId("");
                if (!res.ok) { setError(res.error || "Gagal mengubah status."); setNotice(""); } else setNotice(`Berhasil: Tanda Terima ${receiptNoLabel(r.no)} dan kartu pekerjaan sudah sync.`);
              });
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-teal-600 px-3.5 py-2 text-sm font-bold text-white transition hover:bg-teal-700 disabled:opacity-60">
            {nextLabel} <ArrowRight className="h-4 w-4" />
          </button>
        )}
        <a href={receiptWaHref({ receipt: r, clientName: client?.name, clientCompanyName: documentClientCompanyName(r, client), clientSalutation: client?.salutation, clientWhatsapp: client?.whatsapp, shareUrl })}
          target="_blank" rel="noreferrer" title="Kirim WA tautan tanda terima (pesan sesuai status)"
          aria-label={`Kirim WhatsApp tanda terima ${receiptNoLabel(r.no)}`}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-emerald-600 px-3.5 py-2 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 ${!r.share_enabled ? "pointer-events-none opacity-50" : ""}`}>
          <MessageCircle className="h-4 w-4" /> WA
        </a>
      </span>
    );
  };

  const editAction = (r: Receipt) => (
    <Link href={`/tanda-terima/edit/${r.id}`} aria-label={`Edit tanda terima ${receiptNoLabel(r.no)}`} title={`Edit tanda terima ${receiptNoLabel(r.no)}`}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
      <Pencil className="h-4 w-4" /> Edit
    </Link>
  );

  const card = (r: Receipt, big: boolean) => (
    <div key={r.id} className={cx("min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70", big ? "p-6" : "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/tanda-terima/detail/${r.id}`} className="min-w-0 flex-1 hover:opacity-80">
          <p className={cx("font-mono font-extrabold text-navy-700 dark:text-slate-50", big && "text-lg")}>{receiptNoLabel(r.no)}</p>
          <p className={cx("mt-0.5 truncate font-semibold text-slate-700 dark:text-slate-200", big ? "text-base" : "text-sm")}>{r.item_name}</p>
          <p className={cx("truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{clientName(r.client_id)}</p>
          {r.work_record_id && (() => { const w = db.work.find((x) => x.id === r.work_record_id); return w ? (
            <p className={cx("truncate font-bold text-teal-700 dark:text-teal-300", big ? "text-sm" : "text-xs")}>Kartu: {w.description}</p>
          ) : null; })()}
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
        <span className="flex items-center gap-2">
          <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-extrabold text-teal-800 ring-1 ring-teal-600/20 dark:bg-teal-950/60 dark:text-teal-200">{syncLabel(r)}{r.work_record_id ? " · sync kartu" : ""}</span>
          {r.signed_at && <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Sudah ditandatangani</span>}
        </span>
        {quickActions(r)}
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
      {notice && <p role="status" className="mb-4 rounded-2xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-bold text-teal-900 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-100">{notice}</p>}
      {error && (
        <p role="alert" className="mb-4 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>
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
          <SortMenu label="Tanda Terima" columns={sortColumns} sort={sortPref.sort}
            onToggle={sortPref.toggle} onReset={sortPref.reset}
            notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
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
              <span className="hidden shrink-0 sm:block"><span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-extrabold text-teal-800 ring-1 ring-teal-600/20 dark:bg-teal-950/60 dark:text-teal-200">{syncLabel(r)}{r.work_record_id ? " · sync kartu" : ""}</span></span>
              {quickActions(r)}
              {editAction(r)}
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
                <SortableTh column={{ ...sortColumns[0], label: "Tanda Terima" }} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[36%]" />
                <SortableTh column={sortColumns[2]} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[22%] md:table-cell" />
                <SortableTh column={sortColumns[5]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[24%]" />
                <SortableTh column={{ ...sortColumns[4], label: "Estimasi" }} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[18%] lg:table-cell" />
                <th className="w-[190px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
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
                  <td className="px-2 py-3 sm:px-3"><span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-extrabold text-teal-800 ring-1 ring-teal-600/20 dark:bg-teal-950/60 dark:text-teal-200">{syncLabel(r)}{r.work_record_id ? " · sync kartu" : ""}</span></td>
                  <td className="hidden px-3 py-3 text-slate-600 dark:text-slate-300 lg:table-cell">{r.estimated_done ? formatDateId(r.estimated_done) : "-"}</td>
                  <td className="px-3 py-3 sm:px-4"><div className="flex flex-wrap justify-end gap-2">{quickActions(r)}{editAction(r)}</div></td>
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
