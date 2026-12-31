"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle, Ban, CalendarClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  ArrowRight, Clock3, Copy, MapPin, MessageCircle, MoreVertical, Pencil, Plus, RotateCcw, Trash2, User, Wrench, X,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { ScheduleForm } from "../../components/ScheduleForm";
import { Btn, Card, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle } from "../../components/ui";
import { invoiceSummary, useStore } from "../../lib/store";
import { clientCompanyName, clientDisplayName } from "../../lib/client";
import { resolveScheduleGuest } from "../../lib/schedule-guest";
import { scheduleWaText, waHref as buildWaHref } from "../../lib/whatsapp-template";
import { SCHEDULE_KIND_LABEL, SPAREPART_STATUS_LABEL, SPAREPART_STATUS_OPTIONS, WORK_FLOW_LABEL, effectiveFlow, type Schedule, type SparepartOrderStatus, type WorkFlowStatus } from "../../lib/types";
import {
  addDaysISO, cx, dayNameId, formatDateId, formatDateLongId, formatDateTimeId, formatDurationMinutes, todayISO, waNumber,
} from "../../lib/utils";
import {
  belumBerangkat, doneDateTimeError, isOverdueSchedule, lateDays, lateLabel,
  localDateTimeInputValue, parseLocalDateTimeInput,
} from "../../lib/terlewat";
import { linkedInvoiceForWork, linkedRabForWork, latestReceiptForWork, linkedReceiptForWork, linkedScheduleForWork } from "../../lib/durasi-tahap";
import { parseWorkshopMode } from "../../lib/workshop-mode";
import { invoiceNoLabel, rabNoLabel, receiptNoLabel } from "../../lib/utils";
import { LinkedWorkNav, type LinkedNavItem } from "../../components/LinkedWorkNav";
import { HapusPermanenModal } from "../../components/HapusPermanenModal";
import { StepperProgres } from "../../components/StepperProgres";
import { SortMenu, useSortPreference } from "../../components/SortControls";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";
import { selesaiTuntasInfo } from "../../lib/selesai-tuntas";
import { SelesaiTuntasLabel } from "../../components/SelesaiTuntasLabel";
import { receiptSyncLabel } from "../../lib/receipt-flow";
import { HasilPemeriksaanPanel } from "../../components/HasilPemeriksaanPanel";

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
  const { db, user, schedulesError, setScheduleStatus, deleteSchedule, setWorkFlow, saveWork } = useStore();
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
  const [sparepartFor, setSparepartFor] = useState<Schedule | null>(null);
  const [spareForm, setSpareForm] = useState({ name: "", status: "sudah_dipesan" as SparepartOrderStatus, eta: "", estimatedDone: "" });
  const [spareError, setSpareError] = useState("");
  // Proses jadwal terlewat (Tahap H): konfirmasi ringkas di kartu,
  // bukan menu. doneFor = kartu yang sedang dikonfirmasi selesai,
  // cancelFor = kartu yang sedang dikonfirmasi batal.
  const [doneFor, setDoneFor] = useState("");
  const [doneValue, setDoneValue] = useState("");
  const [doneError, setDoneError] = useState("");
  const [cancelFor, setCancelFor] = useState("");
  const [rescheduleFrom, setRescheduleFrom] = useState<string | null>(null);
  // Hasil akhir yang kartunya hilang dari daftar (selesai/batal):
  // notice bertahan di atas agenda sampai ditutup, tidak ikut hilang.
  const [lastNotice, setLastNotice] = useState("");
  const [hapusPermanenWorkId, setHapusPermanenWorkId] = useState("");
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
  const scheduleClientName = (s: Schedule): string | null => {
    const client = clientOf(s.client_id);
    if (client) return clientDisplayName(client, "") || client.name;
    const guest = resolveScheduleGuest(s).guest;
    return guest ? `${guest.name} (Pelanggan Umum)` : null;
  };
  const sortColumns: SortColumn<Schedule>[] = [
    { key: "tanggal-jam", label: "Tanggal & Jam", kind: "tanggal", value: (s) => `${s.scheduled_date}T${s.start_time || "00:00:00"}` },
    { key: "judul", label: "Judul Jadwal", value: (s) => s.title },
    { key: "pelanggan", label: "Pelanggan", value: (s) => scheduleClientName(s) },
    { key: "jenis", label: "Jenis Jadwal", value: (s) => SCHEDULE_KIND_LABEL[s.kind || "keluar"] || s.kind },
    { key: "status", label: "Status", ascLabel: "Terjadwal dulu", descLabel: "Batal dulu", value: (s) => statusRank(["terjadwal", "selesai", "batal"], s.status) },
    { key: "lokasi", label: "Lokasi", value: (s) => s.location },
  ];
  const sortPref = useSortPreference("jadwal", sortColumns);
  const sorted = useMemo(() => sortSchedules(db.schedules), [db.schedules]);
  const active = sorted.filter((s) => s.status === "terjadwal");
  const overdue = active.filter((s) => s.scheduled_date < today);
  const countToday = active.filter((s) => s.scheduled_date === today).length;
  const countTomorrow = active.filter((s) => s.scheduled_date === tomorrow).length;
  const countNext7 = active.filter((s) => s.scheduled_date > today && s.scheduled_date <= next7End).length;

  const summary = [
    { label: "Jadwal Hari Ini", value: countToday, sub: formatDateLongId(today), icon: CalendarDays, grad: "bg-navy-700" },
    { label: "Besok", value: countTomorrow, sub: formatDateLongId(tomorrow), icon: CalendarClock, grad: "bg-brand" },
    { label: "7 Hari Ke Depan", value: countNext7, sub: `besok s.d. ${formatDateId(next7End)}`, icon: CalendarDays, grad: "bg-teal-600" },
    {
      label: "Terlewat", value: overdue.length,
      sub: overdue.length ? "bisa diproses dari kartunya" : "tidak ada yang terlewat",
      icon: AlertTriangle, grad: overdue.length ? "bg-amber-600" : "bg-slate-500",
    },
  ];

  type Section = { key: string; title: string; subtitle?: string; rows: Schedule[]; tone?: "amber" | "muted" };
  const sections = useMemo<Section[]>(() => {
    if (selectedDate) {
      const rows = sorted.filter((s) => s.scheduled_date === selectedDate && (showCancelled || s.status !== "batal"));
      return [{ key: selectedDate, title: formatDateLongId(selectedDate), subtitle: "Hasil saringan kalender", rows: sortRows(rows, sortColumns, sortPref.sort) }];
    }
    const visible = sorted.filter((s) => s.status !== "batal");
    const result: Section[] = [];
    if (overdue.length) {
      result.push({ key: "terlewat", title: "Terlewat", subtitle: "Sudah lewat tanggal rencana. Pilih prosesnya langsung di kartu.", rows: overdue, tone: "amber" });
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
    // Kelompok tanggal (Terlewat/Hari Ini/Besok/dst) dipertahankan;
    // pilihan Urutkan berlaku di dalam tiap kelompok.
    if (sortPref.sort) {
      result.forEach((sec) => { sec.rows = sortRows(sec.rows, sortColumns, sortPref.sort); });
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, selectedDate, showCancelled, today, tomorrow, next7End, sortPref.sort]);

  const dotsByDate = useMemo(() => {
    const map = new Map<string, string[]>();
    sorted.forEach((s) => {
      const color = s.status === "batal" ? "bg-slate-300"
        : s.status === "selesai" ? "bg-emerald-500"
        : s.scheduled_date < today ? "bg-amber-500" : "bg-brand";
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
    setReactivate(false); setRescheduleFrom(null);
    setEditing({ scheduled_date: date, duration_minutes: 60, status: "terjadwal" });
  }
  function openEdit(s: Schedule) {
    // Edit menampilkan tanggal rencana apa adanya, termasuk yang
    // sudah lewat. Tidak dipaksa besok; Diyan yang memutuskan.
    setReactivate(false); setRescheduleFrom(null);
    setEditing(s);
  }
  function openReschedule(s: Schedule) {
    // Jadwalkan Ulang adalah pilihan sadar mengganti tanggal: form
    // dibuka dengan saran besok untuk yang terlewat, tetap bisa
    // diubah sendiri, dan rencana lama disebut di form.
    setReactivate(s.status === "batal");
    setRescheduleFrom(s.scheduled_date);
    setEditing({ ...s, scheduled_date: s.scheduled_date < today ? tomorrow : s.scheduled_date });
  }


  // --- Update status satu tombol tahap berikutnya (Tahap 10) ---
  // Kartu Jadwal mengikuti status alur kartu Pekerjaan terhubung.
  // Satu tombol biru besar = tahap berikutnya; cabang workshop hanya
  // muncul saat Dikerjakan; Edit/WhatsApp/Tunda/Batalkan di titik tiga.
  const flowSteps = (s: Schedule) => s.kind === "datang_workshop" ? ["Pelanggan Datang", "Dikerjakan di Workshop", "Siap Diambil", "Selesai"] : ["Terjadwal Keluar", "Berangkat", "Dikerjakan di Lokasi", "Selesai di Lokasi"];
  function flowStepIndex(s: Schedule): number {
    if (s.status === "selesai") return 3;
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    if (!work) return 0;
    const flow = effectiveFlow(work);
    if (flow === "selesai" || flow === "invoice_dibuat") return 3;
    if (flow === "berangkat") return 1;
    if (flow === "dikerjakan_lokasi" || flow === "barang_workshop" || flow === "menunggu_sparepart" || flow === "siap_diantar") return 2;
    return 0;
  }
  function currentStatusLabel(s: Schedule): string {
    if (s.status === "batal") return "Dibatalkan";
    if (s.status === "selesai") {
      const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
      const stages = work ? (db.workStageEvents || []).filter((e) => e.work_record_id === work.id).map((e) => e.stage) : [];
      if (stages.some((x) => ["barang_workshop", "siap_diantar", "antar_kembali"].includes(x))) return "Selesai · Sudah Dikembalikan";
      if (stages.some((x) => ["siap_diambil", "diambil_pelanggan"].includes(x))) return "Selesai · Diambil Pelanggan";
      return s.kind === "datang_workshop" ? "Selesai di Workshop" : "Selesai di Lokasi";
    }
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    if (!work) return "Terjadwal Keluar";
    return WORK_FLOW_LABEL[effectiveFlow(work)] || "Terjadwal Keluar";
  }
  /** Sesudah selesai: Lihat Invoice bila sudah terhubung, Buat bila belum. */
  function nextInvoiceText(workId: string | null | undefined): string {
    const linked = linkedInvoiceForWork(db.invoices, workId);
    return linked
      ? `Invoice ${invoiceNoLabel(linked.no)} sudah terhubung ke kartu ini.`
      : "Berikutnya Buat Invoice dari kartu pekerjaan.";
  }
  function notice(id: string, ok: boolean, text: string) {
    setCardNotice((prev) => ({ ...prev, [id]: { ok, text } }));
  }
  async function moveStage(s: Schedule, flow: WorkFlowStatus, doneText: string): Promise<boolean> {
    if (busyId) return false;
    setBusyId(s.id); setActionError(""); setOpenMenuId("");
    notice(s.id, true, "Memproses…");
    let workId = s.work_record_id;
    if (!workId) {
      // Jadwal belum punya kartu pekerjaan: buat kartunya dulu dari
      // jadwal ini, lalu hubungkan, supaya status alur tercatat.
      const guest = resolveScheduleGuest(s).guest;
      const created = await saveWork({
        description: s.title, client_id: s.client_id, work_date: s.scheduled_date,
        job_type: "Home Service",
        notes: [
          guest ? `Pelanggan umum: ${guest.name}${guest.whatsapp ? ` (WA ${guest.whatsapp})` : ""}` : "",
          s.location ? `Lokasi: ${s.location}` : "",
        ].filter(Boolean).join("\n") || null,
        status: "proses", flow_status: flow,
      });
      if (!created.ok || !created.id) {
        setBusyId("");
        notice(s.id, false, `Gagal: ${created.error || "kartu pekerjaan tidak bisa dibuat."}`);
        return false;
      }
      workId = created.id;
      const linked = await setScheduleStatus(s.id, s.status, workId);
      if (!linked.ok) {
        setBusyId("");
        notice(s.id, false, `Gagal menghubungkan kartu pekerjaan: ${linked.error || "kesalahan tidak dikenal."}`);
        return false;
      }
    } else {
      const res = await setWorkFlow(workId, flow);
      if (!res.ok) {
        setBusyId("");
        notice(s.id, false, `Gagal: ${res.error || "status alur tidak bisa diubah."}`);
        return false;
      }
    }
    if (flow === "selesai") {
      const done = await setScheduleStatus(s.id, "selesai", workId);
      if (!done.ok) {
        setBusyId("");
        notice(s.id, false, `Pekerjaan selesai, tetapi jadwal belum tertandai selesai: ${done.error || "kesalahan tidak dikenal."}`);
        return false;
      }
    }
    setBusyId("");
    const linkedReceipt = workId ? latestReceiptForWork(db.receipts, workId) : null;
    notice(s.id, true, linkedReceipt ? `${doneText} Tanda Terima ${receiptNoLabel(linkedReceipt.no)} sync: ${receiptSyncLabel({ receipt: { status: flow === "siap_diantar" || flow === "siap_diambil" ? "siap_diambil" : flow === "selesai" || flow === "diambil_pelanggan" ? "sudah_diambil" : "proses" }, work: { status: flow === "selesai" ? "selesai" : "proses", flow_status: flow }, schedules: db.schedules.filter((x) => x.work_record_id === workId), events: (db.workStageEvents || []).filter((e) => e.work_record_id === workId) })}.` : doneText);
    return true;
  }
  /**
   * Sudah Dikerjakan untuk jadwal terlewat (Tahap H): satu konfirmasi
   * ringkas, tanggal+jam nyata bawaan sekarang, boleh dimundurkan
   * lewat Ubah. Tanggal rencana lama jadwal TIDAK diubah; yang
   * tercatat adalah waktu selesai nyata di kartu pekerjaan, lalu
   * jadwal ditandai selesai.
   */
  async function completeOverdue(s: Schedule) {
    if (busyId) return;
    const err = doneDateTimeError(doneValue, new Date());
    if (err) { setDoneError(err); return; }
    const doneAt = parseLocalDateTimeInput(doneValue)!;
    const doneIso = doneAt.toISOString();
    setBusyId(s.id); setDoneError(""); setActionError("");
    notice(s.id, true, "Memproses: mencatat selesai…");
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    let workId = s.work_record_id;
    if (work) {
      const res = await saveWork({
        ...work,
        status: "selesai",
        flow_status: effectiveFlow(work) === "invoice_dibuat" ? "invoice_dibuat" : "selesai",
        started_at: work.started_at || doneIso,
        completed_at: doneIso,
      });
      if (!res.ok) {
        setBusyId("");
        setDoneError(`Gagal: ${res.error || "kartu pekerjaan tidak bisa ditandai selesai."}`);
        notice(s.id, false, `Gagal: ${res.error || "kartu pekerjaan tidak bisa ditandai selesai."}`);
        return;
      }
    } else {
      const guest = resolveScheduleGuest(s).guest;
      const created = await saveWork({
        description: s.title, client_id: s.client_id,
        work_date: doneValue.slice(0, 10),
        job_type: "Home Service",
        notes: [
          guest ? `Pelanggan umum: ${guest.name}${guest.whatsapp ? ` (WA ${guest.whatsapp})` : ""}` : "",
          s.location ? `Lokasi: ${s.location}` : "",
        ].filter(Boolean).join("\n") || null,
        status: "selesai", flow_status: "selesai",
        started_at: doneIso, completed_at: doneIso,
      });
      if (!created.ok || !created.id) {
        setBusyId("");
        setDoneError(`Gagal: ${created.error || "kartu pekerjaan tidak bisa dibuat."}`);
        notice(s.id, false, `Gagal: ${created.error || "kartu pekerjaan tidak bisa dibuat."}`);
        return;
      }
      workId = created.id;
    }
    const done = await setScheduleStatus(s.id, "selesai", workId);
    setBusyId("");
    if (!done.ok) {
      setDoneError(`Kartu pekerjaan sudah selesai, tetapi jadwal belum tertandai selesai: ${done.error || "kesalahan tidak dikenal."} Tekan lagi untuk mencoba menandai jadwalnya.`);
      notice(s.id, false, `Kartu pekerjaan sudah selesai, tetapi jadwal belum tertandai selesai: ${done.error || "kesalahan tidak dikenal."}`);
      return;
    }
    setDoneFor("");
    setLastNotice(`Berhasil: "${s.title}" selesai tercatat ${formatDateTimeId(doneIso)}. Tanggal rencana lama ${formatDateId(s.scheduled_date)} tetap apa adanya. ${nextInvoiceText(workId)}`);
    notice(s.id, true, `Berhasil: selesai tercatat ${formatDateTimeId(doneIso)}. Tanggal rencana lama ${formatDateId(s.scheduled_date)} tetap apa adanya. ${nextInvoiceText(workId)}`);
  }
  /** Jadwal terlewat yang kartunya sudah selesai: tinggal tandai jadwalnya. */
  async function markScheduleDone(s: Schedule) {
    if (busyId) return;
    setBusyId(s.id); setActionError("");
    notice(s.id, true, "Memproses: menandai jadwal selesai…");
    const res = await setScheduleStatus(s.id, "selesai", s.work_record_id);
    setBusyId("");
    if (!res.ok) notice(s.id, false, `Gagal: ${res.error || "jadwal tidak bisa ditandai selesai."}`);
    else { setLastNotice(`Berhasil: jadwal "${s.title}" ditandai selesai. Tanggal rencana lama tetap apa adanya.`); notice(s.id, true, "Berhasil: jadwal ditandai selesai. Tanggal rencana lama tetap apa adanya."); }
  }
  function openSparepart(s: Schedule) {
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    setSpareError("");
    setSpareForm({ name: work?.sparepart_name || "", status: work?.sparepart_status || "sudah_dipesan", eta: work?.sparepart_eta || "", estimatedDone: work?.estimated_done || "" });
    setSparepartFor(s);
  }
  async function submitSparepart(e: React.FormEvent) {
    e.preventDefault();
    const s = sparepartFor; if (!s) return;
    if (!spareForm.name.trim() || !spareForm.eta) { setSpareError("Wajib diisi: sparepart apa dan estimasi datangnya."); return; }
    setBusyId(s.id); setSpareError("");
    notice(s.id, true, "Memproses: Menunggu Sparepart…");
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    const res = await saveWork(work
      ? { ...work, flow_status: "menunggu_sparepart", status: "proses", sparepart_name: spareForm.name.trim(), sparepart_status: spareForm.status, sparepart_eta: spareForm.eta, estimated_done: spareForm.estimatedDone || null }
      : { description: s.title, client_id: s.client_id, work_date: s.scheduled_date, job_type: "Home Service",
          notes: [
            resolveScheduleGuest(s).guest
              ? `Pelanggan umum: ${resolveScheduleGuest(s).guest!.name}${resolveScheduleGuest(s).guest!.whatsapp ? ` (WA ${resolveScheduleGuest(s).guest!.whatsapp})` : ""}`
              : "",
            s.location ? `Lokasi: ${s.location}` : "",
          ].filter(Boolean).join("\n") || null, status: "proses", flow_status: "menunggu_sparepart",
          sparepart_name: spareForm.name.trim(), sparepart_status: spareForm.status, sparepart_eta: spareForm.eta, estimated_done: spareForm.estimatedDone || null });
    if (!res.ok || !res.id) { setBusyId(""); setSpareError(res.error || "Gagal menyimpan menunggu sparepart."); notice(s.id, false, `Gagal: ${res.error || "menunggu sparepart tidak bisa disimpan."}`); return; }
    if (!s.work_record_id) await setScheduleStatus(s.id, s.status, res.id);
    setBusyId(""); setSparepartFor(null);
    notice(s.id, true, `Berhasil: Menunggu Sparepart ${spareForm.name.trim()}, estimasi datang ${formatDateId(spareForm.eta)}. Kabari pelanggan, lalu tekan Sparepart Datang bila sudah tiba.`);
  }
  function primaryAction(s: Schedule): { label: string; hint: string; run: () => void } | null {
    if (s.status === "batal") return null;
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    const flow = work ? effectiveFlow(work) : null;
    const antar = (s.kind || "keluar") === "antar_kembali";
    const datang = (s.kind || "keluar") === "datang_workshop";
    if (s.status === "selesai" || flow === "selesai" || flow === "invoice_dibuat") {
      const linkedInvoice = linkedInvoiceForWork(db.invoices, s.work_record_id);
      if (linkedInvoice) {
        return {
          label: `Lihat Invoice ${invoiceNoLabel(linkedInvoice.no)}`,
          hint: `Invoice ${invoiceNoLabel(linkedInvoice.no)} sudah terhubung ke kartu pekerjaan ini.`,
          run: () => router.push(`/invoice/detail/${linkedInvoice.id}`),
        };
      }
      if (s.work_record_id) return { label: "Buat Invoice", hint: "Pekerjaan selesai. Buat invoice dari kartu ini.", run: () => router.push(`/invoice/baru?work=${s.work_record_id}`) };
      return { label: "Buat Catatan Pekerjaan", hint: "Simpan hasil pekerjaan ini sebagai catatan.", run: () => router.push(`/pekerjaan?schedule=${s.id}`) };
    }
    if (datang) {
      const ditunggu = parseWorkshopMode(s.description) === "ditunggu";
      if (flow === "dikerjakan_workshop" && ditunggu)
        return { label: "Selesai — Pelanggan Menunggu", hint: "Pekerjaan beres dan pelanggan menunggu di Workshop GTG. Tanpa Tanda Terima, tanpa Siap Diambil.", run: () => void moveStage(s, "selesai", `Berhasil: selesai ditunggu pelanggan, jadwal selesai. ${nextInvoiceText(s.work_record_id)}`) };
      if (flow === "pelanggan_datang")
        return { label: "Mulai Dikerjakan di Workshop", hint: ditunggu ? "Pelanggan menunggu di Workshop GTG sampai selesai." : "Device diterima di Workshop GTG dan ditinggal. Buat Tanda Terima Terhubung dari panel di bawah.", run: () => void moveStage(s, "dikerjakan_workshop", "Berhasil: status Dikerjakan di Workshop, waktu mulai tercatat. Berikutnya Siap Diambil.") };
      if (flow === "dikerjakan_workshop" || flow === "menunggu_sparepart")
        return { label: "Siap Diambil", hint: "Tekan setelah pekerjaan selesai dan barang siap diambil pelanggan di Workshop GTG.", run: () => void moveStage(s, "siap_diambil", "Berhasil: barang Siap Diambil di Workshop GTG. Kabari pelanggan, lalu tekan Diambil Pelanggan saat serah terima.") };
      if (flow === "siap_diambil")
        return { label: "Diambil Pelanggan", hint: "Tekan saat barang benar-benar diserahkan ke pelanggan.", run: () => void moveStage(s, "diambil_pelanggan", "Berhasil: barang Diambil Pelanggan, waktu serah terima tercatat. Berikutnya Selesaikan Pekerjaan.") };
      if (flow === "diambil_pelanggan")
        return { label: "Selesaikan Pekerjaan", hint: "Barang sudah diambil; tutup pekerjaan ini.", run: () => void moveStage(s, "selesai", `Berhasil: pekerjaan selesai, jadwal selesai. ${nextInvoiceText(s.work_record_id)}`) };
      return { label: "Pelanggan Datang", hint: "Tekan saat pelanggan tiba di Workshop GTG. Tanpa Berangkat, tanpa Antar Kembali.", run: () => void moveStage(s, "pelanggan_datang", "Berhasil: Pelanggan Datang tercatat sekarang di Workshop GTG. Berikutnya Mulai Dikerjakan di Workshop.") };
    }
    if (antar) {
      if (flow === "berangkat" || flow === "dikerjakan_lokasi")
        return { label: "Sampai & Serahkan Barang", hint: "Tekan setelah barang diterima pelanggan.", run: () => void moveStage(s, "selesai", `Berhasil: barang sudah diserahkan, jadwal selesai. ${nextInvoiceText(s.work_record_id)}`) };
      return { label: "Berangkat Antar Kembali", hint: "Tekan saat mulai perjalanan antar kembali.", run: () => void moveStage(s, "berangkat", "Berhasil: status Berangkat antar kembali, waktu tercatat.") };
    }
    if (flow === "berangkat")
      return { label: "Sampai & Mulai Dikerjakan", hint: "Tekan setelah sampai di lokasi pelanggan.", run: () => void moveStage(s, "dikerjakan_lokasi", "Berhasil: status Dikerjakan di Lokasi, waktu mulai tercatat.") };
    if (flow === "dikerjakan_lokasi")
      return { label: "Selesai di Lokasi", hint: "Pekerjaan beres di lokasi pelanggan.", run: () => void moveStage(s, "selesai", `Berhasil: selesai di lokasi, jadwal selesai. ${nextInvoiceText(s.work_record_id)}`) };
    if (flow === "menunggu_sparepart") {
      const hasReceipt = db.receipts.some((r) => r.work_record_id === s.work_record_id);
      return { label: "Sparepart Datang", hint: `${work?.sparepart_name || "Sparepart"} sudah tiba? Tekan untuk lanjut mengerjakan${hasReceipt ? " di workshop" : " di lokasi"}.`,
        run: () => void moveStage(s, hasReceipt ? "barang_workshop" : "dikerjakan_lokasi", "Berhasil: sparepart datang, pekerjaan dilanjutkan.") };
    }
    if (flow === "barang_workshop")
      return { label: "Siap Diantar", hint: "Tekan setelah pekerjaan workshop selesai.", run: () => void moveStage(s, "siap_diantar", "Berhasil: barang siap diantar. Berikutnya Jadwal Antar Kembali.") };
    if (flow === "siap_diantar") {
      const antar = linkedScheduleForWork(db.schedules, s.work_record_id, "antar_kembali", s.id);
      if (antar) {
        return {
          label: "Lihat Jadwal Antar Kembali",
          hint: `Jadwal antar kembali sudah ada ${formatDateId(antar.scheduled_date)}.`,
          run: () => router.push(`/jadwal?tanggal=${antar.scheduled_date}`),
        };
      }
      return { label: "Jadwal Antar Kembali", hint: "Atur tanggal dan jam antar kembali ke pelanggan.", run: () => {
        setReactivate(false);
        const guest = resolveScheduleGuest(s).guest;
        setEditing({
          title: `Antar Kembali — ${s.title}`, client_id: s.client_id, location: s.location,
          description: resolveScheduleGuest(s).notes || null,
          guest_name: guest?.name || null, guest_whatsapp: guest?.whatsapp || null,
          scheduled_date: today, duration_minutes: 60, status: "terjadwal",
          kind: "antar_kembali", work_record_id: s.work_record_id,
        });
      } };
    }
    return { label: "Berangkat Sekarang", hint: "Tekan saat mulai perjalanan ke lokasi.", run: () => void moveStage(s, "berangkat", "Berhasil: status Berangkat, waktu tercatat. Berikutnya Sampai & Mulai Dikerjakan.") };
  }

  async function cancelSchedule(s: Schedule, confirmed = false) {
    if (!confirmed && !confirm(`Batalkan jadwal "${s.title}" pada ${formatDateLongId(s.scheduled_date)}?`)) return;
    setCancelFor("");
    setBusyId(s.id); setActionError("");
    notice(s.id, true, "Memproses pembatalan…");
    const res = await setScheduleStatus(s.id, "batal");
    setBusyId(""); setOpenMenuId("");
    if (!res.ok) { setActionError(res.error || "Gagal membatalkan jadwal."); notice(s.id, false, `Gagal: ${res.error || "jadwal tidak bisa dibatalkan."}`); }
    else { setLastNotice(`Berhasil: jadwal "${s.title}" dibatalkan.`); notice(s.id, true, "Berhasil: jadwal dibatalkan."); }
  }

  async function removeSchedule(s: Schedule) {
    const inv = linkedInvoiceForWork(db.invoices, s.work_record_id);
    if (!confirm(`Hapus jadwal "${s.title}" pada ${formatDateLongId(s.scheduled_date)}? Jadwal tes/riwayat dicatat belakangan akan hilang permanen.${inv ? ` Invoice ${invoiceNoLabel(inv.no)} TIDAK ikut terhapus dan tidak berubah.` : ""} Jadwal riwayat nyata lain akan ditolak dengan sebabnya.`)) return;
    setBusyId(s.id); setActionError("");
    notice(s.id, true, "Memproses penghapusan jadwal…");
    const res = await deleteSchedule(s.id);
    setBusyId(""); setOpenMenuId("");
    if (!res.ok) { setActionError(res.error || "Gagal menghapus jadwal."); notice(s.id, false, `Tidak dihapus: ${res.error || "jadwal tidak bisa dihapus."}`); }
    else setLastNotice(`Berhasil: jadwal "${s.title}" ${formatDateLongId(s.scheduled_date)} dihapus.`);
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
    const guest = resolveScheduleGuest(s).guest;
    const whatsapp = client?.whatsapp || guest?.whatsapp;
    const number = waNumber(whatsapp);
    if (!number) return null;
    return buildWaHref(whatsapp, scheduleWaText({
      clientName: client?.name || guest?.name,
      clientCompanyName: clientCompanyName(client),
      clientSalutation: client?.salutation,
      title: s.title,
      scheduledDate: s.scheduled_date,
      startTime: s.start_time,
      durationMinutes: s.duration_minutes,
      location: s.location,
      description: resolveScheduleGuest(s).notes || null,
    }));
  }

  function ScheduleCard({ s }: { s: Schedule }) {
    const client = clientOf(s.client_id);
    const guestInfo = resolveScheduleGuest(s);
    const displayClientName = client
      ? clientDisplayName(client, "Tanpa pelanggan")
      : guestInfo.guest
        ? `${guestInfo.guest.name} (Pelanggan Umum)`
        : "Tanpa pelanggan";
    const isOverdue = isOverdueSchedule(s.status, s.scheduled_date, today);
    const terlambat = lateLabel(lateDays(s.scheduled_date, today));
    const wa = waLink(s);
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    const flow = work ? effectiveFlow(work) : null;
    const primary = primaryAction(s);
    const stepIdx = flowStepIndex(s);
    const busy = busyId === s.id;
    // Saat Dikerjakan ada DUA hasil yang sama-sama sah. Keduanya
    // ditampilkan sejajar sama besar supaya tidak ada yang terkesan
    // pilihan utama dan pilihan sampingan (permintaan Diyan).
    const choosingResult =
      flow === "dikerjakan_lokasi" && s.status === "terjadwal" && (s.kind || "keluar") !== "antar_kembali" && (s.kind || "keluar") !== "datang_workshop";
    // Waktu nyata tercatat: jam saja bila hari ini, tanggal+jam bila
    // hari lain, supaya berangkat/selesai belakangan tetap jelas.
    const jam = (iso?: string | null) => {
      if (!iso) return null;
      const d = new Date(iso);
      const time = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
      return localDateTimeInputValue(d).slice(0, 10) === today ? time : `${formatDateId(localDateTimeInputValue(d).slice(0, 10))} ${time}`;
    };
    const mulaiJam = jam(work?.started_at);
    const selesaiJam = jam(work?.completed_at);

    const menu = (
      <div className="relative shrink-0">
        <button type="button" aria-label={`Menu lain untuk jadwal ${s.title}`} title="Menu lain: edit, jadwalkan ulang, hapus" aria-haspopup="menu" aria-expanded={openMenuId === s.id}
          onClick={() => setOpenMenuId(openMenuId === s.id ? "" : s.id)}
          className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
          <MoreVertical className="h-5 w-5" aria-hidden />
        </button>
        {openMenuId === s.id && (
          <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-30 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-lift dark:border-slate-700 dark:bg-slate-900">
            {work && (
              <Link href={`/pekerjaan?kartu=${work.id}&detail=1`} role="menuitem" onClick={() => setOpenMenuId("")}
                title="Buka detail kartu pekerjaan: proses, waktu tiap tahap, dan durasi"
                className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand dark:text-slate-200 dark:hover:bg-slate-800">
                <Wrench className="h-4 w-4 shrink-0" aria-hidden /> Lihat Pekerjaan
              </Link>
            )}
            <button type="button" role="menuitem" onClick={() => { setOpenMenuId(""); openEdit(s); }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand dark:text-slate-200 dark:hover:bg-slate-800">
              <Pencil className="h-4 w-4 shrink-0" aria-hidden /> Edit Jadwal
            </button>
            {wa && s.status === "terjadwal" && (
              <a href={wa} target="_blank" rel="noreferrer" role="menuitem" onClick={() => setOpenMenuId("")}
                className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand dark:text-slate-200 dark:hover:bg-slate-800">
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden /> WhatsApp Pelanggan
              </a>
            )}
            {s.status !== "selesai" && (
              <button type="button" role="menuitem" onClick={() => { setOpenMenuId(""); openReschedule(s); }}
                className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand dark:text-slate-200 dark:hover:bg-slate-800">
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden /> {s.status === "batal" ? "Jadwalkan Ulang" : "Tunda / Jadwalkan Ulang"}
              </button>
            )}
            <button type="button" role="menuitem" disabled={busy} onClick={() => void removeSchedule(s)}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950/40">
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden /> Hapus Jadwal
            </button>
            {user?.role === "admin" && work && (
              <button type="button" role="menuitem" disabled={busy}
                onClick={() => { setOpenMenuId(""); setHapusPermanenWorkId(work.id); }}
                title="Khusus admin: hapus permanen jadwal + kartu pekerjaan + dokumen terhubung data salah/tes, dengan pratinjau dan ketik HAPUS"
                className="flex min-h-[48px] w-full items-center gap-3 bg-red-50 px-4 py-3 text-left text-sm font-extrabold text-red-800 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 disabled:opacity-50 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/70">
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden /> Hapus Permanen (Admin)
              </button>
            )}
            {s.status === "terjadwal" && (
              <button type="button" role="menuitem" disabled={busy} onClick={() => void cancelSchedule(s)}
                className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950/40">
                <Ban className="h-4 w-4 shrink-0" aria-hidden /> Batalkan Jadwal
              </button>
            )}
          </div>
        )}
      </div>
    );

    return (
      <article className={cx(
        "rounded-2xl border bg-white p-4 shadow-soft transition hover:shadow-lift dark:bg-slate-900 sm:p-5",
        isOverdue ? "border-amber-300 dark:border-amber-800" : "border-slate-200 dark:border-slate-800",
        s.status === "batal" && "opacity-70",
      )}>
        <div className="flex gap-3 sm:gap-4">
          <div className={cx(
            "flex w-[4.25rem] shrink-0 flex-col items-center justify-center self-start rounded-2xl px-1.5 py-3 text-center text-white sm:w-[4.75rem]",
            isOverdue ? "bg-amber-600"
              : s.status === "selesai" ? "bg-emerald-600"
              : s.status === "batal" ? "bg-slate-500"
              : "bg-navy-700",
          )}>
            <Clock3 className="mb-1 h-4 w-4 opacity-90" aria-hidden />
            <span className="text-base font-extrabold leading-tight">{s.start_time ? s.start_time.slice(0, 5) : "Sehari"}</span>
            <span className="mt-0.5 text-[11px] font-semibold leading-tight text-white/90">
              {s.start_time ? (formatDurationMinutes(s.duration_minutes) || "durasi bebas") : "penuh"}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <h3 className="min-w-0 flex-1 break-words text-base font-extrabold leading-snug text-navy-700 dark:text-slate-50 sm:text-lg">
                {work ? (
                  <Link href={`/pekerjaan?kartu=${work.id}&detail=1`}
                    title="Lihat Pekerjaan: buka detail kartu, proses, waktu tiap tahap, dan durasi"
                    className="underline-offset-4 transition hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:hover:text-sky2">
                    {s.title}
                  </Link>
                ) : s.title}
              </h3>
              <span className="flex shrink-0 flex-wrap gap-1.5">
                {isOverdue && <span className="inline-flex min-h-[26px] items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">{terlambat}</span>}
                <span className="inline-flex min-h-[26px] items-center rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800 ring-1 ring-inset ring-teal-600/25 dark:bg-teal-950/60 dark:text-teal-200">{SCHEDULE_KIND_LABEL[s.kind || "keluar"] || "Jadwal Keluar"}{s.kind === "datang_workshop" && parseWorkshopMode(s.description) ? ` · ${parseWorkshopMode(s.description) === "ditunggu" ? "Ditunggu" : "Ditinggal"}` : ""}</span>
              </span>
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-semibold leading-relaxed text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 shrink-0" aria-hidden />{formatDateLongId(s.scheduled_date)}</span>
              <span className="inline-flex min-w-0 items-center gap-1.5"><User className="h-4 w-4 shrink-0" aria-hidden /><span className="break-words">{displayClientName}</span></span>
              {s.location && <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" aria-hidden /><span className="break-words">{s.location}</span></span>}
            </p>
            {guestInfo.notes && <p className="mt-2 break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">{guestInfo.notes}</p>}

            {/* Status sekarang + progres: satu panel, label tidak terpotong */}
            <div className="mt-4 rounded-2xl bg-navy-50 px-3.5 py-3 dark:bg-navy-800/50 sm:px-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Status sekarang:{" "}
                  <strong className="text-[15px] font-extrabold text-navy-700 dark:text-slate-50">{currentStatusLabel(s)}</strong>{" "}
                  {work && <SelesaiTuntasLabel info={selesaiTuntasInfo({
                    work, invoice: linkedInvoiceForWork(db.invoices, work.id),
                    items: db.items, payments: db.payments, schedules: db.schedules, receipts: db.receipts,
                  })} />}
                </p>
                {(mulaiJam || selesaiJam) && (
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {mulaiJam ? `Mulai ${mulaiJam}` : ""}{mulaiJam && selesaiJam ? " · " : ""}{selesaiJam ? `Selesai ${selesaiJam}` : ""}
                  </p>
                )}
              </div>
            </div>

            {work && (() => {
              const rab = linkedRabForWork(db.rabs, work);
              const invoice = linkedInvoiceForWork(db.invoices, work.id);
              const receipt = latestReceiptForWork(db.receipts, work.id);
              // Satu aksi satu tempat: Lihat Pekerjaan = judul kartu,
              // Lihat Invoice = tombol utama bawah. Panel ini hanya
              // dokumen lain yang belum punya tombol sendiri.
              const items: LinkedNavItem[] = [
                ...(rab ? [{ kind: "rab" as const, label: `Lihat RAB ${rabNoLabel(rab.no)}`, href: `/rab/detail/${rab.id}`, title: `RAB terhubung kartu ini (${rab.status})` }] : []),
              ];
              return items.length ? (
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Dokumen terhubung lain
                  </p>
                  <LinkedWorkNav items={items} label={`Dokumen terhubung jadwal ${s.title}`} />
                </div>
              ) : null;
            })()}
            {flow === "menunggu_sparepart" && work && (
              <div className="mt-3 rounded-2xl bg-violet-50 px-3.5 py-3 text-sm leading-relaxed text-violet-900 dark:bg-violet-950/40 dark:text-violet-100">
                <p className="font-extrabold">Menunggu Sparepart: {work.sparepart_name || "-"}</p>
                <p className="mt-0.5 font-semibold">{SPAREPART_STATUS_LABEL[work.sparepart_status || ""] || "Status pesan belum dicatat"}{work.sparepart_eta ? ` · estimasi datang ${formatDateId(work.sparepart_eta)}` : ""}{work.estimated_done ? ` · estimasi selesai ${formatDateId(work.estimated_done)}` : ""}</p>
                {work.sparepart_eta && work.sparepart_eta < today && (
                  <p className="mt-1 font-semibold">Estimasi datang sudah lewat. Tetap bisa diperbarui di sini, atau tekan Sparepart Datang bila sudah tiba.</p>
                )}
                <button type="button" onClick={() => openSparepart(s)} className="mt-2 inline-flex min-h-[48px] items-center rounded-xl border-2 border-violet-500 bg-white px-3.5 py-2 text-sm font-extrabold text-violet-800 hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-slate-900 dark:text-violet-200">Ubah Sparepart / Estimasi</button>
              </div>
            )}
            {work && (
              <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Progres Pekerjaan
                </p>
                <StepperProgres work={work} events={db.workStageEvents || []}
                  invoice={linkedInvoiceForWork(db.invoices, work.id)}
                  payments={db.payments}
                  invoiceTotal={(() => { const inv = linkedInvoiceForWork(db.invoices, work.id); return inv ? invoiceSummary(db, inv).total : 0; })()}
                  rab={linkedRabForWork(db.rabs, work)} workshopMode={parseWorkshopMode(s.description)} locationLabel={s.location || displayClientName}
                  onAdvance={async (flow, label) => { const ok = await moveStage(s, flow, `Berhasil: status ${label}, waktu tercatat di history.`); return { ok, text: ok ? `Berhasil: status ${label}, waktu tercatat di history.` : "Gagal: status tidak bisa diubah, lihat notice kartu." }; }} />
              </div>
            )}
            {work && (["barang_workshop", "menunggu_sparepart", "siap_diantar", "pelanggan_datang", "dikerjakan_workshop", "siap_diambil"].includes(flow || "") || latestReceiptForWork(db.receipts, work.id)) && (() => {
              const dibawa = (db.workStageEvents || [])
                .filter((e) => e.work_record_id === work.id && e.stage === "barang_workshop")
                .sort((a, b) => String(b.occurred_at).localeCompare(String(a.occurred_at)))[0];
              const oleh = dibawa?.created_by
                ? db.profiles.find((x) => x.id === dibawa.created_by)?.name : null;
              const receipt = latestReceiptForWork(db.receipts, work.id);
              const receiptLabel = receipt ? receiptSyncLabel({ receipt, work, schedules: db.schedules.filter((x) => x.work_record_id === work.id), events: (db.workStageEvents || []).filter((e) => e.work_record_id === work.id) }) : "";
              return (
                <div className="mt-3 rounded-2xl bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                  <p className="font-extrabold">
                    {receiptLabel || "Barang di Workshop"}
                  </p>
                  <p className="mt-0.5 font-semibold">
                    Lokasi barang sekarang: Workshop GTG
                    {dibawa ? ` · dibawa ${formatDateId(dibawa.occurred_at.slice(0, 10))} ${new Date(dibawa.occurred_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}${oleh ? ` oleh ${oleh}` : ""}` : ""}
                    . Urutan riwayat: Terjadwal Keluar, Berangkat, Dikerjakan di Lokasi,
                    Dibawa ke Workshop, Siap Diantar, Antar Kembali, Selesai — waktu + durasi
                    tiap tahap ada di Lihat Pekerjaan.
                  </p>
                  {parseWorkshopMode(s.description) !== "ditunggu" && (
                    <p className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="font-extrabold">Tanda Terima {receipt ? `${receiptNoLabel(receipt.no)} · ${receiptLabel} · sync kartu` : "belum dibuat"}</span>
                      <Link href={receipt ? `/tanda-terima/detail/${receipt.id}` : `/tanda-terima/baru?work=${work.id}`}
                        title={receipt ? "Lihat tanda terima terhubung kartu ini" : "Buat tanda terima barang titipan terhubung kartu ini"}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-amber-500 bg-white px-3.5 py-2 text-sm font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:bg-slate-900 dark:text-amber-100">
                        {receipt ? `Lihat Tanda Terima ${receiptNoLabel(receipt.no)}` : "Buat Tanda Terima"}
                      </Link>
                    </p>
                  )}
                </div>
              );
            })()}
            {work && (flow === "barang_workshop" || flow === "dikerjakan_workshop") && (
              <HasilPemeriksaanPanel work={work}
                mode={flow === "barang_workshop" ? "antar" : parseWorkshopMode(s.description) === "ditunggu" ? "ditunggu" : "diambil"}
                rabHref={linkedRabForWork(db.rabs, work) ? `/rab/detail/${linkedRabForWork(db.rabs, work)!.id}` : `/rab/baru?work=${work.id}`}
                rabLabel={linkedRabForWork(db.rabs, work) ? `Lihat RAB ${rabNoLabel(linkedRabForWork(db.rabs, work)!.no)}` : "Buat RAB Penggantian Part"}
                rabApproved={linkedRabForWork(db.rabs, work)?.status === "disetujui"}
                onSparepart={() => openSparepart(s)}
                onSave={async (patch) => { const res = await saveWork({ ...work, ...patch }); return res.ok; }} />
            )}
            {/* Langkah berikutnya */}
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              {isOverdue ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-navy-700 dark:text-slate-50">Pilih prosesnya</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {terlambat}. Tanggal rencana lama tetap apa adanya; yang dicatat waktu nyatanya.
                      </p>
                    </div>
                    {menu}
                  </div>
                  {belumBerangkat(flow) ? (
                    <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                      <button type="button" disabled={busy}
                        onClick={() => void moveStage(s, "berangkat", `Berhasil: berangkat tercatat sekarang. Tanggal rencana lama ${formatDateId(s.scheduled_date)} tetap apa adanya. Berikutnya Sampai & Mulai Dikerjakan.`)}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-navy-700 px-3 py-3 text-[15px] font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark">
                        {busy ? "Memproses…" : "Berangkat Sekarang"}
                      </button>
                      <button type="button" disabled={busy}
                        onClick={() => { setCancelFor(""); setDoneError(""); setDoneValue(localDateTimeInputValue(new Date())); setDoneFor(doneFor === s.id ? "" : s.id); }}
                        aria-expanded={doneFor === s.id}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-3 py-3 text-[15px] font-extrabold text-emerald-900 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-100">
                        Sudah Dikerjakan
                      </button>
                      <button type="button" disabled={busy} onClick={() => openReschedule(s)}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-3 py-3 text-[15px] font-extrabold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
                        Jadwalkan Ulang
                      </button>
                      <button type="button" disabled={busy}
                        onClick={() => { setDoneFor(""); setCancelFor(cancelFor === s.id ? "" : s.id); }}
                        aria-expanded={cancelFor === s.id}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-red-300 bg-white px-3 py-3 text-[15px] font-extrabold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40">
                        Batal
                      </button>
                    </div>
                  ) : flow === "selesai" || flow === "invoice_dibuat" ? (
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <button type="button" disabled={busy} onClick={() => void markScheduleDone(s)}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-navy-700 px-3 py-3 text-[15px] font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark">
                        {busy ? "Memproses…" : "Tandai Jadwal Selesai"}
                      </button>
                      <button type="button" disabled={busy}
                        onClick={() => { setDoneFor(""); setCancelFor(cancelFor === s.id ? "" : s.id); }}
                        aria-expanded={cancelFor === s.id}
                        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-red-300 bg-white px-3 py-3 text-[15px] font-extrabold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40">
                        Batal
                      </button>
                    </div>
                  ) : (
                    <>
                      {primary && (
                        <button type="button" disabled={busy} onClick={primary.run}
                          className="mt-3 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3 text-[15px] font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark sm:w-auto sm:px-6">
                          {busy ? "Memproses…" : primary.label}
                          {!busy && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />}
                        </button>
                      )}
                      {primary && <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{primary.hint}</p>}
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <button type="button" disabled={busy} onClick={() => openReschedule(s)}
                          className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-slate-300 bg-white px-3 py-3 text-sm font-extrabold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
                          Jadwalkan Ulang
                        </button>
                        <button type="button" disabled={busy}
                          onClick={() => { setDoneFor(""); setCancelFor(cancelFor === s.id ? "" : s.id); }}
                          aria-expanded={cancelFor === s.id}
                          className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-red-300 bg-white px-3 py-3 text-sm font-extrabold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40">
                          Batal
                        </button>
                      </div>
                    </>
                  )}
                  {doneFor === s.id && (
                    <div className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3.5 dark:bg-emerald-950/40">
                      <p className="text-sm font-extrabold text-emerald-900 dark:text-emerald-100">
                        Selesai pada {doneValue ? formatDateTimeId(parseLocalDateTimeInput(doneValue)?.toISOString()) : "-"}?
                      </p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-emerald-800 dark:text-emerald-200">
                        Kartu pekerjaan dan jadwal ini ditandai selesai dengan waktu nyata itu.
                      </p>
                      <details className="mt-2">
                        <summary className="inline-flex min-h-[48px] cursor-pointer items-center text-sm font-extrabold text-emerald-900 underline-offset-2 hover:underline dark:text-emerald-100">
                          Ubah tanggal/jam selesai
                        </summary>
                        <div className="mt-1 max-w-xs">
                          <input type="datetime-local" value={doneValue} max={localDateTimeInputValue(new Date())}
                            onChange={(e) => { setDoneValue(e.target.value); setDoneError(""); }}
                            aria-label="Tanggal dan jam selesai nyata"
                            className={inputCls} />
                          <p className="mt-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200">Boleh mundur ke waktu pekerjaan benar-benar selesai.</p>
                        </div>
                      </details>
                      {doneError && (
                        <p role="alert" className="mt-2 flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-bold leading-relaxed text-red-800 dark:bg-red-950/40 dark:text-red-200">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{doneError}</span>
                        </p>
                      )}
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <button type="button" disabled={busy} onClick={() => void completeOverdue(s)}
                          className="inline-flex min-h-[52px] items-center justify-center rounded-2xl bg-emerald-600 px-3 py-3 text-[15px] font-extrabold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50">
                          {busy ? "Memproses…" : "Ya, Sudah Dikerjakan"}
                        </button>
                        <button type="button" disabled={busy} onClick={() => { setDoneFor(""); setDoneError(""); }}
                          className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-slate-300 bg-white px-3 py-3 text-[15px] font-extrabold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                          Kembali
                        </button>
                      </div>
                    </div>
                  )}
                  {cancelFor === s.id && (
                    <div className="mt-3 rounded-2xl bg-red-50 px-4 py-3.5 dark:bg-red-950/40">
                      <p className="text-sm font-extrabold text-red-900 dark:text-red-100">Batalkan jadwal ini?</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-red-800 dark:text-red-200">
                        Jadwal {formatDateId(s.scheduled_date)} ditandai batal. Kartu pekerjaan terhubung tidak dihapus.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <button type="button" disabled={busy} onClick={() => void cancelSchedule(s, true)}
                          className="inline-flex min-h-[52px] items-center justify-center rounded-2xl bg-red-600 px-3 py-3 text-[15px] font-extrabold text-white transition hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-50">
                          {busy ? "Memproses…" : "Ya, Batalkan"}
                        </button>
                        <button type="button" disabled={busy} onClick={() => setCancelFor("")}
                          className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-slate-300 bg-white px-3 py-3 text-[15px] font-extrabold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                          Kembali
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : choosingResult ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-navy-700 dark:text-slate-50">Pilih hasil pekerjaan</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                        Selesai di lokasi, barang dibawa ke workshop, atau menunggu sparepart?
                      </p>
                    </div>
                    {menu}
                  </div>
                  <div className="mt-3 grid gap-2.5 lg:grid-cols-3">
                    <button type="button" disabled={busy}
                      onClick={() => void moveStage(s, "selesai", `Berhasil: selesai di lokasi, jadwal selesai. ${nextInvoiceText(s.work_record_id)}`)}
                      className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-4 py-3 text-left transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-emerald-500 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <CheckCircle2 className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-extrabold leading-snug text-emerald-900 dark:text-emerald-100">{busy ? "Memproses…" : "Selesai di Lokasi"}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-emerald-800 dark:text-emerald-200">{linkedInvoiceForWork(db.invoices, s.work_record_id) ? `Pekerjaan beres, invoice ${invoiceNoLabel(linkedInvoiceForWork(db.invoices, s.work_record_id)!.no)} sudah terhubung` : "Pekerjaan beres, lanjut Buat Invoice"}</span>
                      </span>
                    </button>
                    <button type="button" disabled={busy}
                      onClick={() => void moveStage(s, "barang_workshop", "Berhasil: Barang Dibawa ke Workshop tercatat sekarang, lokasi barang Workshop GTG. Buat Tanda Terima Terhubung bila belum ada, lalu tekan Siap Diantar sesudah selesai.")}
                      className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-amber-400 dark:bg-amber-950/40 dark:hover:bg-amber-950/70">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
                        <Wrench className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-extrabold leading-snug text-amber-900 dark:text-amber-100">{busy ? "Memproses…" : "Barang Dibawa ke Workshop"}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-amber-800 dark:text-amber-200">Sekali tekan: status Barang di Workshop, lokasi Workshop GTG, waktu + petugas tercatat</span>
                      </span>
                    </button>
                    <button type="button" disabled={busy} onClick={() => openSparepart(s)}
                      className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-violet-500 bg-violet-50 px-4 py-3 text-left transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-violet-400 dark:bg-violet-950/40 dark:hover:bg-violet-950/70">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500 text-white">
                        <Clock3 className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-extrabold leading-snug text-violet-900 dark:text-violet-100">Menunggu Sparepart</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-violet-800 dark:text-violet-200">Catat sparepart, status pesan, estimasi datang</span>
                      </span>
                    </button>
                  </div>
                </>
              ) : primary ? (
                <>
                  <div className="flex items-stretch gap-2.5">
                    <button type="button" disabled={busy} onClick={primary.run}
                      className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3 text-[15px] font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark sm:flex-none sm:px-6">
                      {busy ? "Memproses…" : primary.label}
                      {!busy && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />}
                    </button>
                    {menu}
                  </div>
                  <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{primary.hint}</p>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Tidak ada langkah berikutnya untuk jadwal ini.</p>
                  {menu}
                </div>
              )}
              {cardNotice[s.id] && (
                <p role="status" className={cx(
                  "mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold leading-relaxed",
                  cardNotice[s.id].ok
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200",
                )}>
                  {cardNotice[s.id].ok
                    ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                  <span>{cardNotice[s.id].text}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  const agendaEmpty = sections.every((sec) => sec.rows.length === 0);

  return (
    <Shell>
      <PageTitle title="Jadwal Pekerjaan"
        subtitle="Agenda hari ini, besok, dan 7 hari ke depan. Tekan langkah berikutnya pada kartu untuk update status."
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
          <div key={k.label} className="rise-in flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-soft dark:border-slate-800 dark:bg-slate-900 sm:p-4">
            <span className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white", k.grad)}>
              <k.icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-2xl font-extrabold leading-none tracking-tight text-navy-700 dark:text-slate-50">{k.value}</span>
              <span className="mt-1 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">{k.label}</span>
              <span className="mt-0.5 block truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400" title={k.sub}>{k.sub}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl px-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)}
            className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 accent-[#2563eb]" />
          Tampilkan jadwal dibatalkan
        </label>
        <SortMenu label="Jadwal" columns={sortColumns} sort={sortPref.sort}
          onToggle={sortPref.toggle} onReset={sortPref.reset}
          hint="Kelompok Terlewat, Hari Ini, Besok, dan tanggal berikutnya tetap; urutan berlaku di dalam tiap kelompok."
          notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
        {selectedDate && (
          <button type="button" onClick={() => setSelectedDate(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-navy-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-600">
            <X className="h-3.5 w-3.5" /> {formatDateLongId(selectedDate)} — tampilkan semua
          </button>
        )}
      </div>

      <ErrorBox text={actionError} />
      {lastNotice && (
        <div role="status" className="mt-4 flex items-start gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold leading-relaxed text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{lastNotice}</span>
          <button type="button" aria-label="Tutup pemberitahuan" onClick={() => setLastNotice("")}
            className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:bg-emerald-900/50">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}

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
                  <h2 className={cx("text-lg font-extrabold tracking-tight", sec.tone === "amber" ? "text-amber-700 dark:text-amber-300" : "text-navy-700 dark:text-slate-50")}>
                    {sec.title}
                  </h2>
                  {sec.subtitle && <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">{sec.subtitle}</p>}
                </div>
                <span className={cx(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold",
                  sec.tone === "amber" ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200" : "bg-navy-50 dark:bg-navy-800/60 text-navy-700 dark:text-slate-50",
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
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" aria-label="Bulan sebelumnya" onClick={() => moveMonth(-1)}
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <p className="text-center font-extrabold text-navy-700 dark:text-slate-50">{BULAN[cursor.month]} {cursor.year}</p>
              <button type="button" aria-label="Bulan berikutnya" onClick={() => moveMonth(1)}
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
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
                    "flex min-h-[48px] flex-col items-center justify-center rounded-xl px-0.5 py-1 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                    selectedDate === cell.iso
                      ? "bg-navy-700 text-white shadow-soft"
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
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Terlewat</span>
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

      {hapusPermanenWorkId && (
        <HapusPermanenModal workId={hapusPermanenWorkId}
          onClose={() => setHapusPermanenWorkId("")}
          onDeleted={(text) => { setActionError(""); setLastNotice(text); }} />
      )}
      {editing && (
        <ScheduleForm initial={editing} reactivateOnSave={reactivate} rescheduleFrom={rescheduleFrom}
          onClose={() => { setEditing(null); setReactivate(false); setRescheduleFrom(null); }} />
      )}
      {sparepartFor && (
        <Modal title="Menunggu Sparepart" onClose={() => setSparepartFor(null)}>
          <form onSubmit={submitSparepart} className="space-y-4">
            <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm font-semibold leading-relaxed text-violet-900 dark:bg-violet-950/40 dark:text-violet-100">
              {sparepartFor.title}. Isi sparepart yang ditunggu supaya statusnya jelas di kartu dan pengingat estimasi jalan. Estimasi yang sudah lewat tetap bisa diperbarui; tanggal mundur boleh untuk riwayat.
            </p>
            <Field label="Sparepart apa">
              <input required value={spareForm.name} onChange={(e) => setSpareForm({ ...spareForm, name: e.target.value })} className={inputCls} placeholder="cth. Maintenance box Epson L6490" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Status pesan">
                <select value={spareForm.status} onChange={(e) => setSpareForm({ ...spareForm, status: e.target.value as SparepartOrderStatus })} className={inputCls}>
                  {SPAREPART_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="Estimasi datang">
                <input type="date" required value={spareForm.eta} onChange={(e) => setSpareForm({ ...spareForm, eta: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Estimasi selesai" optional>
                <input type="date" value={spareForm.estimatedDone} onChange={(e) => setSpareForm({ ...spareForm, estimatedDone: e.target.value })} className={inputCls} />
              </Field>
            </div>
            <ErrorBox text={spareError} />
            <FormActions>
              <Btn type="submit" variant="navy" disabled={busyId === sparepartFor.id} className="flex-1">{busyId === sparepartFor.id ? "Menyimpan…" : "Simpan Menunggu Sparepart"}</Btn>
              <Btn variant="outline" onClick={() => setSparepartFor(null)}>Batal</Btn>
            </FormActions>
          </form>
        </Modal>
      )}
    </Shell>
  );
}

export default function JadwalPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><JadwalInner /></Suspense>;
}
