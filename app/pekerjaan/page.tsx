"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, ErrorBox, Field, inputCls, Modal, PageTitle, StatusBadge } from "../../components/ui";
import { ClientPicker } from "../../components/ClientPicker";
import { useStore } from "../../lib/store";
import { JOB_TYPES, PAYMENT_METHODS, type WorkRecord, type WorkStatus } from "../../lib/types";
import { addDaysISO, formatDateId, formatRp, parseNum, todayISO } from "../../lib/utils";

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

function PekerjaanInner() {
  const { db, schedulesError, saveWork, deleteWork, completeSchedule } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<Partial<WorkRecord> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleTitle, setScheduleTitle] = useState("");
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

  const clientName = (id: string | null) => db.clients.find((c) => c.id === id)?.name || "-";
  const filtered = useMemo(() => db.work.filter((w) => {
    if (statusFilter && w.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [w.description, w.job_type, w.device || "", clientName(w.client_id)].join(" ").toLowerCase().includes(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [db.work, db.clients, search, statusFilter]);

  const groups = useMemo(() => {
    const map = new Map<string, WorkRecord[]>();
    [...filtered].sort((a, b) => b.work_date.localeCompare(a.work_date)).forEach((w) => {
      map.set(w.work_date, [...(map.get(w.work_date) || []), w]);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const groupLabel = (date: string) =>
    date === todayISO() ? "Hari Ini" : date === addDaysISO(todayISO(), -1) ? "Kemarin" : formatDateId(date);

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
        // Catatan sudah tersimpan; simpan id-nya agar percobaan ulang
        // memperbarui catatan yang sama, bukan membuat duplikat.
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

  return (
    <Shell>
      <PageTitle title="Catatan Pekerjaan" subtitle="Pekerjaan harian GTG Computer, dikelompokkan per hari."
        action={<Btn onClick={() => setEditing({ work_date: todayISO(), status: "selesai", job_type: JOB_TYPES[0] })}><Plus className="h-4 w-4" /> Catat Pekerjaan</Btn>} />
      {completed && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            Jadwal “{completed.title}” selesai dan catatan pekerjaan sudah tersimpan.
          </p>
          <span className="flex flex-wrap gap-2">
            <Link href={`/invoice/baru?work=${completed.workId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
              <FileText className="h-3.5 w-3.5" /> Buat Invoice
            </Link>
            <Link href="/jadwal"
              className="inline-flex items-center rounded-xl border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100">
              Lihat Jadwal
            </Link>
          </span>
        </div>
      )}
      {!editing && error && <div className="mb-4"><ErrorBox text={error} /></div>}
      <div className="glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari pekerjaan, pelanggan, perangkat…" className={`${inputCls} pl-9`} />
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} sm:w-48`} aria-label="Filter status">
          <option value="">Semua status</option>
          <option value="selesai">Selesai</option>
          <option value="proses">Proses</option>
          <option value="menunggu">Menunggu</option>
        </select>
      </div>

      {groups.length === 0 && <Card><Empty text="Tidak ada catatan pekerjaan yang cocok." /></Card>}
      <div className="space-y-5">
        {groups.map(([date, rows]) => (
          <Card key={date}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-slate-100 dark:border-slate-800 px-4 py-3 sm:px-5">
              <h2 className="font-extrabold text-navy-700 dark:text-slate-50">{groupLabel(date)}</h2>
              <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">{formatDateId(date)} · {rows.length} pekerjaan · {formatRp(rows.reduce((s, w) => s + w.total, 0))}</span>
            </div>
            <CardBody className="grid gap-3 md:grid-cols-2">
              {rows.map((w) => (
                <div key={w.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
                  <div className="min-w-0">
                    <p className="break-words font-semibold leading-snug text-slate-800 dark:text-slate-100">{w.description}</p>
                    <p className="mt-1 break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {clientName(w.client_id)} · {w.job_type}{w.device ? ` · ${w.device}` : ""}
                      {w.payment_method ? ` · ${w.payment_method}` : ""}
                    </p>
                    {w.notes && <p className="mt-1 break-words text-xs text-slate-400 dark:text-slate-500">{w.notes}</p>}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                    <StatusBadge status={w.status} />
                    <div className="shrink-0 text-right">
                      <p className="whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{formatRp(w.total)}</p>
                      <p className="whitespace-nowrap text-[11px] text-slate-400 dark:text-slate-500">jasa {formatRp(w.service_fee)} + part {formatRp(w.parts_cost)}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Link href={`/invoice/baru?work=${w.id}`} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600 sm:flex-none sm:px-4">
                      <FileText className="h-3.5 w-3.5" /> Buat Invoice
                    </Link>
                    <button type="button" onClick={() => setEditing(w)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button type="button" aria-label="Hapus" onClick={() => { if (confirm("Hapus catatan pekerjaan ini?")) void deleteWork(w.id); }}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 dark:border-red-900 px-2.5 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>
        ))}
      </div>

      {editing && (
        <Modal title={scheduleId ? "Selesaikan Jadwal" : editing.id ? "Edit Pekerjaan" : "Catat Pekerjaan"} onClose={closeEditing}>
          <form onSubmit={submit} className="space-y-4">
            {scheduleId && (
              <p className="rounded-xl bg-sky-50 dark:bg-sky-950/40 px-4 py-3 text-sm font-semibold text-sky-800 dark:text-sky-200">
                Formulir terisi dari jadwal “{scheduleTitle}”. Setelah catatan disimpan, jadwal otomatis berstatus selesai dan terhubung ke catatan ini.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal">
                <input type="date" required value={editing.work_date || todayISO()} onChange={(e) => setEditing({ ...editing, work_date: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Status">
                <select value={editing.status || "selesai"} onChange={(e) => setEditing({ ...editing, status: e.target.value as WorkStatus })} className={inputCls}>
                  <option value="selesai">Selesai</option><option value="proses">Proses</option><option value="menunggu">Menunggu</option>
                </select>
              </Field>
            </div>
            <ClientPicker value={editing.client_id || ""}
              onChange={(id) => setEditing((prev) => (prev ? { ...prev, client_id: id || null } : prev))} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jenis pekerjaan">
                <select value={editing.job_type || JOB_TYPES[0]} onChange={(e) => setEditing({ ...editing, job_type: e.target.value })} className={inputCls}>
                  {JOB_TYPES.map((j) => <option key={j}>{j}</option>)}
                </select>
              </Field>
              <Field label="Perangkat (opsional)">
                <input value={editing.device || ""} onChange={(e) => setEditing({ ...editing, device: e.target.value || null })} placeholder="cth. Laptop ASUS" className={inputCls} />
              </Field>
            </div>
            <Field label="Deskripsi pekerjaan">
              <textarea required rows={3} value={editing.description || ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className={inputCls} placeholder="Apa yang dikerjakan?" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Biaya jasa (Rp)">
                <input inputMode="numeric" value={editing.service_fee ?? ""} onChange={(e) => setEditing({ ...editing, service_fee: parseNum(e.target.value) })} className={inputCls} placeholder="0" />
              </Field>
              <Field label="Biaya sparepart (Rp)">
                <input inputMode="numeric" value={editing.parts_cost ?? ""} onChange={(e) => setEditing({ ...editing, parts_cost: parseNum(e.target.value) })} className={inputCls} placeholder="0" />
              </Field>
            </div>
            <p className="text-sm font-bold text-navy-700 dark:text-slate-50">Total: {formatRp((editing.service_fee || 0) + (editing.parts_cost || 0))}</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Metode pembayaran">
                <select value={editing.payment_method || ""} onChange={(e) => setEditing({ ...editing, payment_method: e.target.value || null })} className={inputCls}>
                  <option value="">Belum dibayar</option>
                  {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Catatan (opsional)">
                <input value={editing.notes || ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value || null })} className={inputCls} />
              </Field>
            </div>
            <ErrorBox text={error} />
            <div className="flex gap-2">
              <Btn type="submit" variant="navy" disabled={busy} className="flex-1 py-3">{busy ? "Menyimpan…" : scheduleId ? "Simpan & Selesaikan Jadwal" : "Simpan"}</Btn>
              <Btn variant="outline" onClick={closeEditing}>Batal</Btn>
            </div>
          </form>
        </Modal>
      )}
    </Shell>
  );
}

export default function PekerjaanPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><PekerjaanInner /></Suspense>;
}
