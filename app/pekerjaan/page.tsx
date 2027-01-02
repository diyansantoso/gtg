"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Ban, CheckCircle2, Clock3, FileText, MoreVertical, PackageCheck, Pencil, Plus, RotateCcw, Search, Trash2, Wrench } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle, } from "../../components/ui";
import { ClientPicker } from "../../components/ClientPicker";
import { PEKERJAAN_VIEW_MODES, ViewModePicker, useViewMode } from "../../components/ViewMode";
import { invoiceSummary, useStore } from "../../lib/store";
import { buildPerluPerhatian } from "../../lib/perlu-perhatian";
import { PerluPerhatianPanel } from "../../components/PerluPerhatianPanel";
import { clientDisplayName } from "../../lib/client";
import { guestForWork } from "../../lib/schedule-guest";
import { effectiveFlow, JOB_TYPES, SPAREPART_STATUS_LABEL, SPAREPART_STATUS_OPTIONS, WARRANTY_CLAIM_LABEL, WARRANTY_CLAIM_OPTIONS, WORK_FLOW_LABEL, WORK_FLOW_OPTIONS, WORK_STATUS_OPTIONS, type SparepartOrderStatus, type WarrantyClaimStatus, type WorkFlowStatus, type WorkRecord, type WorkStatus } from "../../lib/types";
import { cashAmount, formatDateId, formatRp, invoiceNoLabel, rabNoLabel, receiptNoLabel, todayISO } from "../../lib/utils";
import { lateDays, lateLabel } from "../../lib/terlewat";
import { GarisWaktuTahap } from "../../components/GarisWaktuTahap";
import { linkedInvoiceForWork, linkedRabForWork, latestReceiptForWork, linkedReceiptForWork, linkedScheduleForWork } from "../../lib/durasi-tahap";
import { parseWorkshopMode } from "../../lib/workshop-mode";
import { SortMenu, SortableTh, useSortPreference } from "../../components/SortControls";
import { LinkedWorkNav, type LinkedNavItem } from "../../components/LinkedWorkNav";
import { HapusPermanenModal } from "../../components/HapusPermanenModal";
import { StepperProgres } from "../../components/StepperProgres";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";
import { selesaiTuntasInfo } from "../../lib/selesai-tuntas";
import { SelesaiTuntasLabel } from "../../components/SelesaiTuntasLabel";
import { receiptSyncLabel } from "../../lib/receipt-flow";
import { HasilPemeriksaanPanel } from "../../components/HasilPemeriksaanPanel";
import { MenungguForm } from "../../components/MenungguForm";
import { MAIN_STATUS_STEPS, simpleStatus } from "../../lib/workflow-simple";
import { CatatanMasalahPanel } from "../../components/CatatanMasalahPanel";
import { LaporanHasilPanel } from "../../components/LaporanHasilPanel";
import { problemSummaryLine } from "../../lib/catatan-masalah";
import type { WaitingKind } from "../../lib/types";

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

/** Progres ringkas kartu: 6 status utama workflow simple. */
const FLOW_STEPS = MAIN_STATUS_STEPS;

function PekerjaanInner() {
  const { db, user, schedulesError, stageError, saveWork, deleteWork, setWorkStatus, setWorkFlow, completeSchedule } = useStore();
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
  const [lastNotice, setLastNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [openMenuId, setOpenMenuId] = useState("");
  const [cardNotice, setCardNotice] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [completed, setCompleted] = useState<{ workId: string; title: string } | null>(null);
  const [menungguFor, setMenungguFor] = useState<{ work: WorkRecord; kind?: WaitingKind } | null>(null);
  const [detailFor, setDetailFor] = useState<WorkRecord | null>(null);
  const [detailTab, setDetailTab] = useState("Ringkasan");
  const [hapusPermanenFor, setHapusPermanenFor] = useState<WorkRecord | null>(null);
  const handledSchedule = useRef<string | null>(null);
  const [highlightId, setHighlightId] = useState("");
  const handledKartu = useRef<string | null>(null);

  // Ketukan baris Perlu Perhatian (?kartu=<id>): buka tab papan
  // kartunya, gulir ke kartu, beri cincin sorot sesaat.
  useEffect(() => {
    const id = params.get("kartu");
    if (!id || handledKartu.current === id) return;
    const work = db.work.find((w) => w.id === id);
    if (!work) return;
    handledKartu.current = id;
    if (params.get("detail") === "1") {
      setDetailFor(work);
      const tabParam = params.get("tab");
      if (tabParam === "masalah") setDetailTab("Masalah & Hasil");
      else if (tabParam === "laporan") setDetailTab("Laporan Hasil");
      else if (tabParam === "riwayat") setDetailTab("Riwayat Proses");
    }
    if (work.status !== "batal") setTab(work.status);
    setHighlightId(id);
    const timer = setTimeout(() => {
      document.getElementById(`kartu-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
    const clear = setTimeout(() => setHighlightId(""), 4000);
    return () => { clearTimeout(timer); clearTimeout(clear); };
  }, [params, db.work]);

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
  // Kartu pelanggan umum: nama/WA dibaca dari jadwal terhubung
  // (kolom resmi guest_name/guest_whatsapp), bukan salinan di kartu.
  const workClientName = (w: WorkRecord): string => {
    if (w.client_id) return clientName(w.client_id);
    const guest = guestForWork(db.schedules, w.id);
    return guest ? `${guest.name} (Pelanggan Umum)` : clientName(w.client_id);
  };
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
    // Biaya manual lama tidak ditampilkan di kartu (membingungkan);
    // tetap tersimpan dan tampil sebagai riwayat di form Edit.
    return { amount: null, label: "Harga via RAB / Invoice" };
  }
  const sortColumns: SortColumn<WorkRecord>[] = [
    { key: "pekerjaan", label: "Pekerjaan", value: (w) => w.description },
    { key: "pelanggan", label: "Pelanggan", value: (w) => workClientName(w) === "-" ? null : workClientName(w) },
    { key: "tanggal", label: "Tanggal", kind: "tanggal", value: (w) => w.work_date },
    { key: "status", label: "Status", ascLabel: "Menunggu dulu", descLabel: "Batal dulu", value: (w) => statusRank(["menunggu", "proses", "selesai", "batal"], w.status) },
    { key: "harga", label: "Harga RAB/Invoice", kind: "angka", alignRight: true, value: (w) => linkedPrice(w).amount },
  ];
  const sortPref = useSortPreference("pekerjaan", sortColumns);
  const filtered = useMemo(() => db.work.filter((w) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [w.description, w.job_type, w.device || "", w.complaint || "", w.sparepart_name || "", w.origin_work_id ? "komplain garansi" : "", workClientName(w), guestForWork(db.schedules, w.id)?.whatsapp || ""].join(" ").toLowerCase().includes(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [db.work, db.clients, db.schedules, search]);

  const byStatus = useMemo(() => {
    const map: Record<WorkStatus, WorkRecord[]> = { menunggu: [], proses: [], selesai: [], batal: [] };
    filtered.forEach((w) => { (map[w.status] || map.menunggu).push(w); });
    // Bawaan antrean: yang paling lama menunggu/proses di atas;
    // selesai: terbaru di atas. Pilihan Urutkan berlaku DI DALAM
    // kolom status papan, kelompok Menunggu/Proses/Selesai tetap.
    const asc = (a: WorkRecord, b: WorkRecord) =>
      a.work_date.localeCompare(b.work_date) || a.created_at.localeCompare(b.created_at);
    map.menunggu.sort(asc);
    map.proses.sort(asc);
    map.selesai.sort((a, b) => -asc(a, b));
    map.batal.sort((a, b) => -asc(a, b));
    if (sortPref.sort) {
      (Object.keys(map) as WorkStatus[]).forEach((status) => {
        map[status] = sortRows(map[status], sortColumns, sortPref.sort);
      });
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sortPref.sort]);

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

  async function moveFlow(w: WorkRecord, flow: WorkFlowStatus): Promise<boolean> {
    if (movingId) return false;
    setMovingId(w.id); setError(""); setOpenMenuId("");
    setCardNotice((prev) => ({ ...prev, [w.id]: { ok: true, text: `Memproses: ${WORK_FLOW_LABEL[flow]}…` } }));
    const res = await setWorkFlow(w.id, flow);
    setMovingId(null);
    if (!res.ok) {
      setCardNotice((prev) => ({ ...prev, [w.id]: { ok: false, text: `Gagal: ${res.error || "status alur tidak bisa diubah."}` } }));
    } else {
      setCardNotice((prev) => ({ ...prev, [w.id]: { ok: true, text: `Berhasil: sekarang ${WORK_FLOW_LABEL[flow]}.` } }));
      const board = flow === "selesai" || flow === "invoice_dibuat" ? "selesai"
        : ["booking", "survey", "rab_dibuat", "menunggu_persetujuan_rab", "rab_disetujui", "ditunda"].includes(flow) ? "menunggu" : "proses";
      setTab(board as BoardStatus);
    }
    return res.ok;
  }

  /** RAB aktif satu-satunya untuk kartu ini (batal tidak menghalangi). */
  function linkedRab(w: WorkRecord) {
    return linkedRabForWork(db.rabs, w) || undefined;
  }
  function linkedInvoice(w: WorkRecord) {
    return linkedInvoiceForWork(db.invoices, w.id) || undefined;
  }
  function linkedReceipts(w: WorkRecord) {
    return db.receipts.filter((r) => r.work_record_id === w.id);
  }
  function openMenunggu(w: WorkRecord, kind?: WaitingKind) {
    setOpenMenuId("");
    setMenungguFor({ work: w, kind });
  }
  /** Status utama + substatus workflow simple untuk kartu ini. */
  function simpleOf(w: WorkRecord) {
    return simpleStatus({
      work: w, invoice: linkedInvoiceForWork(db.invoices, w.id),
      items: db.items, payments: db.payments, schedules: db.schedules,
      receipts: db.receipts, rab: linkedRab(w) || null,
    });
  }
  /**
   * Panel Perlu Perhatian aktif (Tahap E): logika bersama Beranda —
   * jadwal hari ini belum berangkat, sparepart/estimasi lewat,
   * invoice jatuh tempo netral (admin), stok (admin). Teknisi hanya
   * melihat data buatannya sendiri dari store.
   */
  const alerts = useMemo(
    () => buildPerluPerhatian(db, { today: todayISO(), isAdmin: user?.role === "admin" }),
    [db, user?.role],
  );

  /**
   * Satu Langkah berikutnya yang jelas (pola halaman Jadwal).
   * Button yang tidak perlu tidak ditampilkan: pilihan lain masuk
   * menu titik tiga. Saat Dikerjakan ada dua hasil sejajar.
   */
  function nextStep(w: WorkRecord): { label: string; hint: string; run: () => void } | null {
    const flow = effectiveFlow(w);
    const invoice = linkedInvoice(w);
    if (w.status === "batal") return { label: "Pulihkan ke Menunggu", hint: "Kartu batal dikembalikan ke antrean Menunggu.", run: () => void move(w, "menunggu") };
    const isClaim = Boolean(w.origin_work_id);
    switch (flow) {
      case "booking":
      case "survey":
        return isClaim
          ? { label: "Jadwalkan Kunjungan Lagi", hint: "Komplain garansi siap dikunjungi lagi ke lokasi pelanggan.", run: () => void moveFlow(w, "terjadwal") }
          : { label: "Jadwalkan Keluar", hint: "Pekerjaan siap dijadwalkan keluar. Perlu penawaran dulu? Buat RAB dari menu titik tiga.", run: () => void moveFlow(w, "terjadwal") };
      case "rab_dibuat":
        return { label: "Kirim RAB ke Pelanggan", hint: "Sesudah terkirim, status menunggu persetujuan pelanggan.", run: () => void moveFlow(w, "menunggu_persetujuan_rab") };
      case "menunggu_persetujuan_rab":
        return { label: "RAB Disetujui", hint: "Tekan hanya sesudah pelanggan menyetujui RAB.", run: () => void moveFlow(w, "rab_disetujui") };
      case "rab_disetujui":
        return { label: "Jadwalkan Keluar", hint: "RAB disetujui, pekerjaan boleh dijadwalkan keluar.", run: () => void moveFlow(w, "terjadwal") };
      case "terjadwal":
        return { label: "Berangkat Sekarang", hint: "Tekan saat mulai perjalanan ke lokasi.", run: () => void moveFlow(w, "berangkat") };
      case "berangkat":
        return { label: "Sampai & Mulai Dikerjakan", hint: "Tekan saat tiba dan mulai mengerjakan di lokasi.", run: () => void moveFlow(w, "dikerjakan_lokasi") };
      case "menunggu_sparepart":
        return { label: "Sparepart Datang", hint: `${w.sparepart_name || "Sparepart"} sudah tiba? Tekan untuk lanjut mengerjakan${linkedReceipts(w).length ? " di workshop" : " di lokasi"}.${w.sparepart_eta && w.sparepart_eta < todayISO() ? " Estimasi datang sudah lewat, tombol ini tetap jalan." : ""}`,
          run: () => void moveFlow(w, linkedReceipts(w).length ? "barang_workshop" : "dikerjakan_lokasi") };
      case "barang_workshop":
        return { label: "Siap Diantar", hint: "Barang selesai di workshop dan siap diantar kembali.", run: () => void moveFlow(w, "siap_diantar") };
      case "siap_diantar": {
        const antar = linkedScheduleForWork(db.schedules, w.id, "antar_kembali");
        return antar
          ? { label: "Lihat Jadwal Antar Kembali", hint: `Jadwal antar kembali sudah ada ${formatDateId(antar.scheduled_date)}.`, run: () => router.push(`/jadwal?tanggal=${antar.scheduled_date}`) }
          : { label: "Jadwal Antar Kembali", hint: "Atur jadwal antar kembali ke pelanggan.", run: () => void moveFlow(w, "terjadwal") };
      }
      case "pelanggan_datang":
        return { label: "Mulai Dikerjakan di Workshop", hint: "Pelanggan sudah datang ke Workshop GTG; device ditinggal buat Tanda Terima Terhubung dari menu.", run: () => void moveFlow(w, "dikerjakan_workshop") };
      case "dikerjakan_workshop": {
        const datang = linkedScheduleForWork(db.schedules, w.id, "datang_workshop");
        return parseWorkshopMode(datang?.description) === "ditunggu"
          ? { label: "Selesai — Pelanggan Menunggu", hint: "Pekerjaan beres, pelanggan menunggu di Workshop GTG. Tanpa Tanda Terima, tanpa Siap Diambil.", run: () => void moveFlow(w, "selesai") }
          : { label: "Siap Diambil", hint: "Pekerjaan selesai, barang siap diambil pelanggan di Workshop GTG.", run: () => void moveFlow(w, "siap_diambil") };
      }
      case "siap_diambil":
        return { label: "Diambil Pelanggan", hint: "Tekan saat barang diserahkan ke pelanggan.", run: () => void moveFlow(w, "diambil_pelanggan") };
      case "diambil_pelanggan":
        return { label: "Selesaikan Pekerjaan", hint: "Barang sudah diambil; tutup pekerjaan ini.", run: () => void moveFlow(w, "selesai") };
      case "kunjungan_lagi":
        return { label: "Jadwalkan Lagi", hint: "Perlu kunjungan berikutnya ke lokasi.", run: () => void moveFlow(w, "terjadwal") };
      case "ditunda":
        return { label: "Selesai Menunggu — Jadwalkan Kunjungan Lagi",
          hint: w.waiting_next_step?.trim() || "Yang ditunggu sudah selesai? Jadwalkan kunjungan berikutnya.",
          run: () => void moveFlow(w, "terjadwal") };
      case "selesai":
      case "invoice_dibuat":
        return invoice
          ? { label: `Lihat Invoice ${invoiceNoLabel(invoice.no)}`, hint: `Invoice ${invoiceNoLabel(invoice.no)} sudah terhubung ke kartu ini.`, run: () => router.push(`/invoice/detail/${invoice.id}`) }
          : isClaim && w.warranty_status === "berlaku"
            ? { label: "Buat Invoice Garansi Rp0", hint: "Garansi berlaku: invoice terisi layanan garansi Rp0.", run: () => router.push(`/invoice/baru?work=${w.id}`) }
            : isClaim
              ? { label: "Buat Invoice Tambahan", hint: "Luar garansi/perlu cek: isi item tambahan dari katalog Produk & Jasa.", run: () => router.push(`/invoice/baru?work=${w.id}`) }
              : { label: "Buat Invoice", hint: "Pekerjaan selesai, buat invoice dari kartu ini.", run: () => router.push(`/invoice/baru?work=${w.id}`) };
      default:
        return null;
    }
  }

  async function removeWork(w: WorkRecord) {
    const inv = linkedInvoice(w);
    if (!confirm(`Hapus pekerjaan "${w.description}"? Kartu tes atau riwayat dicatat belakangan akan hilang permanen beserta jadwalnya.${inv ? ` Invoice ${invoiceNoLabel(inv.no)} TIDAK ikut terhapus; invoice tetap utuh dan kembali Belum Terhubung, pembayaran/kas/stoknya tidak berubah.` : ""} Kartu riwayat nyata lain akan ditolak dengan sebabnya.`)) return;
    setError(""); setLastNotice("");
    setCardNotice((prev) => ({ ...prev, [w.id]: { ok: true, text: "Memproses penghapusan pekerjaan…" } }));
    const res = await deleteWork(w.id);
    if (!res.ok) setCardNotice((prev) => ({ ...prev, [w.id]: { ok: false, text: `Tidak dihapus: ${res.error || "pekerjaan tidak bisa dihapus."}` } }));
    else setLastNotice(`Berhasil: pekerjaan "${w.description}" dihapus.`);
  }

  /** Menu titik tiga: Edit, RAB, Invoice, pilihan jarang, Hapus. */
  function cardMenu(w: WorkRecord) {
    const flow = effectiveFlow(w);
    const rab = linkedRab(w);
    const invoice = linkedInvoice(w);
    const itemCls = "flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand dark:text-slate-200 dark:hover:bg-slate-800";
    return (
      <div className="relative shrink-0">
        <button type="button" aria-label={`Menu lain untuk pekerjaan ${w.description}`} title="Menu lain: edit, dokumen, hapus" aria-haspopup="menu" aria-expanded={openMenuId === w.id}
          onClick={() => setOpenMenuId(openMenuId === w.id ? "" : w.id)}
          className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
          <MoreVertical className="h-5 w-5" aria-hidden />
        </button>
        {openMenuId === w.id && (
          <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-30 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-lift dark:border-slate-700 dark:bg-slate-900">
            <button type="button" role="menuitem" onClick={() => { setOpenMenuId(""); setDetailFor(w); }} className={itemCls}>
              <FileText className="h-4 w-4 shrink-0" aria-hidden /> Detail Kartu &amp; Dokumen
            </button>
            <button type="button" role="menuitem" onClick={() => { setOpenMenuId(""); setEditing(w); }} className={itemCls}>
              <Pencil className="h-4 w-4 shrink-0" aria-hidden /> Edit Pekerjaan
            </button>
            {(() => {
              const sched = db.schedules.filter((x) => x.work_record_id === w.id && x.status !== "batal")
                .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
              return sched ? (
                <Link href={`/jadwal?tanggal=${sched.scheduled_date}`} role="menuitem" onClick={() => setOpenMenuId("")}
                  title={`Lihat jadwal kartu ini pada ${formatDateId(sched.scheduled_date)}`}
                  className={itemCls}>
                  <Clock3 className="h-4 w-4 shrink-0" aria-hidden /> Lihat Jadwal {formatDateId(sched.scheduled_date)}
                </Link>
              ) : null;
            })()}
            {linkedReceiptForWork(db.receipts, w.id) ? (
              <Link href={`/tanda-terima/detail/${linkedReceiptForWork(db.receipts, w.id)!.id}`} role="menuitem" onClick={() => setOpenMenuId("")} className={itemCls}>
                <PackageCheck className="h-4 w-4 shrink-0" aria-hidden /> Lihat Tanda Terima {receiptNoLabel(linkedReceiptForWork(db.receipts, w.id)!.no)}
              </Link>
            ) : (flow === "barang_workshop" || flow === "menunggu_sparepart") && w.status !== "batal" && (
              <Link href={`/tanda-terima/baru?work=${w.id}`} role="menuitem" onClick={() => setOpenMenuId("")} className={itemCls}>
                <PackageCheck className="h-4 w-4 shrink-0" aria-hidden /> Buat Tanda Terima Terhubung
              </Link>
            )}
            {(flow === "menunggu_sparepart" || flow === "ditunda") && (
              <button type="button" role="menuitem" onClick={() => openMenunggu(w)} className={itemCls}>
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden /> Ubah Menunggu / Estimasi
              </button>
            )}
            {rab ? (
              <Link href={`/rab/detail/${rab.id}`} role="menuitem" onClick={() => setOpenMenuId("")} className={itemCls}>
                <FileText className="h-4 w-4 shrink-0" aria-hidden /> Lihat RAB {rabNoLabel(rab.no)} ({rab.status})
              </Link>
            ) : w.status !== "batal" && flow !== "selesai" && flow !== "invoice_dibuat" && (
              <Link href={`/rab/baru?work=${w.id}`} role="menuitem" onClick={() => setOpenMenuId("")} className={itemCls}>
                <FileText className="h-4 w-4 shrink-0" aria-hidden /> RAB dari Kartu Ini
              </Link>
            )}
            {invoice ? (
              <Link href={`/invoice/detail/${invoice.id}`} role="menuitem" onClick={() => setOpenMenuId("")} className={itemCls}>
                <FileText className="h-4 w-4 shrink-0" aria-hidden /> Lihat Invoice {invoiceNoLabel(invoice.no)}
              </Link>
            ) : w.status !== "batal" && (
              <Link href={`/invoice/baru?work=${w.id}`} role="menuitem" onClick={() => setOpenMenuId("")} className={itemCls}>
                <FileText className="h-4 w-4 shrink-0" aria-hidden /> Buat Invoice
              </Link>
            )}
            {!w.origin_work_id && (flow === "selesai" || flow === "invoice_dibuat") && (
              <button type="button" role="menuitem" onClick={() => { setOpenMenuId(""); setEditing({
                work_date: todayISO(), client_id: w.client_id, job_type: w.job_type,
                device: w.device, status: "menunggu", flow_status: "booking",
                description: `Komplain garansi: ${w.description}`,
                origin_work_id: w.id, complaint: "", warranty_status: "perlu_cek", warranty_until: null,
                notes: w.notes,
              }); }} className={itemCls}>
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden /> Komplain Garansi
              </button>
            )}
            {flow !== "selesai" && flow !== "invoice_dibuat" && flow !== "ditunda" && w.status !== "batal" && (
              <button type="button" role="menuitem" disabled={!!movingId} onClick={() => openMenunggu(w)} className={itemCls}>
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden /> Menunggu (Owner/Alat/Jadwal Ulang)
              </button>
            )}
            {flow === "dikerjakan_lokasi" && (
              <button type="button" role="menuitem" disabled={!!movingId} onClick={() => void moveFlow(w, "kunjungan_lagi")} className={itemCls}>
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden /> Kunjungan Lagi
              </button>
            )}
            {flow === "siap_diantar" && (
              <button type="button" role="menuitem" disabled={!!movingId} onClick={() => void moveFlow(w, "selesai")} className={itemCls}>
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden /> Sudah Diantar
              </button>
            )}
            {w.status !== "batal" && (
              <button type="button" role="menuitem" disabled={!!movingId}
                onClick={() => { setOpenMenuId(""); if (confirm("Batalkan pekerjaan ini? Kartu pindah ke Batal dan bisa dipulihkan.")) void move(w, "batal"); }}
                className={`${itemCls} text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40`}>
                <Ban className="h-4 w-4 shrink-0" aria-hidden /> Batalkan Pekerjaan
              </button>
            )}
            <button type="button" role="menuitem" disabled={!!movingId}
              onClick={() => { setOpenMenuId(""); void removeWork(w); }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 dark:text-red-300 dark:hover:bg-red-950/40">
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden /> Hapus Pekerjaan
            </button>
            {user?.role === "admin" && (
              <button type="button" role="menuitem" disabled={!!movingId}
                onClick={() => { setOpenMenuId(""); setHapusPermanenFor(w); }}
                title="Khusus admin: hapus permanen data salah/tes termasuk status Selesai, dengan pratinjau dan ketik HAPUS"
                className="flex min-h-[48px] w-full items-center gap-3 bg-red-50 px-4 py-3 text-left text-sm font-extrabold text-red-800 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/70">
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden /> Hapus Permanen (Admin)
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  /** Panel Status sekarang: 6 status utama + substatus + keterangan
   * 1 baris + langkah berikutnya (workflow simple). Detail lama
   * tetap di tab Detail. */
  function statusPanel(w: WorkRecord, compact = false) {
    const flow = effectiveFlow(w);
    const simple = simpleOf(w);
    const stepIdx = Math.max(simple.stepIndex, 0);
    const rab = linkedRab(w);
    const sched = db.schedules.filter((x) => x.work_record_id === w.id && x.status === "terjadwal")
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
    return (
      <div className={`${compact ? "mt-2 px-3 py-2.5" : "mt-3 px-3.5 py-3"} rounded-2xl bg-navy-50 dark:bg-navy-800/50`}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Status sekarang:{" "}
          <strong className="text-[15px] font-extrabold text-navy-700 dark:text-slate-50">
            {simple.label}
          </strong>
        </p>
        {simple.noteLine && (
          <p className="mt-1 line-clamp-2 text-[13px] font-semibold leading-relaxed text-slate-600 dark:text-slate-300">{simple.noteLine}</p>
        )}
        {problemSummaryLine(db.workProblems, w.id) && (
          <p className="mt-1 line-clamp-2 text-[13px] font-semibold leading-relaxed text-slate-600 dark:text-slate-300">
            {problemSummaryLine(db.workProblems, w.id)}{" "}
            <button type="button" onClick={() => { setDetailFor(w); setDetailTab("Masalah & Hasil"); }}
              className="font-extrabold text-brand underline-offset-2 hover:underline dark:text-sky-300">
              Buka Catatan Masalah
            </button>
          </p>
        )}
        {simple.nextHint && w.status !== "batal" && (
          <p className="mt-1 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            Langkah berikutnya: <span className="font-bold text-slate-700 dark:text-slate-200">{simple.nextHint}</span>
          </p>
        )}
        {!compact && (
          <ol className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6" aria-label={`Progres pekerjaan: tahap ${FLOW_STEPS[stepIdx]} dari ${FLOW_STEPS.length}`}>
            {FLOW_STEPS.map((label, i) => (
              <li key={label} aria-current={i === stepIdx ? "step" : undefined} className="min-w-0">
                <span className={`block h-1.5 rounded-full ${w.status === "batal" ? "bg-slate-300 dark:bg-slate-600" : i <= stepIdx ? "bg-teal-600 dark:bg-teal-400" : "bg-slate-300 dark:bg-slate-700"}`} aria-hidden />
                <span className={`mt-1.5 block text-[11px] leading-tight ${i === stepIdx ? "font-extrabold text-navy-700 dark:text-slate-50" : i < stepIdx ? "font-bold text-teal-800 dark:text-teal-300" : "font-semibold text-slate-500 dark:text-slate-400"}`}>{label}</span>
              </li>
            ))}
          </ol>
        )}
        {["barang_workshop", "menunggu_sparepart", "siap_diantar", "pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan", "selesai", "invoice_dibuat"].includes(flow) && (() => {
          const dibawa = (db.workStageEvents || [])
            .filter((e) => e.work_record_id === w.id && e.stage === "barang_workshop")
            .sort((a, b) => String(b.occurred_at).localeCompare(String(a.occurred_at)))[0];
          const oleh = dibawa?.created_by
            ? db.profiles.find((x) => x.id === dibawa.created_by)?.name : null;
          const receipt = latestReceiptForWork(db.receipts, w.id);
          const receiptLabel = receipt ? receiptSyncLabel({ receipt, work: w, schedules: db.schedules.filter((x) => x.work_record_id === w.id), events: (db.workStageEvents || []).filter((e) => e.work_record_id === w.id) }) : "";
          return (
            <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="font-extrabold">
                {receipt ? `${receiptLabel} · Tanda Terima ${receiptNoLabel(receipt.no)} sync kartu` : "Barang di Workshop GTG"}
              </p>
              <p className="mt-0.5 font-semibold">
                Lokasi barang sekarang: Workshop GTG
                {dibawa ? ` · dibawa ${formatDateId(dibawa.occurred_at.slice(0, 10))} ${new Date(dibawa.occurred_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}${oleh ? ` oleh ${oleh}` : ""}` : ""}
                . Riwayat lengkapnya di Detail Kartu &amp; Dokumen.
              </p>
              {!receipt && w.status !== "batal" && parseWorkshopMode(linkedScheduleForWork(db.schedules, w.id, "datang_workshop")?.description) !== "ditunggu" && (
                <Link href={`/tanda-terima/baru?work=${w.id}`}
                  title="Buat tanda terima barang titipan terhubung kartu ini"
                  className="mt-2 inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-amber-500 bg-white px-3.5 py-2 text-sm font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:bg-slate-900 dark:text-amber-100">
                  <PackageCheck className="h-4 w-4" aria-hidden /> Buat Tanda Terima Terhubung
                </Link>
              )}
            </div>
          );
        })()}
        {(flow === "barang_workshop" || flow === "dikerjakan_workshop") && w.status !== "batal" && (
          <HasilPemeriksaanPanel work={w}
            mode={flow === "barang_workshop" ? "antar" : parseWorkshopMode(linkedScheduleForWork(db.schedules, w.id, "datang_workshop")?.description) === "ditunggu" ? "ditunggu" : "diambil"}
            rabHref={linkedRab(w) ? `/rab/detail/${linkedRab(w)!.id}` : `/rab/baru?work=${w.id}`}
            rabLabel={linkedRab(w) ? `Lihat RAB ${rabNoLabel(linkedRab(w)!.no)}` : "Buat RAB Penggantian Part"}
            rabApproved={linkedRab(w)?.status === "disetujui"}
            onSparepart={() => openMenunggu(w, "sparepart")}
            onSave={async (patch, notice) => { const res = await saveWork({ ...w, ...patch }); if (res.ok) setCardNotice((prev) => ({ ...prev, [w.id]: { ok: true, text: notice } })); return res.ok; }} />
        )}
        {w.origin_work_id && (() => {
          const origin = db.work.find((x) => x.id === w.origin_work_id);
          return (
            <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="font-extrabold">Komplain Garansi · {WARRANTY_CLAIM_LABEL[w.warranty_status || "perlu_cek"] || "Perlu Cek Dulu"}{w.warranty_until ? ` · sampai ${formatDateId(w.warranty_until)}` : ""}</p>
              {w.complaint && <p className="mt-0.5">Keluhan: {w.complaint}</p>}
              {origin && <p className="mt-0.5 font-semibold">Asal: {origin.description} · {formatDateId(origin.work_date)} (riwayat asal utuh)</p>}
            </div>
          );
        })()}
        {flow === "menunggu_sparepart" && (
          <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <p className="font-extrabold">Menunggu Sparepart: {w.sparepart_name || "-"}</p>
            <p className="mt-0.5">{SPAREPART_STATUS_LABEL[w.sparepart_status || ""] || "Status pesan belum dicatat"}{w.sparepart_eta ? ` · estimasi datang ${formatDateId(w.sparepart_eta)}` : ""}{w.estimated_done ? ` · estimasi selesai ${formatDateId(w.estimated_done)}` : ""}</p>
            {w.sparepart_eta && w.sparepart_eta < todayISO() && (
              <p className="mt-1 font-semibold">Estimasi datang sudah lewat ({lateLabel(lateDays(w.sparepart_eta, todayISO())).toLowerCase().replace("dari rencana", "dari estimasi")}). Tetap bisa diperbarui, atau tekan Sparepart Datang bila sudah tiba.</p>
            )}
            <button type="button" onClick={() => openMenunggu(w)}
              className="mt-2 inline-flex min-h-[48px] items-center rounded-xl border-2 border-violet-500 bg-white px-3.5 py-2 text-sm font-extrabold text-violet-800 hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-slate-900 dark:text-violet-200">
              Ubah Menunggu / Estimasi
            </button>
          </div>
        )}
        {flow !== "menunggu_sparepart" && flow !== "selesai" && flow !== "invoice_dibuat" && w.status !== "batal"
          && w.estimated_done && w.estimated_done < todayISO() && (
          <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <p className="font-semibold">Estimasi selesai {formatDateId(w.estimated_done)} sudah lewat. Pekerjaan tetap bisa dilanjutkan dan estimasinya diperbarui.</p>
            <button type="button" onClick={() => setEditing(w)}
              className="mt-2 inline-flex min-h-[48px] items-center rounded-xl border-2 border-amber-500 bg-white px-3.5 py-2 text-sm font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:bg-slate-900 dark:text-amber-100">
              Perbarui Estimasi
            </button>
          </div>
        )}
        {(() => {
          const invoice = linkedInvoice(w);
          const receipt = linkedReceiptForWork(db.receipts, w.id);
          const jadwalTerakhir = sched || db.schedules
            .filter((x) => x.work_record_id === w.id && x.status !== "batal")
            .sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date))[0];
          const items: LinkedNavItem[] = [
            ...(jadwalTerakhir ? [{ kind: "jadwal" as const, label: `Lihat Jadwal ${formatDateId(jadwalTerakhir.scheduled_date)}`, href: `/jadwal?tanggal=${jadwalTerakhir.scheduled_date}`, title: `Jadwal terhubung kartu ini (${jadwalTerakhir.status})` }] : []),
            ...(rab ? [{ kind: "rab" as const, label: `Lihat RAB ${rabNoLabel(rab.no)}`, href: `/rab/detail/${rab.id}`, title: `RAB terhubung kartu ini (${rab.status})` }] : []),
            ...(invoice ? [{ kind: "invoice" as const, label: `Lihat Invoice ${invoiceNoLabel(invoice.no)}`, href: `/invoice/detail/${invoice.id}`, title: "Invoice terhubung kartu ini" }] : []),
            ...(receipt ? [{ kind: "tanda-terima" as const, label: `Lihat Tanda Terima ${receiptNoLabel(receipt.no)}`, href: `/tanda-terima/detail/${receipt.id}`, title: "Tanda terima terhubung kartu ini" }] : []),
          ];
          return items.length ? (
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Terhubung</p>
              <LinkedWorkNav items={items} label={`Dokumen terhubung pekerjaan ${w.description}`} />
            </div>
          ) : null;
        })()}
      </div>
    );
  }

  function cardNoticeBlock(w: WorkRecord) {
    const n = cardNotice[w.id];
    if (!n) return null;
    return (
      <p role="status" className={`mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold leading-relaxed ${n.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"}`}>
        {n.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Ban className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
        <span>{n.text}</span>
      </p>
    );
  }

  /** Langkah berikutnya: satu tombol, atau dua opsi sejajar saat Dikerjakan. */
  function nextStepBlock(w: WorkRecord, compact = false) {
    const flow = effectiveFlow(w);
    const busy = movingId === w.id;
    if (flow === "dikerjakan_lokasi" && w.status !== "batal") {
      return (
        <div className={compact ? "mt-2" : "mt-4 border-t border-slate-100 pt-4 dark:border-slate-800"}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-navy-700 dark:text-slate-50">Pilih hasil pekerjaan</p>
              {!compact && <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">Selesai di lokasi pelanggan, atau barang dibawa ke workshop?</p>}
            </div>
            {cardMenu(w)}
          </div>
          <div className="mt-3 grid gap-2.5">
            <button type="button" disabled={!!movingId} onClick={() => void moveFlow(w, "selesai")}
              className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-emerald-600 bg-emerald-50 px-4 py-3 text-left transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-emerald-500 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><CheckCircle2 className="h-5 w-5" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-[15px] font-extrabold leading-snug text-emerald-900 dark:text-emerald-100">{busy ? "Memproses…" : "Selesai di Lokasi"}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-emerald-800 dark:text-emerald-200">Pekerjaan beres, lanjut Buat Invoice</span>
              </span>
            </button>
            <button type="button" disabled={!!movingId} onClick={() => void moveFlow(w, "barang_workshop")}
              className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-amber-400 dark:bg-amber-950/40 dark:hover:bg-amber-950/70">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white"><Wrench className="h-5 w-5" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-[15px] font-extrabold leading-snug text-amber-900 dark:text-amber-100">{busy ? "Memproses…" : "Barang Dibawa ke Workshop"}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-amber-800 dark:text-amber-200">Sekali tekan: status Barang di Workshop, lokasi Workshop GTG, waktu + petugas tercatat</span>
              </span>
            </button>
            <button type="button" disabled={!!movingId} onClick={() => openMenunggu(w)}
              className="flex min-h-[64px] items-center gap-3 rounded-2xl border-2 border-violet-500 bg-violet-50 px-4 py-3 text-left transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-50 dark:border-violet-400 dark:bg-violet-950/40 dark:hover:bg-violet-950/70">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500 text-white"><Clock3 className="h-5 w-5" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-[15px] font-extrabold leading-snug text-violet-900 dark:text-violet-100">Menunggu</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-violet-800 dark:text-violet-200">Konfirmasi owner, alat tidak dibawa, sparepart, jadwal ulang — catat jenis, pihak, keterangan, follow-up</span>
              </span>
            </button>
          </div>
          {cardNoticeBlock(w)}
        </div>
      );
    }
    const step = nextStep(w);
    return (
      <div className={compact ? "mt-2" : "mt-4 border-t border-slate-100 pt-4 dark:border-slate-800"}>
        {!compact && <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Langkah berikutnya</p>}
        <div className="flex items-stretch gap-2.5">
          {step ? (
            <button type="button" disabled={!!movingId} onClick={step.run}
              className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3 text-[15px] font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark">
              {busy ? "Memproses…" : step.label}
              {!busy && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />}
            </button>
          ) : (
            <p className="flex flex-1 items-center text-sm font-semibold text-slate-600 dark:text-slate-300">Tidak ada langkah berikutnya.</p>
          )}
          {cardMenu(w)}
        </div>
        {step && !compact && <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">{step.hint}</p>}
        {cardNoticeBlock(w)}
      </div>
    );
  }

  function priceLine(w: WorkRecord) {
    const price = linkedPrice(w);
    if (price.amount == null) {
      return <p className="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">Harga via RAB / Invoice</p>;
    }
    return (
      <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{price.label}</span>
        <span className="whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{formatRp(price.amount)}</span>
      </p>
    );
  }

  function renderCard(w: WorkRecord, big = false) {
    return (
      <div key={w.id} id={`kartu-${w.id}`} draggable
        onDragStart={(e) => { setDragId(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.id); }}
        onDragEnd={() => { setDragId(null); setDropCol(null); }}
        className={`min-w-0 cursor-grab scroll-mt-40 rounded-3xl border border-slate-200/70 bg-white ${big ? "p-6" : "p-4"} shadow-card transition duration-200 hover:border-brand/30 dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark active:cursor-grabbing ${dragId === w.id ? "opacity-50" : ""} ${movingId === w.id ? "opacity-70" : ""} ${highlightId === w.id ? "ring-4 ring-amber-400/70" : ""}`}>
        <p className={`break-words font-extrabold leading-snug text-navy-700 dark:text-slate-50 ${big ? "text-lg" : "text-base"}`}>{w.description}</p>
        <p className="mt-1 break-words text-[13px] font-semibold leading-relaxed text-slate-600 dark:text-slate-300">
          {workClientName(w)} · {w.job_type}{w.device ? ` · ${w.device}` : ""}
        </p>
        <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{formatDateId(w.work_date)}</p>
        {w.notes && <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">{w.notes}</p>}
        {statusPanel(w)}
        {priceLine(w)}
        {nextStepBlock(w)}
      </div>
    );
  }

  /** Kartu ringkas di papan: pendek, status + langkah berikutnya tetap jelas. */
  function renderCompactCard(w: WorkRecord) {
    return (
      <div key={w.id} id={`kartu-${w.id}`} draggable
        onDragStart={(e) => { setDragId(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.id); }}
        onDragEnd={() => { setDragId(null); setDropCol(null); }}
        className={`min-w-0 cursor-grab scroll-mt-40 rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card transition duration-200 hover:border-brand/30 dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark active:cursor-grabbing ${dragId === w.id ? "opacity-50" : ""} ${movingId === w.id ? "opacity-70" : ""} ${highlightId === w.id ? "ring-4 ring-amber-400/70" : ""}`}>
        <p className="line-clamp-2 break-words text-sm font-extrabold leading-snug text-navy-700 dark:text-slate-50">{w.description}</p>
        <p className="mt-0.5 truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
          {workClientName(w)} · {formatDateId(w.work_date)}
        </p>
        {statusPanel(w, true)}
        {priceLine(w)}
        {nextStepBlock(w, true)}
      </div>
    );
  }

  // Daftar/tabel/kartu besar: bawaan urutan kelompok status;
  // pilihan Urutkan mengurutkan seluruh hasil filter.
  const allRows = sortPref.sort
    ? sortRows(filtered, sortColumns, sortPref.sort)
    : [...byStatus.menunggu, ...byStatus.proses, ...byStatus.selesai, ...byStatus.batal];

  function rowActions(w: WorkRecord) {
    const flow = effectiveFlow(w);
    if (flow === "dikerjakan_lokasi" && w.status !== "batal") {
      return (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" disabled={!!movingId} onClick={() => void moveFlow(w, "selesai")}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/40 dark:text-emerald-100">
            <CheckCircle2 className="h-4 w-4" aria-hidden /> Selesai di Lokasi
          </button>
          <button type="button" disabled={!!movingId} onClick={() => void moveFlow(w, "barang_workshop")}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:bg-amber-950/40 dark:text-amber-100">
            <Wrench className="h-4 w-4" aria-hidden /> Barang Dibawa ke Workshop
          </button>
          <button type="button" disabled={!!movingId} onClick={() => openMenunggu(w)}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-violet-500 bg-violet-50 px-3 py-2 text-xs font-extrabold text-violet-900 hover:bg-violet-100 disabled:opacity-50 dark:bg-violet-950/40 dark:text-violet-100">
            <Clock3 className="h-4 w-4" aria-hidden /> Menunggu
          </button>
          {cardMenu(w)}
        </div>
      );
    }
    const step = nextStep(w);
    return (
      <div className="flex shrink-0 items-center gap-2">
        {step && (
          <button type="button" disabled={!!movingId} onClick={step.run} title={step.hint}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-navy-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-navy-600 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark">
            {movingId === w.id ? "Memproses…" : step.label}
            {movingId !== w.id && <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />}
          </button>
        )}
        {cardMenu(w)}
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
            {(() => {
              const linked = linkedInvoiceForWork(db.invoices, completed.workId);
              return linked ? (
                <Link href={`/invoice/detail/${linked.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
                  <FileText className="h-3.5 w-3.5" /> Lihat Invoice {invoiceNoLabel(linked.no)}
                </Link>
              ) : (
                <Link href={`/invoice/baru?work=${completed.workId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-navy-700 px-3 py-2 text-xs font-bold text-white hover:bg-navy-600">
                  <FileText className="h-3.5 w-3.5" /> Buat Invoice
                </Link>
              );
            })()}
            <Link href="/jadwal"
              className="inline-flex items-center rounded-xl border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:text-emerald-200">
              Lihat Jadwal
            </Link>
          </span>
        </div>
      )}
      {!editing && error && <div className="mb-4"><ErrorBox text={error} /></div>}
      {!editing && lastNotice && (
        <p role="status" className="mb-4 rounded-xl bg-teal-50 px-4 py-3 text-sm font-bold leading-relaxed text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">{lastNotice}</p>
      )}
      <PerluPerhatianPanel items={alerts} className="mb-4" />
      <div className="glass sticky top-[4.25rem] z-30 mb-4 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark">
        <div className="flex items-center gap-2">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari pekerjaan, pelanggan, perangkat…" className={`${inputCls} pl-9`} />
          </label>
          <SortMenu label="Pekerjaan" columns={sortColumns} sort={sortPref.sort}
            onToggle={sortPref.toggle} onReset={sortPref.reset}
            hint="Di papan, urutan berlaku di dalam kolom Menunggu, Proses, dan Selesai."
            notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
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
                className={`inline-flex min-h-[48px] items-center justify-center rounded-xl px-2 text-sm font-bold transition ${boardCard === v ? "bg-white text-navy-700 shadow-card dark:bg-slate-900 dark:text-slate-50" : "text-slate-500 dark:text-slate-400"}`}>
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
              className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-bold transition ${tab === c.status ? "bg-white text-navy-700 shadow-card dark:bg-slate-900 dark:text-slate-50" : "text-slate-500 dark:text-slate-400"}`}>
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
                  {workClientName(w)} · {w.job_type}{w.device ? ` · ${w.device}` : ""} · {formatDateId(w.work_date)}
                </p>
              </div>
              <span className="inline-flex min-h-[26px] items-center rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800 ring-1 ring-inset ring-teal-600/25 dark:bg-teal-950/60 dark:text-teal-200">{simpleOf(w).label}</span>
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
                <SortableTh column={sortColumns[0]} sort={sortPref.sort} onToggle={sortPref.toggle} className="px-3" />
                <SortableTh column={sortColumns[1]} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[18%] md:table-cell" />
                <SortableTh column={sortColumns[2]} sort={sortPref.sort} onToggle={sortPref.toggle} className="hidden w-[13%] lg:table-cell" />
                <SortableTh column={sortColumns[3]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[18%] sm:w-[14%]" />
                <SortableTh column={sortColumns[4]} sort={sortPref.sort} onToggle={sortPref.toggle} className="w-[22%] text-right sm:w-[15%]" />
                <th className="w-[30%] px-4 py-3 text-right sm:w-[24%]">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {allRows.map((w) => (
                <tr key={w.id} className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${movingId === w.id ? "opacity-60" : ""} ${w.status === "batal" ? "opacity-75" : ""}`}>
                  <td className="min-w-0 px-4 py-3">
                    <p className={`break-words font-semibold leading-snug text-slate-800 dark:text-slate-100 ${w.status === "batal" ? "line-through" : ""}`}>{w.description}</p>
                    <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">
                      <span className="md:hidden">{workClientName(w)} · </span>{w.job_type}{w.device ? ` · ${w.device}` : ""}<span className="lg:hidden"> · {formatDateId(w.work_date)}</span>
                    </p>
                  </td>
                  <td className="hidden break-words px-4 py-3 text-slate-600 dark:text-slate-300 md:table-cell">{workClientName(w)}</td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300 lg:table-cell">{formatDateId(w.work_date)}</td>
                  <td className="px-4 py-3"><span className="inline-flex min-h-[26px] items-center rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800 ring-1 ring-inset ring-teal-600/25 dark:bg-teal-950/60 dark:text-teal-200">{simpleOf(w).label}</span></td>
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
                  {workClientName(w)} · {w.job_type} · {formatDateId(w.work_date)}
                </p>
                <div className="mt-3 flex items-stretch gap-2.5">
                  <button type="button" disabled={!!movingId} onClick={() => void move(w, "menunggu")}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3 text-[15px] font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 dark:bg-brand dark:hover:bg-brand-dark">
                    {movingId === w.id ? "Memproses…" : "Pulihkan ke Menunggu"}
                  </button>
                  {cardMenu(w)}
                </div>
                {cardNoticeBlock(w)}
              </div>
            ))}
          </div>
        </section>
      )}

      </>)}

      {editing && (
        <Modal title={scheduleId ? "Selesaikan Jadwal" : editing.origin_work_id && !editing.id ? "Komplain Garansi Baru" : editing.id ? "Edit Pekerjaan" : "Pekerjaan Baru"} onClose={closeEditing}>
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
            {editing.origin_work_id && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/40">
                <p className="text-sm font-extrabold text-amber-900 dark:text-amber-100">Komplain Garansi</p>
                {(() => { const origin = db.work.find((x) => x.id === editing.origin_work_id); return origin ? (
                  <p className="text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-200">
                    Terhubung kartu asal: {origin.description} · {formatDateId(origin.work_date)}. Riwayat kartu asal tidak diubah.
                  </p>) : null; })()}
                <Field label="Keluhan pelanggan">
                  <textarea required rows={2} value={editing.complaint || ""} onChange={(e) => setEditing({ ...editing, complaint: e.target.value })} className={inputCls} placeholder="cth. Printer error lagi, hasil cetak bergaris" />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Status garansi">
                    <select value={editing.warranty_status || "perlu_cek"} onChange={(e) => setEditing({ ...editing, warranty_status: e.target.value as WarrantyClaimStatus })} className={inputCls}>
                      {WARRANTY_CLAIM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Garansi sampai" optional>
                    <input type="date" value={editing.warranty_until || ""} onChange={(e) => setEditing({ ...editing, warranty_until: e.target.value || null })} className={inputCls} />
                  </Field>
                </div>
                <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                  Garansi berlaku: sesudah selesai, invoice terisi layanan garansi Rp0. Luar garansi: invoice diisi item tambahan dari katalog. Alur kartu ini sama: kunjungan lagi, selesai di lokasi atau barang dibawa workshop.
                </p>
              </div>
            )}
            {editing.flow_status === "menunggu_sparepart" && (
              <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 dark:border-violet-900 dark:bg-violet-950/40">
                <p className="text-sm font-extrabold text-violet-900 dark:text-violet-100">Menunggu Sparepart</p>
                <Field label="Sparepart apa">
                  <input required value={editing.sparepart_name || ""} onChange={(e) => setEditing({ ...editing, sparepart_name: e.target.value })} className={inputCls} placeholder="cth. Maintenance box Epson L6490" />
                </Field>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Status pesan">
                    <select value={editing.sparepart_status || "sudah_dipesan"} onChange={(e) => setEditing({ ...editing, sparepart_status: e.target.value as SparepartOrderStatus })} className={inputCls}>
                      {SPAREPART_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Estimasi datang">
                    <input type="date" required value={editing.sparepart_eta || ""} onChange={(e) => setEditing({ ...editing, sparepart_eta: e.target.value || null })} className={inputCls} />
                  </Field>
                  <Field label="Estimasi selesai" optional>
                    <input type="date" value={editing.estimated_done || ""} onChange={(e) => setEditing({ ...editing, estimated_done: e.target.value || null })} className={inputCls} />
                  </Field>
                </div>
              </div>
            )}
            {editing.flow_status !== "menunggu_sparepart" && (
              <Field label="Estimasi selesai" optional>
                <input type="date" value={editing.estimated_done || ""} onChange={(e) => setEditing({ ...editing, estimated_done: e.target.value || null })} className={inputCls} />
                <span className="mt-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Estimasi yang sudah lewat tetap bisa diperbarui. Tanggal mundur boleh untuk riwayat.</span>
              </Field>
            )}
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
      {menungguFor && (
        <MenungguForm
          contextLine={`${menungguFor.work.description} · ${workClientName(menungguFor.work)}`}
          work={menungguFor.work}
          initialKind={menungguFor.kind}
          onSave={(patch) => saveWork({ ...menungguFor.work, ...patch })}
          onDone={(text) => {
            setCardNotice((prev) => ({ ...prev, [menungguFor.work.id]: { ok: true, text } }));
            setMenungguFor(null); setTab("menunggu");
          }}
          onClose={() => setMenungguFor(null)}
        />
      )}
      {hapusPermanenFor && (
        <HapusPermanenModal workId={hapusPermanenFor.id}
          onClose={() => setHapusPermanenFor(null)}
          onDeleted={(text) => { setError(""); setLastNotice(text); }} />
      )}
      {detailFor && (() => {
        const w = db.work.find((x) => x.id === detailFor.id) || detailFor;
        const rab = linkedRab(w); const invoice = linkedInvoice(w);
        const receipts = linkedReceipts(w);
        const schedules = db.schedules.filter((x) => x.work_record_id === w.id);
        const payments = invoice ? db.payments.filter((x) => x.invoice_id === invoice.id && !x.voided_at) : [];
        const origin = w.origin_work_id ? db.work.find((x) => x.id === w.origin_work_id) : undefined;
        const claims = db.work.filter((x) => x.origin_work_id === w.id);
        const row = (label: string, value: React.ReactNode) => (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-800">
            <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
            <span className="min-w-0 text-right text-sm font-bold text-slate-800 dark:text-slate-100">{value}</span>
          </div>
        );
        const linkCls = "text-brand underline-offset-2 hover:underline dark:text-sky-300";
        return (
          <Modal title="Detail Kartu & Dokumen" onClose={() => setDetailFor(null)}>
            <div>
              <p className="break-words text-lg font-extrabold leading-snug text-navy-700 dark:text-slate-50">{w.description}</p>
              <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{workClientName(w)} · {w.job_type}{w.device ? ` · ${w.device}` : ""} · {formatDateId(w.work_date)}</p>
              <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Tab detail kartu">
                {["Ringkasan", "Masalah & Hasil", "Laporan Hasil", "Riwayat Proses", "Jadwal", "RAB", "Invoice", "Tanda Terima"].map((t) => (
                  <button key={t} type="button" role="tab" aria-selected={detailTab === t} onClick={() => setDetailTab(t)}
                    className={`min-h-[48px] shrink-0 rounded-xl px-3.5 py-2 text-sm font-extrabold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${detailTab === t ? "bg-navy-700 text-white dark:bg-brand" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"}`}>
                    {t}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm font-bold text-navy-700 dark:text-slate-50">{simpleOf(w).label}
                {simpleOf(w).noteLine ? <span className="block text-[13px] font-semibold text-slate-600 dark:text-slate-300">{simpleOf(w).noteLine}</span> : null}
              </p>
              {(() => {
                const receipt = linkedReceiptForWork(db.receipts, w.id);
                const items: LinkedNavItem[] = [
                  ...schedules.filter((x) => x.status !== "batal")
                    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))
                    .map((x) => ({ kind: "jadwal" as const, label: `Lihat Jadwal ${formatDateId(x.scheduled_date)}`, href: `/jadwal?tanggal=${x.scheduled_date}`, title: `Jadwal ${x.title} (${x.status})` })),
                  ...(rab ? [{ kind: "rab" as const, label: `Lihat RAB ${rabNoLabel(rab.no)}`, href: `/rab/detail/${rab.id}`, title: `RAB terhubung kartu ini (${rab.status})` }] : []),
                  ...(invoice ? [{ kind: "invoice" as const, label: `Lihat Invoice ${invoiceNoLabel(invoice.no)}`, href: `/invoice/detail/${invoice.id}`, title: "Invoice terhubung kartu ini" }] : []),
                  ...(receipt ? [{ kind: "tanda-terima" as const, label: `Lihat Tanda Terima ${receiptNoLabel(receipt.no)}`, href: `/tanda-terima/detail/${receipt.id}`, title: "Tanda terima terhubung kartu ini" }] : []),
                ];
                return items.length ? (
                  <div className="mt-3">
                    <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Terhubung</p>
                    <LinkedWorkNav items={items} label={`Dokumen terhubung pekerjaan ${w.description}`} />
                  </div>
                ) : null;
              })()}
              {(detailTab === "Ringkasan" || detailTab === "Jadwal" || detailTab === "RAB" || detailTab === "Invoice" || detailTab === "Tanda Terima") && (
              <div className="mt-4">
                {row("Status sekarang", simpleOf(w).label)}
                {row("Status detail (riwayat)", WORK_FLOW_LABEL[effectiveFlow(w)] || effectiveFlow(w))}
                {w.waiting_kind && row("Menunggu", `${simpleOf(w).sub} · ditunggu ${w.waiting_party || "-"}${w.waiting_tool ? ` · alat/part ${w.waiting_tool}` : ""}${w.waiting_follow_up ? ` · follow-up ${formatDateId(w.waiting_follow_up)}` : ""}`)}
                {w.waiting_note && row("Keterangan menunggu", w.waiting_note)}
                {w.waiting_next_step && row("Langkah berikutnya", w.waiting_next_step)}
                {w.sparepart_name && row("Sparepart", `${w.sparepart_name} · ${SPAREPART_STATUS_LABEL[w.sparepart_status || ""] || "-"}${w.sparepart_eta ? ` · estimasi ${formatDateId(w.sparepart_eta)}` : ""}`)}
                {row("RAB", rab ? `${rabNoLabel(rab.no)} · ${rab.status}` : "Belum ada")}
                {row("Invoice", invoice ? `${invoiceNoLabel(invoice.no)} · ${invoice.status}` : "Belum ada")}
                {row("Pembayaran", invoice ? (payments.length ? `${payments.length}× · ${formatRp(payments.reduce((sum, x) => sum + cashAmount(x), 0))} (detail di Invoice)` : "Belum ada pembayaran") : "-")}
                {row("Tanda Terima", receipts.length ? receipts.map((r) => `${receiptNoLabel(r.no)} · ${receiptSyncLabel({ receipt: r, work: w, schedules, events: (db.workStageEvents || []).filter((e) => e.work_record_id === w.id) })}`).join(", ") : "Belum ada")}
                {row("Jadwal", schedules.length ? schedules.map((x) => `${formatDateId(x.scheduled_date)} · ${x.status}`).join(", ") : "Belum ada")}
                {origin && row("Kartu asal komplain", origin.description)}
                {claims.length > 0 && row("Komplain garansi", claims.map((x) => x.description).join("; "))}
                {w.notes && row("Catatan", w.notes)}
                {row("Catatan Masalah", problemSummaryLine(db.workProblems, w.id) || "Belum ada case")}
                {row("Laporan Hasil", (db.workReports || []).filter((r) => r.work_record_id === w.id).length
                  ? `${(db.workReports || []).filter((r) => r.work_record_id === w.id).length} laporan dibuat`
                  : "Belum dibuat")}
              </div>
              )}
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Semua dokumen di atas menempel ke satu kartu pekerjaan ini. Harga hanya dari RAB/Invoice katalog; pembayaran dicatat di detail Invoice.</p>
              {detailTab === "Ringkasan" && (
              <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Progres Pekerjaan
                </p>
                <StepperProgres work={w} events={db.workStageEvents || []}
                  invoice={invoice} payments={db.payments}
                  invoiceTotal={invoice ? invoiceSummary(db, invoice).total : 0}
                  rab={rab} workshopMode={parseWorkshopMode(linkedScheduleForWork(db.schedules, w.id, "datang_workshop")?.description)} locationLabel={linkedScheduleForWork(db.schedules, w.id, "keluar")?.location || null}
                  receiptAction={(() => { const r = latestReceiptForWork(db.receipts, w.id); return r ? { label: `Lihat Tanda Terima ${receiptNoLabel(r.no)} · ${receiptSyncLabel({ receipt: r, work: w, schedules: db.schedules.filter((x) => x.work_record_id === w.id), events: (db.workStageEvents || []).filter((e) => e.work_record_id === w.id) })}`, href: `/tanda-terima/detail/${r.id}` } : { label: "Buat Tanda Terima Terhubung", href: `/tanda-terima/baru?work=${w.id}` }; })()}
                  onAdvance={async (flow, label) => { const ok = await moveFlow(w, flow); return { ok, text: ok ? `Berhasil: status ${label}, waktu tercatat di history.` : "Gagal: status tidak bisa diubah, lihat notice kartu." }; }} />
              </div>
              )}
              {detailTab === "Masalah & Hasil" && (
                <div className="mt-4"><CatatanMasalahPanel work={w} /></div>
              )}
              {detailTab === "Laporan Hasil" && (
                <div className="mt-4"><LaporanHasilPanel work={w} /></div>
              )}
              {detailTab === "Riwayat Proses" && (
              <details open className="rounded-2xl border border-slate-200 px-3 py-3 dark:border-slate-700">
                <summary className="min-h-[48px] cursor-pointer py-2 text-sm font-extrabold text-navy-700 dark:text-slate-50">Riwayat proses lengkap (klik untuk lipat/buka)</summary>
              <GarisWaktuTahap
                work={w}
                events={(db.workStageEvents || []).filter((e) => e.work_record_id === w.id)}
                invoice={invoice || null}
                payments={invoice ? db.payments.filter((x) => x.invoice_id === invoice.id) : []}
                invoiceTotal={invoice
                  ? Math.max(db.items.filter((i) => i.invoice_id === invoice.id)
                      .reduce((sum, i) => sum + i.subtotal, 0) - (invoice.discount || 0), 0)
                  : 0}
                stageError={stageError}
                profiles={db.profiles}
                workshopMode={parseWorkshopMode(linkedScheduleForWork(db.schedules, w.id, "datang_workshop")?.description)}
                locationLabel={linkedScheduleForWork(db.schedules, w.id, "keluar")?.location || null}
              />
              {problemSummaryLine(db.workProblems, w.id) && (
                <p className="mt-3 rounded-xl bg-navy-50 px-3.5 py-2.5 text-sm font-bold leading-relaxed text-navy-700 dark:bg-navy-800/50 dark:text-slate-100">
                  {problemSummaryLine(db.workProblems, w.id)} — live dari tab Masalah &amp; Hasil.
                </p>
              )}
              </details>
              )}
              <FormActions>
                <Btn variant="navy" className="flex-1" onClick={() => { setDetailFor(null); setEditing(w); }}>Edit Pekerjaan</Btn>
                <Btn variant="outline" onClick={() => setDetailFor(null)}>Tutup</Btn>
              </FormActions>
            </div>
          </Modal>
        );
      })()}
    </Shell>
  );
}

export default function PekerjaanPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><PekerjaanInner /></Suspense>;
}
