"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Link2Off, Pencil, Plus, Search } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { SortMenu, SortableTh, useSortPreference } from "../../components/SortControls";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";
import { invoiceSummary, useStore } from "../../lib/store";
import { clientDisplayName } from "../../lib/client";
import type { Invoice } from "../../lib/types";
import { cx, downloadCsv, formatDateId, formatRp, invoiceNoLabel } from "../../lib/utils";
import { selesaiTuntasInfo } from "../../lib/selesai-tuntas";
import { SelesaiTuntasLabel } from "../../components/SelesaiTuntasLabel";

type Row = { inv: Invoice; sum: ReturnType<typeof invoiceSummary> };

export default function NotaPage() {
  const { db } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [month, setMonth] = useState("");
  const [exportNotice, setExportNotice] = useState("");
  const [viewMode, setViewMode] = useViewMode("invoice");
  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "-");
  const sortColumns: SortColumn<Row>[] = [
    { key: "nomor", label: "Nomor Invoice", kind: "angka", value: ({ inv }) => inv.no },
    { key: "pelanggan", label: "Pelanggan", value: ({ inv }) => clientName(inv.client_id) === "-" ? null : clientName(inv.client_id) },
    { key: "tanggal", label: "Tanggal Terbit", kind: "tanggal", value: ({ inv }) => inv.issue_date },
    { key: "jatuh-tempo", label: "Jatuh Tempo", kind: "tanggal", value: ({ inv }) => inv.due_date },
    { key: "status", label: "Status", ascLabel: "Belum lunas dulu", descLabel: "Batal dulu", value: ({ sum }) => statusRank(["belum_lunas", "dp", "lunas", "batal"], sum.status) },
    { key: "total", label: "Total", kind: "angka", alignRight: true, value: ({ sum }) => sum.total },
    { key: "sisa", label: "Sisa", kind: "angka", alignRight: true, value: ({ sum }) => sum.status === "batal" ? null : sum.remaining },
  ];
  const sortPref = useSortPreference("invoice", sortColumns);
  const filteredRows = useMemo<Row[]>(() => db.invoices
    .map((inv) => ({ inv, sum: invoiceSummary(db, inv) }))
    .filter(({ inv, sum }) => {
      if (status && sum.status !== status) return false;
      if (month && !inv.issue_date.startsWith(month)) return false;
      const q = search.trim().toLowerCase();
      return !q || [invoiceNoLabel(inv.no), String(inv.no), clientName(inv.client_id)].join(" ").toLowerCase().includes(q);
    }), [db, search, status, month]);
  // Sort sesudah filter/pencarian; bawaan = urutan sekarang.
  const rows = useMemo(() => sortRows(filteredRows, sortColumns, sortPref.sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredRows, sortPref.sort]);

  const ringkasan = useMemo(() => {
    const aktif = rows.filter(({ sum }) => sum.status !== "batal");
    return {
      jumlah: aktif.length,
      total: aktif.reduce((n, { sum }) => n + sum.total, 0),
      lunas: aktif.filter(({ sum }) => sum.status === "lunas")
        .reduce((n, { sum }) => n + sum.total, 0),
      belumLunas: aktif.filter(({ sum }) => sum.status !== "lunas")
        .reduce((n, { sum }) => n + sum.remaining, 0),
      belumTerhubung: aktif.filter(({ inv }) => !inv.work_record_id).length,
    };
  }, [rows]);

  const eksporExcel = () => {
    downloadCsv(`daftar-invoice${month ? `-${month}` : ""}.csv`, [
      ["Nomor Invoice", "Pelanggan", "Tanggal Terbit", "Jatuh Tempo", "Status", "Total", "Sisa", "Terhubung Pekerjaan"],
      ...rows.map(({ inv, sum }) => [
        invoiceNoLabel(inv.no), clientName(inv.client_id), inv.issue_date,
        inv.due_date || "", sum.status, String(sum.total), String(sum.remaining),
        inv.work_record_id ? "Ya" : "Belum Terhubung",
      ]),
    ]);
    setExportNotice(`Berhasil: ${rows.length} invoice terunduh sebagai CSV yang bisa dibuka di Excel.`);
    window.setTimeout(() => setExportNotice(""), 5000);
  };

  const belumTerhubungBadge = (inv: Invoice) => !inv.work_record_id ? (
    <span title="Invoice ini belum terhubung ke kartu pekerjaan; sah, riwayat bisa dilengkapi dari detail invoice"
      className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
      <Link2Off className="h-3 w-3" aria-hidden /> Belum Terhubung
    </span>
  ) : null;

  const tuntasBadge = (inv: Invoice) => (
    <span className="mt-1 inline-flex"><SelesaiTuntasLabel info={selesaiTuntasInfo({
      work: db.work.find((w) => w.id === inv.work_record_id), invoice: inv,
      items: db.items, payments: db.payments, schedules: db.schedules, receipts: db.receipts,
    })} /></span>
  );

  const editAction = ({ inv, sum }: Row) => sum.status !== "batal" ? (
    <Link href={`/invoice/edit/${inv.id}`} aria-label={`Edit invoice ${invoiceNoLabel(inv.no)}`} title="Edit invoice"
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
      <Pencil className="h-4 w-4" /> Edit
    </Link>
  ) : (
    <span title="Aktifkan invoice dulu untuk mengedit" aria-label={`Invoice ${invoiceNoLabel(inv.no)} batal, aktifkan dulu untuk mengedit`}
      className="inline-flex min-h-[44px] shrink-0 cursor-not-allowed items-center gap-1.5 rounded-2xl border border-slate-200 px-3.5 py-2 text-sm font-bold text-slate-400 opacity-60 dark:border-slate-700 dark:text-slate-500">
      <Pencil className="h-4 w-4" /> Edit
    </span>
  );

  const invoiceCard = (row: Row, big: boolean) => {
    const { inv, sum } = row;
    return (
      <div key={inv.id} className={cx("min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70", big ? "p-6" : "p-4")}>
        <div className="flex items-start justify-between gap-3">
          <Link href={`/invoice/detail/${inv.id}`} className="min-w-0 flex-1 hover:opacity-80">
            <p className={cx("font-mono font-extrabold text-navy-700 dark:text-slate-50", big && "text-lg")}>{invoiceNoLabel(inv.no)}</p>
            <p className={cx("mt-0.5 truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{clientName(inv.client_id)}</p>
            <p className={cx("truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{formatDateId(inv.issue_date)}{inv.due_date ? ` · jatuh tempo ${formatDateId(inv.due_date)}` : ""}</p>
            {belumTerhubungBadge(inv)}{tuntasBadge(inv)}
          </Link>
          {editAction(row)}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
          <StatusBadge status={sum.status} />
          <div className="shrink-0 text-right">
            <p className={cx("whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50", big && "text-xl")}>{formatRp(sum.total)}</p>
            {sum.remaining > 0 && sum.status !== "batal" && <p className="whitespace-nowrap text-xs font-semibold text-red-600 dark:text-red-400">sisa {formatRp(sum.remaining)}</p>}
          </div>
        </div>
      </div>
    );
  };

  return (
    <Shell>
      <PageTitle title="Invoice" subtitle="Semua invoice GTG Computer beserta status pembayarannya."
        action={<Link href="/invoice/baru"><Btn><Plus className="h-4 w-4" /> Buat Invoice</Btn></Link>} />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor invoice / pelanggan…" className={`${inputCls} pl-9`} />
        </label>
        <div className="flex items-center gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} min-w-0 flex-1 sm:w-48 sm:flex-none`} aria-label="Filter status">
            <option value="">Semua status</option>
            <option value="lunas">Lunas</option><option value="dp">DP</option>
            <option value="belum_lunas">Belum Lunas</option><option value="batal">Batal</option>
          </select>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)}
            aria-label="Filter bulan terbit" title="Filter bulan terbit"
            className={`${inputCls} min-w-0 flex-1 sm:w-44 sm:flex-none`} />
          <SortMenu label="Invoice" columns={sortColumns} sort={sortPref.sort}
            onToggle={sortPref.toggle} onReset={sortPref.reset}
            notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="Invoice" />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Ringkasan daftar invoice">
        {[
          [`${ringkasan.jumlah} invoice`, ""],
          ["Total", formatRp(ringkasan.total)],
          ["Lunas", formatRp(ringkasan.lunas)],
          ["Sisa belum lunas", formatRp(ringkasan.belumLunas)],
          ...(ringkasan.belumTerhubung ? [["Belum Terhubung", `${ringkasan.belumTerhubung} invoice`]] : []),
        ].map(([label, value]) => (
          <span key={label} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {label}{value && <strong className="tabular-nums text-navy-700 dark:text-slate-50">{value}</strong>}
          </span>
        ))}
        <span className="ms-auto inline-flex flex-wrap items-center gap-2">
          {exportNotice && (
            <span role="status" className="sort-pop text-sm font-bold text-emerald-700 dark:text-emerald-300">{exportNotice}</span>
          )}
          <button type="button" onClick={eksporExcel} disabled={rows.length === 0}
            title="Unduh daftar invoice yang sedang tampil sebagai CSV untuk dibuka di Excel"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
            <Download className="h-4 w-4" aria-hidden /> Ekspor Excel
          </button>
        </span>
      </div>

      {(viewMode === "kartu" || viewMode === "kartu-besar") && (
        <Card><CardBody className={cx("grid gap-3", viewMode === "kartu" ? "md:grid-cols-2" : "lg:grid-cols-2")}>
          {rows.map((r) => invoiceCard(r, viewMode === "kartu-besar"))}
          {rows.length === 0 && <Empty text="Tidak ada invoice yang cocok." />}
        </CardBody></Card>
      )}
      {viewMode === "daftar" && (
        <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
          {rows.map((row) => {
            const { inv, sum } = row;
            return (
              <div key={inv.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
                <Link href={`/invoice/detail/${inv.id}`} className="min-w-0 flex-1 hover:opacity-80">
                  <p className="truncate font-mono font-extrabold text-navy-700 dark:text-slate-50">{invoiceNoLabel(inv.no)}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{clientName(inv.client_id)} · {formatDateId(inv.issue_date)}</p>
                  {belumTerhubungBadge(inv)}{tuntasBadge(inv)}
                </Link>
                <span className="hidden shrink-0 sm:block"><StatusBadge status={sum.status} /></span>
                <div className="shrink-0 text-right">
                  <p className="whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
                  {sum.remaining > 0 && sum.status !== "batal" && <p className="whitespace-nowrap text-xs font-semibold text-red-600 dark:text-red-400">sisa {formatRp(sum.remaining)}</p>}
                </div>
                {editAction(row)}
              </div>
            );
          })}
          {rows.length === 0 && <Empty text="Tidak ada invoice yang cocok." />}
        </CardBody></Card>
      )}
      {viewMode === "tabel" && (
        <Card><div className="overflow-x-hidden">
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:text-slate-500">
                <SortableTh column={{ ...sortColumns[0], label: "Invoice" }} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[26%]" />
                <SortableTh column={sortColumns[1]} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[18%] md:table-cell" />
                <SortableTh column={sortColumns[4]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[18%]" />
                <SortableTh column={sortColumns[5]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[20%] text-right" />
                <th className="w-[112px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((row) => {
                const { inv, sum } = row;
                return (
                  <tr key={inv.id} className="align-middle">
                    <td className="min-w-0 px-3 py-3 sm:px-4">
                      <Link href={`/invoice/detail/${inv.id}`} className="block break-words font-mono font-extrabold leading-snug text-navy-700 hover:underline dark:text-slate-50">{invoiceNoLabel(inv.no)}</Link>
                      <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{formatDateId(inv.issue_date)}<span className="md:hidden"> · {clientName(inv.client_id)}</span></span>
                      {belumTerhubungBadge(inv)}{tuntasBadge(inv)}
                    </td>
                    <td className="hidden break-words px-3 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{clientName(inv.client_id)}</td>
                    <td className="px-2 py-3 sm:px-3"><StatusBadge status={sum.status} /></td>
                    <td className="px-2 py-3 text-right tabular-nums sm:px-3">
                      <span className="block whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</span>
                      {sum.remaining > 0 && sum.status !== "batal" && <span className="block whitespace-nowrap text-xs font-semibold text-red-600 dark:text-red-400">sisa {formatRp(sum.remaining)}</span>}
                    </td>
                    <td className="px-3 py-3 sm:px-4"><div className="flex justify-end">{editAction(row)}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <Empty text="Tidak ada invoice yang cocok." />}
        </div></Card>
      )}
    </Shell>
  );
}
