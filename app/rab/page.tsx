"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, PageTitle, StatusBadge, inputCls } from "../../components/ui";
import { ViewModePicker, useViewMode } from "../../components/ViewMode";
import { SortMenu, SortableTh, useSortPreference } from "../../components/SortControls";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";
import { rabSummary, useStore } from "../../lib/store";
import { clientDisplayName } from "../../lib/client";
import type { RabDocument } from "../../lib/types";
import { cx, formatDateId, formatRp, rabNoLabel } from "../../lib/utils";

type Row = { rab: RabDocument; sum: ReturnType<typeof rabSummary> };

export default function RabPage() {
  const { db, rabsError } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useViewMode("rab");
  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "-");
  const sortColumns: SortColumn<Row>[] = [
    { key: "nomor", label: "Nomor RAB", kind: "angka", value: ({ rab }) => rab.no },
    { key: "perihal", label: "Perihal", value: ({ rab }) => rab.title },
    { key: "pelanggan", label: "Pelanggan", value: ({ rab }) => clientName(rab.client_id) === "-" ? null : clientName(rab.client_id) },
    { key: "tanggal", label: "Tanggal Terbit", kind: "tanggal", value: ({ rab }) => rab.issue_date },
    { key: "berlaku", label: "Berlaku Sampai", kind: "tanggal", value: ({ rab }) => rab.valid_until },
    { key: "status", label: "Status", ascLabel: "Draft dulu", descLabel: "Batal dulu", value: ({ rab }) => statusRank(["draft", "terkirim", "disetujui", "batal"], rab.status) },
    { key: "total", label: "Total", kind: "angka", alignRight: true, value: ({ sum }) => sum.total },
  ];
  const sortPref = useSortPreference("rab", sortColumns);
  const filteredRows = useMemo<Row[]>(() => db.rabs
    .map((rab) => ({ rab, sum: rabSummary(db, rab) }))
    .filter(({ rab }) => {
      if (status && rab.status !== status) return false;
      const q = search.trim().toLowerCase();
      return !q || [rabNoLabel(rab.no), String(rab.no), rab.title, clientName(rab.client_id)].join(" ").toLowerCase().includes(q);
    }), [db, search, status]);
  const rows = useMemo(() => sortRows(filteredRows, sortColumns, sortPref.sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredRows, sortPref.sort]);

  const editAction = (rab: RabDocument) => (
    <Link href={`/rab/edit/${rab.id}`} aria-label={`Edit RAB ${rabNoLabel(rab.no)}`} title="Edit RAB"
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
      <Pencil className="h-4 w-4" /> Edit
    </Link>
  );

  const rabCard = ({ rab, sum }: Row, big: boolean) => (
    <div key={rab.id} className={cx("min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70", big ? "p-6" : "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/rab/detail/${rab.id}`} className="min-w-0 flex-1 hover:opacity-80">
          <p className={cx("font-mono font-extrabold text-navy-700 dark:text-slate-50", big && "text-lg")}>{rabNoLabel(rab.no)}</p>
          <p className={cx("mt-0.5 truncate font-semibold text-slate-700 dark:text-slate-200", big ? "text-base" : "text-sm")}>{rab.title}</p>
          <p className={cx("truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>{clientName(rab.client_id)}</p>
          <p className={cx("truncate text-slate-500 dark:text-slate-400", big ? "text-sm" : "text-xs")}>
            {formatDateId(rab.issue_date)}{rab.valid_until ? ` · berlaku s.d. ${formatDateId(rab.valid_until)}` : ""}
            {rab.invoice_id ? " · sudah jadi invoice" : ""}
          </p>
        </Link>
        {editAction(rab)}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
        <StatusBadge status={rab.status} />
        <p className={cx("shrink-0 whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50", big && "text-xl")}>{formatRp(sum.total)}</p>
      </div>
    </div>
  );

  const emptyText = rabsError ? "RAB belum bisa dimuat. Jalankan SQL RAB dulu, lalu muat ulang." : "Belum ada RAB. Buat RAB pertama untuk penawaran pelanggan.";

  return (
    <Shell>
      <PageTitle title="RAB" subtitle="Rencana Anggaran Biaya — penawaran harga untuk pelanggan sebelum pekerjaan dimulai."
        action={<Link href="/rab/baru"><Btn><Plus className="h-4 w-4" /> Buat RAB</Btn></Link>} />
      {rabsError && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {rabsError}
        </p>
      )}
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor RAB / perihal / pelanggan…" className={`${inputCls} pl-9`} />
        </label>
        <div className="flex items-center gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} min-w-0 flex-1 sm:w-48 sm:flex-none`} aria-label="Filter status">
            <option value="">Semua status</option>
            <option value="draft">Draft</option><option value="terkirim">Terkirim</option>
            <option value="disetujui">Disetujui</option><option value="batal">Batal</option>
          </select>
          <SortMenu label="RAB" columns={sortColumns} sort={sortPref.sort}
            onToggle={sortPref.toggle} onReset={sortPref.reset}
            notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="RAB" />
        </div>
      </div>

      {(viewMode === "kartu" || viewMode === "kartu-besar") && (
        <Card><CardBody className={cx("grid gap-3", viewMode === "kartu" ? "md:grid-cols-2" : "lg:grid-cols-2")}>
          {rows.map((r) => rabCard(r, viewMode === "kartu-besar"))}
          {rows.length === 0 && <Empty text={emptyText} />}
        </CardBody></Card>
      )}
      {viewMode === "daftar" && (
        <Card><CardBody className="divide-y divide-slate-100 !p-0 dark:divide-slate-800">
          {rows.map(({ rab, sum }) => (
            <div key={rab.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
              <Link href={`/rab/detail/${rab.id}`} className="min-w-0 flex-1 hover:opacity-80">
                <p className="truncate font-mono font-extrabold text-navy-700 dark:text-slate-50">{rabNoLabel(rab.no)} <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">· {rab.title}</span></p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{clientName(rab.client_id)} · {formatDateId(rab.issue_date)}</p>
              </Link>
              <span className="hidden shrink-0 sm:block"><StatusBadge status={rab.status} /></span>
              <p className="shrink-0 whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50">{formatRp(sum.total)}</p>
              {editAction(rab)}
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
                <SortableTh column={{ ...sortColumns[0], label: "RAB" }} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[30%]" />
                <SortableTh column={sortColumns[2]} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[18%] md:table-cell" />
                <SortableTh column={sortColumns[5]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[18%]" />
                <SortableTh column={sortColumns[6]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[20%] text-right" />
                <th className="w-[112px] px-3 py-3 text-right font-extrabold sm:px-4">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(({ rab, sum }) => (
                <tr key={rab.id} className="align-middle">
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <Link href={`/rab/detail/${rab.id}`} className="block break-words font-mono font-extrabold leading-snug text-navy-700 hover:underline dark:text-slate-50">{rabNoLabel(rab.no)}</Link>
                    <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{rab.title}<span className="md:hidden"> · {clientName(rab.client_id)}</span></span>
                  </td>
                  <td className="hidden break-words px-3 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{clientName(rab.client_id)}</td>
                  <td className="px-2 py-3 sm:px-3"><StatusBadge status={rab.status} /></td>
                  <td className="whitespace-nowrap px-2 py-3 text-right font-extrabold tabular-nums text-navy-700 dark:text-slate-50 sm:px-3">{formatRp(sum.total)}</td>
                  <td className="px-3 py-3 sm:px-4"><div className="flex justify-end">{editAction(rab)}</div></td>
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
