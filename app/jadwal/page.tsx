"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle, Ban, CalendarClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  Clock3, Copy, MapPin, MessageCircle, MoreVertical, Pencil, Plus, RotateCcw, User, X,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { ScheduleForm } from "../../components/ScheduleForm";
import { Btn, Card, Empty, ErrorBox, PageTitle, StatusBadge } from "../../components/ui";
import { useStore } from "../../lib/store";
import { clientCompanyName, clientDisplayName } from "../../lib/client";
import { scheduleWaText, waHref as buildWaHref } from "../../lib/whatsapp-template";
import { SCHEDULE_KIND_LABEL, WORK_FLOW_LABEL, effectiveFlow, type Schedule, type WorkFlowStatus } from "../../lib/types";
import {
  addDaysISO, cx, dayNameId, formatDateId, formatDateLongId, formatDurationMinutes, todayISO, waNumber,
} from "../../lib/utils";

const SQL_JADWAL = `create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  description text,
  scheduled_date date not null,
  start_time time,
  duration_minutes integer,
  location text,
  status text not null default 'terjadwal'
    check (status in ('terjadwal', 'selesai', 'batal')),
  work_record_id uuid references public.work_records(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists schedules_scheduled_date_idx
  on public.schedules(scheduled_date);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_schedules_updated on public.schedules;
create trigger trg_schedules_updated
  before update on public.schedules
  for each row execute function public.set_updated_at();

alter table public.schedules enable row level security;
drop policy if exists "gtg_kerja_schedules_all" on public.schedules;
create policy "gtg_kerja_schedules_all" on public.schedules
  for all to authenticated using (true) with check (true);`;

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const HARI_SINGKAT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function sortSchedules(list: Schedule[]): Schedule[] {
  return [...list].sort((a, b) =>
    a.scheduled_date.localeCompare(b.scheduled_date) ||
    (a.start_time || "").localeCompare(b.start_time || "") ||
    a.title.localeCompare(b.title));
}

function JadwalInner() {
  const { db, schedulesError, setScheduleStatus, setWorkFlow, saveWork } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const next7End = addDaysISO(today, 7);

  const paramDate = params.get("tanggal");
  const [selectedDate, setSelectedDate] = useState<string | null>(
    paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : null);
  const [showCancelled, setShowCancelled] = useState(false);
  const [editing, setEditing] = useState<Partial<Schedule> | null>(null);
  const [reactivate, setReactivate] = useState(false);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [copied, setCopied] = useState(false);
  const [openMenuId, setOpenMenuId] = useState("");
  const [cardNotice, setCardNotice] = useState<Record<string, { ok: boolean; text: string }>>({});
  const openedNew = useRef(false);

  const initialCursor = selectedDate || today;
  const [cursor, setCursor] = useState(() => {
    const d = new Date(initialCursor + "T00:00:00");
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  useEffect(() => {
    if (params.get("baru") === "1" && !openedNew.current && !schedulesError) {
      openedNew.current = true;
      setReactivate(false);
      setEditing({ scheduled_date: tomorrow, duration_minutes: 60, status: "terjadwal" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, schedulesError]);

  const clientOf = (id: string | null) => db.clients.find((c) => c.id === id);
  const sorted = useMemo(() => sortSchedules(db.schedules), [db.schedules]);
  const active = sorted.filter((s) => s.status === "terjadwal");
  const overdue = active.filter((s) => s.scheduled_date < today);
  const countToday = active.filter((s) => s.scheduled_date === today).length;
  const countTomorrow = active.filter((s) => s.scheduled_date === tomorrow).length;
  const countNext7 = active.filter((s) => s.scheduled_date > today && s.scheduled_date <= next7End).length;

  const summary = [
    { label: "Jadwal Hari Ini", value: countToday, sub: formatDateLongId(today), icon: CalendarDays, grad: "from-navy-700 to-brand" },
    { label: "Besok", value: countTomorrow, sub: formatDateLongId(tomorrow), icon: CalendarClock, grad: "from-brand to-sky2" },
    { label: "7 Hari Ke Depan", value: countNext7, sub: `besok s.d. ${formatDateId(next7End)}`, icon: CalendarDays, grad: "from-sky2 to-brand" },
    {
      label: "Terlewat", value: overdue.length,
      sub: overdue.length ? "perlu dijadwalkan ulang" : "tidak ada yang terlewat",
      icon: AlertTriangle, grad: overdue.length ? "from-red-600 to-orange-500" : "from-slate-400 to-slate-500",
    },
  ];

  type Section = { key: string; title: string; subtitle?: string; rows: Schedule[]; tone?: "red" | "muted" };
  const sections = useMemo<Section[]>(() => {
    if (selectedDate) {
      const rows = sorted.filter((s) => s.scheduled_date === selectedDate && (showCancelled || s.status !== "batal"));
      return [{ key: selectedDate, title: formatDateLongId(selectedDate), subtitle: "Hasil saringan kalender", rows }];
    }
    const visible = sorted.filter((s) => s.status !== "batal");
    const result: Section[] = [];
    if (overdue.length) {
      result.push({ key: "terlewat", title: "Terlewat", subtitle: "Sudah lewat tanggal, masih berstatus terjadwal", rows: overdue, tone: "red" });
    }
    result.push({
      key: "hari-ini", title: "Hari Ini", subtitle: formatDateLongId(today),
      rows: visible.filter((s) => s.scheduled_date === today),
    });
    result.push({
      key: "besok", title: "Besok", subtitle: formatDateLongId(tomorrow),
      rows: visible.filter((s) => s.scheduled_date === tomorrow),
    });
    const byDate = new Map<string, Schedule[]>();
    visible
      .filter((s) => s.scheduled_date > tomorrow && s.scheduled_date <= next7End)
      .forEach((s) => byDate.set(s.scheduled_date, [...(byDate.get(s.scheduled_date) || []), s]));
    Array.from(byDate.entries()).forEach(([date, rows]) => {
      result.push({ key: date, title: dayNameId(date), subtitle: formatDateId(date), rows });
    });
    const after = visible.filter((s) => s.scheduled_date > next7End);
    if (after.length) {
      result.push({ key: "setelahnya", title: "Setelahnya", subtitle: `Setelah ${formatDateId(next7End)}`, rows: after });
    }
    if (showCancelled) {
      const cancelled = sorted.filter((s) => s.status === "batal");
      if (cancelled.length) result.push({ key: "batal", title: "Dibatalkan", subtitle: "Jadwal yang dibatalkan", rows: cancelled, tone: "muted" });
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, selectedDate, showCancelled, today, tomorrow, next7End]);

  const dotsByDate = useMemo(() => {
    const map = new Map<string, string[]>();
    sorted.forEach((s) => {
      const color = s.status === "batal" ? "bg-slate-300"
        : s.status === "selesai" ? "bg-emerald-500"
        : s.scheduled_date < today ? "bg-red-500" : "bg-brand";
      const list = map.get(s.scheduled_date) || [];
      if (list.length < 3) map.set(s.scheduled_date, [...list, color]);
    });
    return map;
  }, [sorted, today]);

  const calendarCells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const offset = (first.getDay() + 6) % 7; // Senin sebagai awal minggu
    const days = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const total = Math.ceil((offset + days) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const day = i - offset + 1;
      if (day < 1 || day > days) return null;
      const p = (n: number) => String(n).padStart(2, "0");
      return { day, iso: `${cursor.year}-${p(cursor.month + 1)}-${p(day)}` };
    });
  }, [cursor]);

  function moveMonth(delta: number) {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function openNew(date = tomorrow) {
    setReactivate(false);
    setEditing({ scheduled_date: date, duration_minutes: 60, status: "terjadwal" });
  }
  function openEdit(s: Schedule) {
    setReactivate(false);
    setEditing(s);
  }
  function openReschedule(s: Schedule) {
    setReactivate(s.status === "batal");
    setEditing({ ...s, scheduled_date: s.scheduled_date < today ? tomorrow : s.scheduled_date });
  }


  // --- Update status satu tombol tahap berikutnya (Tahap 10) ---
  // Kartu Jadwal mengikuti status alur kartu Pekerjaan terhubung.
  // Satu tombol biru besar = tahap berikutnya; cabang workshop hanya
  // muncul saat Dikerjakan; Edit/WhatsApp/Tunda/Batalkan di titik tiga.
  const FLOW_STEPS = ["Terjadwal", "Berangkat", "Dikerjakan", "Selesai"];
  function flowStepIndex(s: Schedule): number {
    if (s.status === "selesai") return 3;
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    if (!work) return 0;
    const flow = effectiveFlow(work);
    if (flow === "selesai" || flow === "invoice_dibuat") return 3;
    if (flow === "berangkat") return 1;
    if (flow === "dikerjakan_lokasi" || flow === "barang_workshop" || flow === "siap_diantar") return 2;
    return 0;
  }
  function currentStatusLabel(s: Schedule): string {
    if (s.status === "batal") return "Dibatalkan";
    if (s.status === "selesai") return "Selesai";
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    if (!work) return "Terjadwal Keluar";
    return WORK_FLOW_LABEL[effectiveFlow(work)] || "Terjadwal Keluar";
  }
  function notice(id: string, ok: boolean, text: string) {
    setCardNotice((prev) => ({ ...prev, [id]: { ok, text } }));
  }
  async function moveStage(s: Schedule, flow: WorkFlowStatus, doneText: string) {
    if (busyId) return;
    setBusyId(s.id); setActionError(""); setOpenMenuId("");
    notice(s.id, true, "Memproses…");
    let workId = s.work_record_id;
    if (!workId) {
      // Jadwal belum punya kartu pekerjaan: buat kartunya dulu dari
      // jadwal ini, lalu hubungkan, supaya status alur tercatat.
      const created = await saveWork({
        description: s.title, client_id: s.client_id, work_date: s.scheduled_date,
        job_type: "Home Service", notes: s.location ? `Lokasi: ${s.location}` : null,
        status: "proses", flow_status: flow,
      });
      if (!created.ok || !created.id) {
        setBusyId("");
        notice(s.id, false, `Gagal: ${created.error || "kartu pekerjaan tidak bisa dibuat."}`);
        return;
      }
      workId = created.id;
      const linked = await setScheduleStatus(s.id, s.status, workId);
      if (!linked.ok) {
        setBusyId("");
        notice(s.id, false, `Gagal menghubungkan kartu pekerjaan: ${linked.error || "kesalahan tidak dikenal."}`);
        return;
      }
    } else {
      const res = await setWorkFlow(workId, flow);
      if (!res.ok) {
        setBusyId("");
        notice(s.id, false, `Gagal: ${res.error || "status alur tidak bisa diubah."}`);
        return;
      }
    }
    if (flow === "selesai") {
      const done = await setScheduleStatus(s.id, "selesai", workId);
      if (!done.ok) {
        setBusyId("");
        notice(s.id, false, `Pekerjaan selesai, tetapi jadwal belum tertandai selesai: ${done.error || "kesalahan tidak dikenal."}`);
        return;
      }
    }
    setBusyId("");
    notice(s.id, true, doneText);
  }
  function primaryAction(s: Schedule): { label: string; run: () => void } | null {
    if (s.status === "batal") return null;
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    const flow = work ? effectiveFlow(work) : null;
    const antar = (s.kind || "keluar") === "antar_kembali";
    if (s.status === "selesai" || flow === "selesai" || flow === "invoice_dibuat") {
      if (s.work_record_id) return { label: "Buat Invoice", run: () => router.push(`/invoice/baru?work=${s.work_record_id}`) };
      return { label: "Buat Catatan Pekerjaan", run: () => router.push(`/pekerjaan?schedule=${s.id}`) };
    }
    if (antar) {
      if (flow === "berangkat" || flow === "dikerjakan_lokasi")
        return { label: "Sampai & Serahkan Barang", run: () => void moveStage(s, "selesai", "Berhasil: barang sudah diserahkan, jadwal selesai. Berikutnya Buat Invoice.") };
      return { label: "Berangkat Antar Kembali", run: () => void moveStage(s, "berangkat", "Berhasil: status Berangkat antar kembali, waktu tercatat.") };
    }
    if (flow === "berangkat")
      return { label: "Sampai & Mulai Dikerjakan", run: () => void moveStage(s, "dikerjakan_lokasi", "Berhasil: status Dikerjakan di Lokasi, waktu mulai tercatat.") };
    if (flow === "dikerjakan_lokasi")
      return { label: "Selesai di Lokasi", run: () => void moveStage(s, "selesai", "Berhasil: selesai di lokasi, jadwal selesai. Berikutnya Buat Invoice.") };
    if (flow === "barang_workshop")
      return { label: "Siap Diantar", run: () => void moveStage(s, "siap_diantar", "Berhasil: barang siap diantar. Berikutnya Jadwal Antar Kembali.") };
    if (flow === "siap_diantar")
      return { label: "Jadwal Antar Kembali", run: () => {
        setReactivate(false);
        setEditing({
          title: `Antar Kembali — ${s.title}`, client_id: s.client_id, location: s.location,
          scheduled_date: today, duration_minutes: 60, status: "terjadwal",
          kind: "antar_kembali", work_record_id: s.work_record_id,
        });
      } };
    return { label: "Berangkat Sekarang", run: () => void moveStage(s, "berangkat", "Berhasil: status Berangkat, waktu tercatat. Berikutnya Sampai & Mulai Dikerjakan.") };
  }

  async function cancelSchedule(s: Schedule) {
    if (!confirm(`Batalkan jadwal "${s.title}" pada ${formatDateLongId(s.scheduled_date)}?`)) return;
    setBusyId(s.id); setActionError("");
    notice(s.id, true, "Memproses pembatalan…");
    const res = await setScheduleStatus(s.id, "batal");
    setBusyId(""); setOpenMenuId("");
    if (!res.ok) { setActionError(res.error || "Gagal membatalkan jadwal."); notice(s.id, false, `Gagal: ${res.error || "jadwal tidak bisa dibatalkan."}`); }
    else notice(s.id, true, "Berhasil: jadwal dibatalkan.");
  }

  async function copySql() {
    try {
      await navigator.clipboard.writeText(SQL_JADWAL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  }

  function waLink(s: Schedule): string | null {
    const client = clientOf(s.client_id);
    const number = waNumber(client?.whatsapp);
    if (!number) return null;
    return buildWaHref(client?.whatsapp, scheduleWaText({
      clientName: client?.name,
      clientCompanyName: clientCompanyName(client),
      clientSalutation: client?.salutation,
      title: s.title,
      scheduledDate: s.scheduled_date,
      startTime: s.start_time,
      durationMinutes: s.duration_minutes,
      location: s.location,
      description: s.description,
    }));
  }

  function ScheduleCard({ s }: { s: Schedule }) {
    const client = clientOf(s.client_id);
    const isOverdue = s.status === "terjadwal" && s.scheduled_date < today;
    const wa = waLink(s);
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    const flow = work ? effectiveFlow(work) : null;
    const primary = primaryAction(s);
    const stepIdx = flowStepIndex(s);
    const jam = (iso?: string | null) => iso ? new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : null;
    const mulaiJam = jam(work?.started_at);
    const selesaiJam = jam(work?.completed_at);
    return (
      <article className={cx(
        "rounded-3xl border bg-white/80 p-4 shadow-soft ring-1 backdrop-blur-xl transition hover:shadow-card",
        isOverdue ? "border-red-200 dark:border-red-900 ring-red-500/10" : "border-white/70 ring-navy-700/5 dark:ring-white/5",
        s.status === "batal" && "opacity-60",
      )}>
        <div className="flex gap-3">
          <div className={cx(
            "flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl px-1.5 py-3 text-center text-white sm:w-[4.5rem] sm:px-2",
            isOverdue ? "bg-gradient-to-br from-red-600 to-orange-500"
              : s.status === "selesai" ? "bg-gradient-to-br from-emerald-600 to-teal-500"
              : s.status === "batal" ? "bg-gradient-to-br from-slate-400 to-slate-500"
              : "bg-gradient-to-br from-navy-700 via-brand to-sky2",
          )}>
            <Clock3 className="mb-1 h-4 w-4 opacity-80" />
            <span className="text-sm font-extrabold leading-tight">{s.start_time ? s.start_time.slice(0, 5) : "Sehari"}</span>
            <span className="mt-0.5 text-[10px] font-semibold leading-tight text-white/85">
              {s.start_time ? (formatDurationMinutes(s.duration_minutes) || "durasi bebas") : "penuh"}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 flex-1 break-words font-extrabold leading-snug text-navy-700 dark:text-slate-50">{s.title}</h3>
              <span className="flex shrink-0 flex-wrap gap-1.5">
                {isOverdue && <span className="inline-flex rounded-full bg-red-100 dark:bg-red-950/60 px-2.5 py-0.5 text-xs font-bold text-red-700 dark:text-red-300">Terlewat</span>}
                <span className="flex flex-wrap gap-1.5"><span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-bold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">{SCHEDULE_KIND_LABEL[s.kind || "keluar"] || "Jadwal Keluar"}</span><StatusBadge status={s.status} /></span>
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{formatDateLongId(s.scheduled_date)}</span>
              <span className="inline-flex min-w-0 items-center gap-1"><User className="h-3.5 w-3.5 shrink-0" /><span className="break-words">{clientDisplayName(client, "Tanpa pelanggan")}</span></span>
              {s.location && <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="break-words">{s.location}</span></span>}
            </p>
            {s.description && <p className="mt-2 break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">{s.description}</p>}

            {/* Status sekarang besar + garis progres tahap */}
            <div className="mt-3 rounded-2xl bg-navy-50/70 px-3 py-2.5 dark:bg-navy-800/40">
              <p className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                Status sekarang: {currentStatusLabel(s)}
              </p>
              <div className="mt-2 flex items-center gap-1" aria-label={`Progres: ${FLOW_STEPS[stepIdx]}`}>
                {FLOW_STEPS.map((label, i) => (
                  <span key={label} className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className={cx("h-1.5 rounded-full", s.status === "batal" ? "bg-slate-300 dark:bg-slate-600" : i <= stepIdx ? "bg-gradient-to-r from-brand to-teal-500" : "bg-slate-200 dark:bg-slate-700")} />
                    <span className={cx("truncate text-[10px] font-bold", i === stepIdx ? "text-navy-700 dark:text-slate-50" : "text-slate-400 dark:text-slate-500")}>{label}</span>
                  </span>
                ))}
              </div>
              {(mulaiJam || selesaiJam) && (
                <p className="mt-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {mulaiJam ? `Mulai dikerjakan ${mulaiJam}` : ""}{mulaiJam && selesaiJam ? " · " : ""}{selesaiJam ? `Selesai ${selesaiJam}` : ""}
                </p>
              )}
            </div>

            {/* Satu tombol tahap berikutnya + menu titik tiga */}
            <div className="relative mt-3 flex flex-wrap items-center gap-2">
              {primary && (
                <button type="button" disabled={busyId === s.id} onClick={primary.run}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-navy-700 via-brand to-sky2 px-4 py-3 text-sm font-extrabold text-white shadow-soft hover:brightness-110 disabled:opacity-50 sm:flex-none sm:px-6">
                  <CheckCircle2 className="h-4 w-4" /> {busyId === s.id ? "Memproses…" : primary.label}
                </button>
              )}
              {flow === "dikerjakan_lokasi" && s.status === "terjadwal" && (
                <button type="button" disabled={busyId === s.id}
                  onClick={() => void moveStage(s, "barang_workshop", "Berhasil: barang dibawa ke workshop. Berikutnya Siap Diantar.")}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-amber-300 px-4 py-3 text-sm font-bold text-amber-700 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40">
                  Barang Dibawa ke Workshop
                </button>
              )}
              <button type="button" aria-label="Menu jadwal" aria-expanded={openMenuId === s.id}
                onClick={() => setOpenMenuId(openMenuId === s.id ? "" : s.id)}
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
                <MoreVertical className="h-5 w-5" />
              </button>
              {openMenuId === s.id && (
                <div className="absolute bottom-full right-0 z-20 mb-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card dark:border-slate-700 dark:bg-slate-900">
                  <button type="button" onClick={() => { setOpenMenuId(""); openEdit(s); }}
                    className="flex min-h-[48px] w-full items-center gap-2 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  {wa && s.status === "terjadwal" && (
                    <a href={wa} target="_blank" rel="noreferrer" onClick={() => setOpenMenuId("")}
                      className="flex min-h-[48px] w-full items-center gap-2 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                      <MessageCircle className="h-4 w-4" /> WhatsApp
                    </a>
                  )}
                  {s.status !== "selesai" && (
                    <button type="button" onClick={() => { setOpenMenuId(""); openReschedule(s); }}
                      className="flex min-h-[48px] w-full items-center gap-2 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                      <RotateCcw className="h-4 w-4" /> {s.status === "batal" ? "Jadwalkan Ulang" : "Tunda / Jadwalkan Ulang"}
                    </button>
                  )}
                  {s.status === "terjadwal" && (
                    <button type="button" disabled={busyId === s.id} onClick={() => void cancelSchedule(s)}
                      className="flex min-h-[48px] w-full items-center gap-2 px-4 py-3 text-left text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40">
                      <Ban className="h-4 w-4" /> Batalkan
                    </button>
                  )}
                </div>
              )}
            </div>
            {cardNotice[s.id] && (
              <p role="status" className={cx(
                "mt-2 rounded-xl px-3 py-2 text-xs font-bold",
                cardNotice[s.id].ok
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
              )}>{cardNotice[s.id].text}</p>
            )}
          </div>
        </div>
      </article>
    );
  }

  const agendaEmpty = sections.every((sec) => sec.rows.length === 0);

  return (
    <Shell>
      <PageTitle title="Jadwal Pekerjaan"
        subtitle="Agenda hari ini, besok, dan 7 hari ke depan GTG COMPUTER."
        action={(
          <Btn disabled={Boolean(schedulesError)} onClick={() => openNew()}>
            <Plus className="h-4 w-4" /> Tambah Jadwal
          </Btn>
        )} />

      {schedulesError && (
        <div className="mb-5 rounded-3xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 p-5 shadow-soft">
          <p className="flex items-start gap-2 font-extrabold text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            Fitur jadwal belum aktif di database
          </p>
          <p className="mt-1 text-sm leading-relaxed text-amber-800 dark:text-amber-200">
            {schedulesError} Halaman lain tetap bisa dipakai. Salin SQL berikut, jalankan di
            Supabase Dashboard → SQL Editor pada project GTG COMPUTER, lalu muat ulang halaman ini.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant="navy" onClick={() => void copySql()} className="px-3 py-2">
              <Copy className="h-4 w-4" /> {copied ? "SQL Tersalin" : "Salin SQL Jadwal"}
            </Btn>
          </div>
          <pre className="mt-3 max-h-56 max-w-full overflow-auto rounded-2xl bg-navy-900 p-4 text-[11px] leading-relaxed text-slate-100">{SQL_JADWAL}</pre>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.map((k) => (
          <div key={k.label} className="rise-in min-w-0 rounded-3xl border border-white/70 bg-white/75 dark:border-slate-800 dark:bg-slate-900/85 p-4 shadow-soft ring-1 ring-navy-700/5 dark:ring-white/5 backdrop-blur-xl">
            <span className={cx("flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-soft", k.grad)}>
              <k.icon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50">{k.value}</p>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{k.label}</p>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-400 dark:text-slate-500" title={k.sub}>{k.sub}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-[#2563eb]" />
          Tampilkan jadwal dibatalkan
        </label>
        {selectedDate && (
          <button type="button" onClick={() => setSelectedDate(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-navy-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-600">
            <X className="h-3.5 w-3.5" /> {formatDateLongId(selectedDate)} — tampilkan semua
          </button>
        )}
      </div>

      <ErrorBox text={actionError} />

      <div className="mt-4 grid items-start gap-5 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Agenda (pertama di HP) */}
        <div className="order-1 min-w-0 space-y-6 md:order-2">
          {agendaEmpty && !schedulesError && (
            <div className="flex flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-navy-50 to-sky2/10 dark:from-navy-800/60 dark:to-sky2/5 px-5 py-10 text-center">
              <CalendarClock className="h-10 w-10 text-brand" />
              <p className="mt-3 font-extrabold text-navy-700 dark:text-slate-50">
                {selectedDate ? "Tidak ada jadwal pada tanggal ini." : "Belum ada jadwal terdekat."}
              </p>
              <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                Tambahkan jadwal besok atau minggu ini agar pekerjaan pelanggan terlihat rapi dan tidak terlewat.
              </p>
              <Btn onClick={() => openNew(selectedDate || tomorrow)} className="mt-4">
                <Plus className="h-4 w-4" /> Tambah Jadwal
              </Btn>
            </div>
          )}

          {sections.map((sec) => (
            <section key={sec.key}>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className={cx("text-lg font-extrabold tracking-tight", sec.tone === "red" ? "text-red-700 dark:text-red-300" : "text-navy-700 dark:text-slate-50")}>
                    {sec.title}
                  </h2>
                  {sec.subtitle && <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">{sec.subtitle}</p>}
                </div>
                <span className={cx(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold",
                  sec.tone === "red" ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300" : "bg-navy-50 dark:bg-navy-800/60 text-navy-700 dark:text-slate-50",
                )}>
                  {sec.rows.length} jadwal
                </span>
              </div>
              {sec.rows.length === 0 ? (
                <Card><Empty text={`Tidak ada jadwal ${sec.key === "hari-ini" ? "hari ini" : sec.key === "besok" ? "besok" : "pada tanggal ini"}.`} /></Card>
              ) : (
                <div className="space-y-3">
                  {sec.rows.map((s) => <ScheduleCard key={s.id} s={s} />)}
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Kalender mini */}
        <aside className="order-2 mx-auto w-full max-w-md min-w-0 md:order-1 md:max-w-none md:sticky md:top-24">
          <div className="rounded-3xl border border-white/70 bg-white/75 dark:border-slate-800 dark:bg-slate-900/85 p-4 shadow-soft ring-1 ring-navy-700/5 dark:ring-white/5 backdrop-blur-xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" aria-label="Bulan sebelumnya" onClick={() => moveMonth(-1)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <p className="text-center font-extrabold text-navy-700 dark:text-slate-50">{BULAN[cursor.month]} {cursor.year}</p>
              <button type="button" aria-label="Bulan berikutnya" onClick={() => moveMonth(1)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {HARI_SINGKAT.map((h) => (
                <span key={h} className="py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">{h}</span>
              ))}
              {calendarCells.map((cell, i) => cell ? (
                <button key={cell.iso} type="button"
                  onClick={() => setSelectedDate((prev) => (prev === cell.iso ? null : cell.iso))}
                  aria-label={`${formatDateLongId(cell.iso)}${dotsByDate.has(cell.iso) ? ", ada jadwal" : ""}`}
                  className={cx(
                    "flex min-h-11 flex-col items-center justify-center rounded-xl px-0.5 py-1 text-sm font-bold transition",
                    selectedDate === cell.iso
                      ? "bg-gradient-to-br from-navy-700 via-brand to-sky2 text-white shadow-soft"
                      : cell.iso === today
                        ? "bg-brand-light text-navy-700 dark:text-slate-50 ring-1 ring-brand/40"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
                  )}>
                  <span>{cell.day}</span>
                  <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                    {(dotsByDate.get(cell.iso) || []).map((color, dotIndex) => (
                      <span key={dotIndex} className={cx("h-1.5 w-1.5 rounded-full", selectedDate === cell.iso ? "bg-white dark:bg-slate-900" : color)} />
                    ))}
                  </span>
                </button>
              ) : <span key={`kosong-${i}`} />)}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 dark:border-slate-800 pt-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-brand" /> Terjadwal</span>
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-red-500" /> Terlewat</span>
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Selesai</span>
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> Batal</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
              Klik tanggal untuk menyaring agenda. Klik lagi untuk menampilkan semua jadwal.
            </p>
            {selectedDate && (
              <Btn variant="outline" onClick={() => openNew(selectedDate)} className="mt-3 w-full">
                <Plus className="h-4 w-4" /> Tambah Jadwal {formatDateId(selectedDate)}
              </Btn>
            )}
          </div>
        </aside>
      </div>

      {editing && (
        <ScheduleForm initial={editing} reactivateOnSave={reactivate}
          onClose={() => { setEditing(null); setReactivate(false); }} />
      )}
    </Shell>
  );
}

export default function JadwalPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><JadwalInner /></Suspense>;
}
