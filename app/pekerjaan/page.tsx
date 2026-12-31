"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileText, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle, StatusBadge } from "../../components/ui";
import { ClientPicker } from "../../components/ClientPicker";
import { PEKERJAAN_VIEW_MODES, ViewModePicker, useViewMode } from "../../components/ViewMode";
import { useStore } from "../../lib/store";
import { clientDisplayName } from "../../lib/client";
import { effectiveFlow, JOB_TYPES, WORK_FLOW_LABEL, WORK_FLOW_OPTIONS, WORK_STATUS_OPTIONS, type WorkFlowStatus, type WorkRecord, type WorkStatus } from "../../lib/types";
import { formatDateId, formatRp, todayISO } from "../../lib/utils";

function jobTypeFromSchedule(title: string): string {
  const t = title.toLowerCase();
  if (t.includes("instal ulang")) return "Instal Ulang";
  if (t.includes("printer")) return "Servis Printer";
  if (t.includes("cctv")) return "CCTV";
  if (t.includes("jaringan")) return "Jaringan";
  if (t.includes("home service")) return "Home Service";
  if (t.includes("laptop") || t.includes("pc") || t.includes("komputer")) return "Servis Laptop/PC";
  return "Lainnya";
}

type BoardStatus = Exclude<WorkStatus, "batal">;

const COLUMNS: Array<{
  status: BoardStatus; label: string;
  head: string; pill: string; ring: string;
}> = [
  { status: "menunggu", label: "Menunggu", head: "text-amber-600 dark:text-amber-400", pill: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300", ring: "ring-amber-400/60 bg-amber-50/60 dark:bg-amber-950/20" },
  { status: "proses", label: "Proses", head: "text-sky-600 dark:text-sky-400", pill: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300", ring: "ring-sky-400/60 bg-sky-50/60 dark:bg-sky-950/20" },
  { status: "selesai", label: "Selesai", head: "text-emerald-600 dark:text-emerald-400", pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300", ring: "ring-emerald-400/60 bg-emerald-50/60 dark:bg-emerald-950/20" },
];

const PREV: Partial<Record<WorkStatus, { status: BoardStatus; label: string }>> = {
  proses: { status: "menunggu", label: "Menunggu" },
  selesai: { status: "proses", label: "Proses" },
};
const NEXT: Partial<Record<WorkStatus, { status: BoardStatus; label: string }>> = {
  menunggu: { status: "proses", label: "Mulai Proses" },
  proses: { status: "selesai", label: "Selesaikan" },
};

function PekerjaanInner() {
  const { db, schedulesError, saveWork, deleteWork, setWorkStatus, setWorkFlow, completeSchedule } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useViewMode("pekerjaan", { defaultMode: "papan", modes: PEKERJAAN_VIEW_MODES });
  // Tampilan kartu di dalam papan: "kartu" (lengkap) atau "ringkas" (pendek). Tersimpan di perangkat.
  const [boardCard, setBoardCard] = useState<"kartu" | "ringkas">("kartu");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("gtg-view-pekerjaan-papan-kartu");
      if (saved === "kartu" || saved === "ringkas") setBoardCard(saved);
    } catch { /* abaikan */ }
  }, []);
  const chooseBoardCard = (v: "kartu" | "ringkas") => {
    setBoardCard(v);
    try { localStorage.setItem("gtg-view-pekerjaan-papan-kartu", v); } catch { /* abaikan */ }
  };
  const [tab, setTab] = useState<BoardStatus>("menunggu");
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<BoardStatus | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<WorkRecord> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [notice, setNotice] = useState("");
  const [completed, setCompleted] = useState<{ workId: string; title: string } | null>(null);
  const handledSchedule = useRef<string | null>(null);

  useEffect(() => {
    if (params.get("baru") === "1") setEditing({ work_date: todayISO(), status: "selesai", job_type: JOB_TYPES[0] });
  }, [params]);

  useEffect(() => {
    const id = params.get("schedule");
    if (!id || handledSchedule.current === id) return;
    handledSchedule.current = id;
    const schedule = db.schedules.find((s) => s.id === id);
    if (!schedule) {
      setError(schedulesError || "Jadwal tidak ditemukan. Muat ulang halaman Jadwal lalu coba lagi.");
      return;
    }
    if (schedule.status === "batal") {
      setError("Jadwal ini sudah dibatalkan. Jadwalkan ulang dulu dari halaman Jadwal.");
      return;
    }
    setScheduleId(schedule.id);
    setScheduleTitle(schedule.title);
    setCompleted(null);
    const existingWork = schedule.work_record_id
      ? db.work.find((w) => w.id === schedule.work_record_id)
      : undefined;
    if (existingWork) {
      setEditing(existingWork);
      return;
    }
    setEditing({
      work_date: schedule.scheduled_date,
      client_id: schedule.client_id,
      job_type: jobTypeFromSchedule(schedule.title),
      description: schedule.description ? `${schedule.title} — ${schedule.description}` : schedule.title,
      status: "selesai",
      notes: schedule.location ? `Lokasi: ${schedule.location}` : null,
    });
  }, [params, db.schedules, db.work, schedulesError]);

  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "-");
  // Harga tidak lagi dimasukkan di kartu pekerjaan. Nilai yang tampil
  // diambil dari Invoice/RAB terhubung (itemnya dari katalog Produk &
  // Jasa). Biaya manual lama hanya tampil sebagai riwayat, tidak diubah.
  function linkedPrice(w: WorkRecord): { amount: number | null; label: string } {
    const invoice = db.invoices.find((i) => i.work_record_id === w.id);
    if (invoice) {
      const amount = db.items.filter((i) => i.invoice_id === invoice.id)
        .reduce((sum, i) => sum + i.subtotal, 0) - (invoice.discount || 0);
      return { amount: Math.max(amount, 0), label: "Invoice terhubung · katalog" };
    }
    const rab = w.rab_id ? db.rabs.find((r) => r.id === w.rab_id)
      : db.rabs.find((r) => r.work_record_id === w.id);
    if (rab) {
      const amount = db.rabItems.filter((i) => i.rab_id === rab.id)
        .reduce((sum, i) => sum + i.subtotal, 0) - (rab.discount || 0);
      return { amount: Math.max(amount, 0), label: "RAB terhubung · katalog" };
    }
    if (w.total > 0) return { amount: w.total, label: "Riwayat biaya lama" };
    return { amount: null, label: "Harga via RAB / Invoice" };
  }
  const filtered = useMemo(() => db.work.filter((w) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [w.description, w.job_type, w.device || "", clientName(w.client_id)].join(" ").toLowerCase().includes(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [db.work, db.clients, search]);

  const byStatus = useMemo(() => {
    const map: Record<WorkStatus, WorkRecord[]> = { menunggu: [], proses: [], selesai: [], batal: [] };
    filtered.forEach((w) => { (map[w.status] || map.menunggu).push(w); });
    // Antrean: yang paling lama menunggu/proses di atas; selesai: terbaru di atas.
    const asc = (a: WorkRecord, b: WorkRecord) =>
      a.work_date.localeCompare(b.work_date) || a.created_at.localeCompare(b.created_at);
    map.menunggu.sort(asc);
    map.proses.sort(asc);
    map.selesai.sort((a, b) => -asc(a, b));
    map.batal.sort((a, b) => -asc(a, b));
    return map;
  }, [filtered]);

  async function move(w: WorkRecord, status: WorkStatus) {
    if (w.status === status || movingId) return;
    setMovingId(w.id); setError("");
    const res = await setWorkStatus(w.id, status);
    setMovingId(null);
    if (!res.ok) setError(res.error || "Gagal mengubah status pekerjaan.");
    else if (status !== "batal") setTab(status);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true); setError("");
    const res = await saveWork(editing);
    if (!res.ok || !res.id) {
      setBusy(false);
      setError(res.error || "Gagal menyimpan.");
      return;
    }
    if (scheduleId) {
      const done = await completeSchedule(scheduleId, res.id);
      setBusy(false);
      if (!done.ok) {
        setEditing({ ...editing, id: res.id });
        setError(`Catatan pekerjaan tersimpan, tetapi jadwal belum berhasil ditandai selesai: ${done.error || "kesalahan tidak dikenal"}. Klik Simpan lagi untuk mencoba menandai jadwal.`);
        return;
      }
      setCompleted({ workId: res.id, title: scheduleTitle });
      setScheduleId(null);
      setScheduleTitle("");
    } else {
      setBusy(false);
    }
    if (editing.status && editing.status !== "batal") setTab(editing.status);
    setEditing(null);
    router.replace("/pekerjaan");
  }

  function closeEditing() {
    setEditing(null);
    setScheduleId(null);
    setScheduleTitle("");
    setError("");
    if (params.get("schedule") || params.get("baru")) router.replace("/pekerjaan");
  }

  const FLOW_NEXT: Partial<Record<WorkFlowStatus, Array<{ flow: WorkFlowStatus; label: string }>>> = {
    booking: [{ flow: "survey", label: "Survey" }, { flow: "rab_dibuat", label: "Buat RAB" }, { flow: "terjadwal", label: "Jadwalkan Keluar" }],
    survey: [{ flow: "rab_dibuat", label: "Buat RAB" }, { flow: "terjadwal", label: "Jadwalkan Keluar" }],
    rab_dibuat: [{ flow: "menunggu_persetujuan_rab", label: "Kirim RAB" }],
    menunggu_persetujuan_rab: [{ flow: "rab_disetujui", label: "RAB Disetujui" }],
    rab_disetujui: [{ flow: "terjadwal", label: "Jadwalkan Keluar" }],
    terjadwal: [{ flow: "berangkat", label: "Berangkat" }, { flow: "ditunda", label: "Ditunda" }],
    berangkat: [{ flow: "dikerjakan_lokasi", label: "Dikerjakan di Lokasi" }],
    dikerjakan_lokasi: [{ flow: "selesai", label: "Selesai di Lokasi" }, { flow: "barang_workshop", label: "Bawa ke Workshop" }, { flow: "kunjungan_lagi", label: "Kunjungan Lagi" }],
    barang_workshop: [{ flow: "siap_diantar", label: "Siap Diantar" }],
    siap_diantar: [{ flow: "terjadwal", label: "Jadwal Antar Kembali" }, { flow: "selesai", label: "Sudah Diantar" }],
    kunjungan_lagi: [{ flow: "terjadwal", label: "Jadwalkan Lagi" }],
    ditunda: [{ flow: "terjadwal", label: "Jadwalkan Ulang" }],
    selesai: [{ flow: "invoice_dibuat", label: "Invoice Dibuat" }],
  };
  async function moveFlow(w: WorkRecord, flow: WorkFlowStatus) {
    if (movingId) return;
    setMovingId(w.id); setError(""); setNotice(`Memproses: ${WORK_FLOW_LABEL[flow]}…`);
    const res = await setWorkFlow(w.id, flow);
    setMovingId(null);
    if (!res.ok) { setNotice(""); setError(res.error || "Gagal mengubah status alur."); }
    else setNotice(`Berhasil: “${w.description}” sekarang ${WORK_FLOW_LABEL[flow]}.`);
  }
  function flowBlock(w: WorkRecord) {
    const flow = effectiveFlow(w);
    const rab = w.rab_id ? db.rabs.find((r) => r.id === w.rab_id) : db.rabs.find((r) => r.work_record_id === w.id);
    const sched = db.schedules.filter((x) => x.work_record_id === w.id && x.status === "terjadwal")
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
    return (
      <div className="mt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={flow} />
          {rab && <Link href={`/rab/detail/${rab.id}`} className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">RAB terhubung · {rab.status}</Link>}
          {sched && <Link href="/jadwal" className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">Jadwal {formatDateId(sched.scheduled_date)}{sched.start_time ? ` ${sched.start_time.slice(0, 5)}` : ""}</Link>}
        </div>
        {(FLOW_NEXT[flow] || []).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(FLOW_NEXT[flow] || []).map((n) => (
              <button key={n.flow} type="button" disabled={!!movingId} onClick={() => void moveFlow(w, n.flow)}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-500 disabled:opacity-50">
                {movingId === w.id ? "Memproses…" : n.label}
              </button>
            ))}
            {!rab && (flow === "booking" || flow === "survey") && (
              <Link href={`/rab/baru?work=${w.id}`} className="inline-flex min-h-[44px] items-center rounded-xl border border-violet-300 px-3 py-2 text-xs font-bold text-violet-700 hover:bg-violet-50 dark:border-violet-800 dark:text-violet-300">RAB dari Kartu Ini</Link>
            )}
          </div>
        )}
      </div>
    );
  }

  function renderCard(w: WorkRecord, big = false) {
    const prev = PREV[w.status];
    const next = NEXT[w.status];
    return (
      <div key={w.id} draggable
        onDragStart={(e) => { setDragId(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.id); }}
        onDragEnd={() => { setDragId(null); setDropCol(null); }}
        className={`min-w-0 cursor-grab rounded-3xl border border-slate-200/70 bg-white ${big ? "p-6" : "p-4"} shadow-card transition duration-200 hover:border-brand/30 dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark active:cursor-grabbing ${dragId === w.id ? "opacity-50" : ""} ${movingId === w.id ? "pointer-events-none opacity-60" : ""}`}>
        <div className="min-w-0">
          <p className={`break-words font-semibold leading-snug text-slate-800 dark:text-slate-100 ${big ? "text-lg" : ""}`}>{w.description}</p>
          <p className="mt-1 break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {clientName(w.client_id)} · {w.job_type}{w.device ? ` · ${w.device}` : ""}
          </p>
          <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
            {formatDateId(w.work_date)}
          </p>
          {w.notes && <p className="mt-1 break-words text-xs text-slate-400 dark:text-slate-500">{w.notes}</p>}
          {flowBlock(w)}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
          <StatusBadge status={w.status} />
          <div className="shrink-0 text-right">
            {(() => { const price = linkedPrice(w); return (<>
              <p className="whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{price.amount == null ? "—" : formatRp(price.amount)}</p>
              <p className="whitespace-nowrap text-[11px] text-slate-400 dark:text-slate-500">{price.label}{price.label === "Riwayat biaya lama" && w.payment_method ? ` · ${w.payment_method}` : ""}</p>
            </>); })()}
          </div>
        </div>
        {w.status === "batal" && (
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={!!movingId} onClick={() => void move(w, "menunggu")}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 px-2 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
              Pulihkan ke Menunggu
            </button>
          </div>
        )}
        {(prev || next) && (
          <div className="mt-3 flex gap-2">
            {prev && (
              <button type="button" disabled={!!movingId} onClick={() => void move(w, prev.status)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 px-2 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
                <ArrowLeft className="h-3.5 w-3.5" /> {prev.label}
              </button>
            )}
            {next && (
              <button type="button" disabled={!!movingId} onClick={() => void move(w, next.status)}
                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold text-white disabled:opacity-50 ${next.status === "selesai" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-sky-600 hover:bg-sky-500"}`}>
                {next.status === "selesai" ? <Check className="h-3.5 w-3.5" /> : null} {next.label} {next.status === "proses" ? <ArrowRight className="h-3.5 w-3.5" /> : null}
              </button>
            )}
          </div>
        )}
        <div className="mt-2 flex gap-2">
          <Link href={`/invoice/baru?work=${w.id}`} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
            <FileText className="h-3.5 w-3.5" /> Buat Invoice
          </Link>
          <button type="button" onClick={() => setEditing(w)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
          <button type="button" aria-label="Hapus" onClick={() => { if (confirm("Hapus catatan pekerjaan ini?")) void deleteWork(w.id); }}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 px-2.5 py-2 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  /** Kartu ringkas di papan: pendek, judul + pelanggan + status + aksi penting tetap ada. */
  function renderCompactCard(w: WorkRecord) {
    const prev = PREV[w.status];
    const next = NEXT[w.status];
    return (
      <div key={w.id} draggable
        onDragStart={(e) => { setDragId(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.id); }}
        onDragEnd={() => { setDragId(null); setDropCol(null); }}
        className={`min-w-0 cursor-grab rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card transition duration-200 hover:border-brand/30 dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark active:cursor-grabbing ${dragId === w.id ? "opacity-50" : ""} ${movingId === w.id ? "pointer-events-none opacity-60" : ""}`}>
        <p className="line-clamp-2 break-words text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">{w.description}</p>
        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
          {clientName(w.client_id)} · {formatDateId(w.work_date)}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <StatusBadge status={w.status} />
          {(() => { const price = linkedPrice(w); return <p className="whitespace-nowrap text-sm font-extrabold text-navy-700 dark:text-slate-50" title={price.label}>{price.amount == null ? "—" : formatRp(price.amount)}</p>; })()}
        </div>
        <div className="mt-2 flex items-center gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/60">
          {prev && (
            <button type="button" disabled={!!movingId} aria-label={`Pindah ke ${prev.label}`} title={prev.label} onClick={() => void move(w, prev.status)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          {next && (
            <button type="button" disabled={!!movingId} onClick={() => void move(w, next.status)}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold text-white disabled:opacity-50 ${next.status === "selesai" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-sky-600 hover:bg-sky-500"}`}>
              {next.status === "selesai" ? <Check className="h-3.5 w-3.5" /> : null} {next.label} {next.status === "proses" ? <ArrowRight className="h-3.5 w-3.5" /> : null}
            </button>
          )}
          <Link href={`/invoice/baru?work=${w.id}`} aria-label="Buat Invoice" title="Buat Invoice"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-navy-700 text-white hover:bg-navy-600">
            <FileText className="h-4 w-4" />
          </Link>
          <button type="button" aria-label="Edit" title="Edit" onClick={() => setEditing(w)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Hapus" title="Hapus" onClick={() => { if (confirm("Hapus catatan pekerjaan ini?")) void deleteWork(w.id); }}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const allRows = [...byStatus.menunggu, ...byStatus.proses, ...byStatus.selesai, ...byStatus.batal];

  function rowActions(w: WorkRecord) {
    const prev = PREV[w.status];
    const next = NEXT[w.status];
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        {w.status === "batal" && (
          <button type="button" disabled={!!movingId} onClick={() => void move(w, "menunggu")}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
            Pulihkan
          </button>
        )}
        {prev && (
          <button type="button" disabled={!!movingId} aria-label={`Pindah ke ${prev.label}`} title={prev.label} onClick={() => void move(w, prev.status)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        {next && (
          <button type="button" disabled={!!movingId} onClick={() => void move(w, next.status)}
            className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white disabled:opacity-50 ${next.status === "selesai" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-sky-600 hover:bg-sky-500"}`}>
            {next.label}
          </button>
        )}
        <Link href={`/invoice/baru?work=${w.id}`} aria-label="Buat Invoice" title="Buat Invoice"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-navy-700 text-white hover:bg-navy-600">
          <FileText className="h-4 w-4" />
        </Link>
        <button type="button" aria-label="Edit" title="Edit" onClick={() => setEditing(w)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
          <Pencil className="h-4 w-4" />
        </button>
        <button type="button" aria-label="Hapus" title="Hapus" onClick={() => { if (confirm("Hapus catatan pekerjaan ini?")) void deleteWork(w.id); }}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <Shell>
      <PageTitle title="Pekerjaan" subtitle="Satu kartu pekerjaan: booking → RAB → jadwal keluar → lokasi / workshop → antar kembali → invoice."
        action={<Btn onClick={() => setEditing({ work_date: todayISO(), status: "menunggu", job_type: JOB_TYPES[0] })}><Plus className="h-4 w-4" /> Pekerjaan Baru</Btn>} />
      {completed && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:bg-emerald-950/40">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            Jadwal “{completed.title}” selesai dan catatan pekerjaan sudah tersimpan.
          </p>
          <span className="flex flex-wrap gap-2">
            <Link href={`/invoice/baru?work=${completed.workId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
              <FileText className="h-3.5 w-3.5" /> Buat Invoice
            </Link>
            <Link href="/jadwal"
              className="inline-flex items-center rounded-xl border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:text-emerald-200">
              Lihat Jadwal
            </Link>
          </span>
        </div>
      )}
      {!editing && error && <div className="mb-4"><ErrorBox text={error} /></div>}
      {notice && <div role="status" className="mb-4 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">{notice}</div>}
      <div className="glass sticky top-[4.25rem] z-30 mb-4 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark">
        <div className="flex items-center gap-2">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari pekerjaan, pelanggan, perangkat…" className={`${inputCls} pl-9`} />
          </label>
          <ViewModePicker mode={viewMode} onChange={setViewMode} label="Pekerjaan" modes={PEKERJAAN_VIEW_MODES} />
        </div>
        {/* Pilihan tampilan kartu papan: Kartu lengkap atau Ringkas pendek */}
        {viewMode === "papan" && (
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Tampilan papan</span>
          <div className="grid flex-1 grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800 sm:max-w-[260px]" role="tablist" aria-label="Tampilan kartu papan kerja">
            {([["kartu", "Kartu"], ["ringkas", "Ringkas"]] as const).map(([v, label]) => (
              <button key={v} type="button" role="tab" aria-selected={boardCard === v}
                onClick={() => chooseBoardCard(v)}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-2 text-sm font-bold transition ${boardCard === v ? "bg-white text-navy-700 shadow-card dark:bg-slate-900 dark:text-slate-50" : "text-slate-500 dark:text-slate-400"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        )}
        {/* Tab status khusus HP */}
        {viewMode === "papan" && (
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800 lg:hidden" role="tablist" aria-label="Status pekerjaan">
          {COLUMNS.map((c) => (
            <button key={c.status} type="button" role="tab" aria-selected={tab === c.status}
              onClick={() => setTab(c.status)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-bold transition ${tab === c.status ? "bg-white text-navy-700 shadow-card dark:bg-slate-900 dark:text-slate-50" : "text-slate-500 dark:text-slate-400"}`}>
              {c.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${c.pill}`}>{byStatus[c.status].length}</span>
            </button>
          ))}
        </div>
        )}
      </div>

      {filtered.length === 0 && <Card><Empty text="Tidak ada catatan pekerjaan yang cocok." /></Card>}

      {viewMode === "daftar" && filtered.length > 0 && (
        <div className="grid gap-2">
          {allRows.map((w) => (
            <div key={w.id} className={`flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark ${movingId === w.id ? "pointer-events-none opacity-60" : ""} ${w.status === "batal" ? "opacity-75" : ""}`}>
              <div className="min-w-[200px] flex-1">
                <p className={`break-words text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100 ${w.status === "batal" ? "line-through" : ""}`}>{w.description}</p>
                <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">
                  {clientName(w.client_id)} · {w.job_type}{w.device ? ` · ${w.device}` : ""} · {formatDateId(w.work_date)}
                </p>
              </div>
              <StatusBadge status={w.status} />
              {(() => { const price = linkedPrice(w); return <p className="whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50" title={price.label}>{price.amount == null ? "—" : formatRp(price.amount)}</p>; })()}
              {rowActions(w)}
            </div>
          ))}
        </div>
      )}

      {viewMode === "tabel" && filtered.length > 0 && (
        <div className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark">
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:border-slate-700 dark:text-slate-500">
                <th className="px-4 py-3">Pekerjaan</th>
                <th className="hidden w-[18%] px-4 py-3 md:table-cell">Pelanggan</th>
                <th className="hidden w-[13%] px-4 py-3 lg:table-cell">Tanggal</th>
                <th className="w-[18%] px-4 py-3 sm:w-[14%]">Status</th>
                <th className="w-[22%] px-4 py-3 text-right sm:w-[15%]">Harga RAB/Invoice</th>
                <th className="w-[30%] px-4 py-3 text-right sm:w-[24%]">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {allRows.map((w) => (
                <tr key={w.id} className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${movingId === w.id ? "opacity-60" : ""} ${w.status === "batal" ? "opacity-75" : ""}`}>
                  <td className="min-w-0 px-4 py-3">
                    <p className={`break-words font-semibold leading-snug text-slate-800 dark:text-slate-100 ${w.status === "batal" ? "line-through" : ""}`}>{w.description}</p>
                    <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">
                      <span className="md:hidden">{clientName(w.client_id)} · </span>{w.job_type}{w.device ? ` · ${w.device}` : ""}<span className="lg:hidden"> · {formatDateId(w.work_date)}</span>
                    </p>
                  </td>
                  <td className="hidden break-words px-4 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{clientName(w.client_id)}</td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300 lg:table-cell">{formatDateId(w.work_date)}</td>
                  <td className="px-4 py-3"><StatusBadge status={w.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold text-navy-700 dark:text-slate-50">{(() => { const price = linkedPrice(w); return <span title={price.label}>{price.amount == null ? "—" : formatRp(price.amount)}</span>; })()}</td>
                  <td className="px-4 py-3"><div className="flex justify-end">{rowActions(w)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewMode === "kartu-besar" && filtered.length > 0 && (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {allRows.map((w) => renderCard(w, true))}
        </div>
      )}

      {viewMode === "papan" && (<>
      {/* Papan tiga kolom (desktop) / satu kolom tab terpilih (HP) */}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {COLUMNS.map((c) => {
          const rows = byStatus[c.status];
          const total = rows.reduce((s, w) => s + (linkedPrice(w).amount || 0), 0);
          return (
            <section key={c.status} aria-label={`Kolom ${c.label}`}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDropCol(c.status); }}
              onDragLeave={() => setDropCol((v) => (v === c.status ? null : v))}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain") || dragId;
                const w = db.work.find((x) => x.id === id);
                setDragId(null); setDropCol(null);
                if (w) void move(w, c.status);
              }}
              className={`${tab === c.status ? "block" : "hidden"} min-w-0 rounded-3xl border border-slate-200/80 bg-slate-50/70 p-3 transition dark:border-slate-800 dark:bg-slate-900/50 lg:block ${dropCol === c.status && dragId ? `ring-2 ring-inset ${c.ring}` : ""}`}>
              <div className="flex items-center justify-between gap-2 px-1 pb-3">
                <h2 className={`flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide ${c.head}`}>
                  {c.label}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold normal-case tracking-normal ${c.pill}`}>{rows.length}</span>
                </h2>
                <button type="button" aria-label={`Tambah pekerjaan ${c.label}`}
                  onClick={() => setEditing({ work_date: todayISO(), status: c.status, job_type: JOB_TYPES[0] })}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className={`grid min-h-[120px] content-start ${boardCard === "ringkas" ? "gap-2" : "gap-3"}`}>
                {rows.map((w) => boardCard === "ringkas" ? renderCompactCard(w) : renderCard(w))}
                {rows.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
                    Tidak ada pekerjaan {c.label.toLowerCase()}.
                  </p>
                )}
              </div>
              {rows.length > 0 && (
                <p className="px-1 pt-3 text-right text-xs font-semibold text-slate-400 dark:text-slate-500">
                  Total RAB/Invoice {formatRp(total)}
                </p>
              )}
            </section>
          );
        })}
      </div>

      {/* Batal: di luar papan, tetap bisa dipulihkan */}
      {byStatus.batal.length > 0 && (
        <section aria-label="Pekerjaan batal" className="mt-5 rounded-3xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
          <h2 className="flex items-center gap-2 px-1 pb-3 text-sm font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Batal
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-extrabold normal-case tracking-normal text-slate-600 dark:bg-slate-800 dark:text-slate-300">{byStatus.batal.length}</span>
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {byStatus.batal.map((w) => (
              <div key={w.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-white p-4 opacity-75 dark:border-slate-800 dark:bg-slate-900">
                <p className="break-words font-semibold leading-snug text-slate-600 line-through dark:text-slate-300">{w.description}</p>
                <p className="mt-1 break-words text-xs text-slate-400 dark:text-slate-500">
                  {clientName(w.client_id)} · {w.job_type} · {formatDateId(w.work_date)}
                </p>
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled={!!movingId} onClick={() => void move(w, "menunggu")}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
                    Pulihkan ke Menunggu
                  </button>
                  <button type="button" onClick={() => setEditing(w)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button type="button" aria-label="Hapus" onClick={() => { if (confirm("Hapus catatan pekerjaan ini?")) void deleteWork(w.id); }}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 px-2.5 py-2 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      </>)}

      {editing && (
        <Modal title={scheduleId ? "Selesaikan Jadwal" : editing.id ? "Edit Pekerjaan" : "Pekerjaan Baru"} onClose={closeEditing}>
          <form onSubmit={submit} className="space-y-4">
            {scheduleId && (
              <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                Formulir terisi dari jadwal “{scheduleTitle}”. Setelah catatan disimpan, jadwal otomatis berstatus selesai dan terhubung ke catatan ini.
              </p>
            )}
            <ClientPicker value={editing.client_id || ""}
              onChange={(id) => setEditing((prev) => (prev ? { ...prev, client_id: id || null } : prev))} />
            <Field label="Deskripsi pekerjaan">
              <textarea required rows={3} value={editing.description || ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className={inputCls} placeholder="Apa yang dikerjakan?" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Jenis pekerjaan">
                <select value={editing.job_type || JOB_TYPES[0]} onChange={(e) => setEditing({ ...editing, job_type: e.target.value })} className={inputCls}>
                  {JOB_TYPES.map((j) => <option key={j}>{j}</option>)}
                </select>
              </Field>
              <Field label="Perangkat" optional>
                <input value={editing.device || ""} onChange={(e) => setEditing({ ...editing, device: e.target.value || null })} placeholder="cth. Laptop ASUS" className={inputCls} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal">
                <input type="date" required value={editing.work_date || todayISO()} onChange={(e) => setEditing({ ...editing, work_date: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Status">
                <select value={editing.status || "menunggu"} onChange={(e) => setEditing({ ...editing, status: e.target.value as WorkStatus })} className={inputCls}>
                  {WORK_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Status alur workflow">
                <select value={editing.flow_status || "booking"} onChange={(e) => setEditing({ ...editing, flow_status: e.target.value as WorkFlowStatus })} className={inputCls}>
                  {WORK_FLOW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="RAB terhubung" optional>
                <select value={editing.rab_id || ""} onChange={(e) => setEditing({ ...editing, rab_id: e.target.value || null })} className={inputCls}>
                  <option value="">Belum ada RAB</option>
                  {db.rabs.map((r) => <option key={r.id} value={r.id}>{r.title} · {r.status}</option>)}
                </select>
              </Field>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Selama RAB belum disetujui, pekerjaan belum dijadwalkan keluar. Barang dibawa workshop: pilih Barang di Workshop, lalu Siap Diantar dan jadwal antar kembali dari menu Jadwal.</p>
            <div className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">
              <p className="font-bold">Harga dari Produk &amp; Jasa</p>
              <p className="mt-1">Biaya jasa, sparepart, dan metode pembayaran tidak dimasukkan di kartu pekerjaan/jadwal. Buat RAB atau Invoice dari kartu ini, lalu pilih item dari katalog Produk &amp; Jasa; pembayaran dicatat di Invoice.</p>
              {editing.id && (editing.total || 0) > 0 && (
                <p className="mt-2 text-xs font-semibold">Riwayat biaya lama tetap disimpan, tidak diubah: jasa {formatRp(editing.service_fee || 0)} + sparepart {formatRp(editing.parts_cost || 0)} = {formatRp(editing.total || 0)}{editing.payment_method ? ` · ${editing.payment_method}` : ""}.</p>
              )}
            </div>
            <Field label="Catatan" optional>
              <input value={editing.notes || ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value || null })} className={inputCls} placeholder="Catatan tambahan" />
            </Field>
            <ErrorBox text={error} />
            <FormActions>
              <Btn type="submit" variant="navy" disabled={busy} className="flex-1">{busy ? "Menyimpan…" : scheduleId ? "Simpan & Selesaikan Jadwal" : "Simpan Pekerjaan"}</Btn>
              <Btn variant="outline" onClick={closeEditing}>Batal</Btn>
            </FormActions>
          </form>
        </Modal>
      )}
    </Shell>
  );
}

export default function PekerjaanPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><PekerjaanInner /></Suspense>;
}
