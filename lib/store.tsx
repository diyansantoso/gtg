"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase, isSupabaseConfigured } from "./supabase";
import { clearDataCache, loadDataCache, saveDataCache } from "./cache";
import { DEMO_USERS, DEFAULT_SETTINGS, seedDB, type DB, type DemoUser } from "./demo";
import { WORK_FLOW_LABEL, boardStatusFromFlow, effectiveFlow, isProfileApproved, profileApprovalStatus } from "./types";
import type { AuditLog, CatalogMaster, WorkProblem, WorkProblemPhoto, WorkReport, CatalogMasterKind, Client, ClientSalutationMaster, Invoice, InvoiceItem, Payment, Product, ProductCategory, ProductMasterKind, ProductUnit, Profile, RabDocument, RabGroup, RabItem, RabStatus, Receipt, ReceiptStatus, Schedule, ScheduleStatus, Service, ServiceCategory, ServiceMasterKind, ServiceUnit, Settings, StockMovement, WorkFlowStatus, WorkRecord, WorkStageEvent, WorkStageKey, WorkStatus } from "./types";
import { addDaysISO, deriveStatus, invoiceTotal, isRefund, paidTotal, rabNoLabel, randomPin, randomToken, receiptNoLabel, sortDocumentItems, todayISO, uid } from "./utils";
import { refundedTotal, unallocatedRemaining } from "./cash";
import { IMAGE_PRESETS, compressImageFile } from "./imageCompression";
import { appendStatusHistory, normalizeEstimateHistory, normalizeStatusHistory, receiptStatusForWorkFlow, receiptSyncLabel } from "./receipt-flow";
import { REGISTRATION_CLOSED_MESSAGE, isRegistrationOpen } from "./registration";
import { clientDisplayName, isNoClientSalutation, normalizeClientSalutation, NO_CLIENT_SALUTATION } from "./client";
import { buildScheduleDescription, parseScheduleGuest } from "./schedule-guest";
import { backfillNote, invoiceHistoryState, isBackfilledSchedule, isBackfilledWork } from "./lengkapi-riwayat";
import { linkedInvoiceForWork, linkedRabForWork, linkedReceiptForWork, linkedScheduleForWork, paymentStageTimes } from "./durasi-tahap";
import { buildWorkDeletePreview, invoiceDeleteBlockReason } from "./hapus-permanen";
import { EDITABLE_STAGES, PATH_STAGE_ORDER, flowFromEditedStages, sortRowsByPath } from "./edit-riwayat";
import { CATATAN_SQL_MESSAGE, buildReportSnapshot, invoiceSnapshotText, openProblems, problemsForWork, rabSnapshotText, receiptPrefillFromCase, validateProblem } from "./catatan-masalah";
import { parseWorkshopMode } from "./workshop-mode";

/**
 * Kabari bot Telegram pelanggan bahwa dokumen berubah.
 * Fire-and-forget: gagal/tidak aktif tidak pernah mengganggu simpan.
 * Server hanya mengirim bila status/estimasi benar-benar berubah
 * dan pelanggan pernah membuka dokumen itu di bot.
 */
function notifyTelegram(kind: "invoice" | "rab" | "receipt", token: string | null | undefined): void {
  if (!token || typeof window === "undefined") return;
  try {
    void fetch("/api/telegram/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, token }),
      keepalive: true,
    }).catch(() => undefined);
  } catch { /* abaikan */ }
}

/**
 * Batas teknisi: teknisi hanya melihat data buatannya sendiri
 * (created_by = dirinya) — pelanggan, invoice, RAB, tanda terima
 * (termasuk item dan pembayarannya), pekerjaan, jadwal, produk,
 * dan jasa. Data admin/
 * teknisi lain dan data lama tanpa created_by hanya terlihat
 * admin. Karena daftar, detail, pencarian, papan proses,
 * beranda, dan laporan semuanya membaca db ini, menyaring di
 * sini menutup semuanya sekaligus. Penegakan utama di database:
 * SQL supabase/teknisi-dokumen-sendiri.sql (RLS). Filter ini
 * membuat aplikasi aman SEBELUM SQL itu dijalankan.
 */
function scopeOwnData(db: DB, profile: Profile | null): DB {
  if (!profile || profile.role === "admin") return db;
  const invoices = db.invoices.filter((i) => i.created_by === profile.id);
  const invoiceIds = new Set(invoices.map((i) => i.id));
  const rabs = db.rabs.filter((r) => r.created_by === profile.id);
  const rabIds = new Set(rabs.map((r) => r.id));
  // Produk/jasa: kolom created_by baru ditambah SQL batas teknisi.
  // Sebelum SQL itu, baris dari database belum punya kolomnya sama
  // sekali (undefined) dan katalog belum bisa dibedakan pemiliknya;
  // setelah SQL, produk/jasa lama (created_by kosong) hanya admin.
  const scopeCatalog = <T extends { created_by?: string | null }>(list: T[]): T[] =>
    list.some((x) => x.created_by !== undefined)
      ? list.filter((x) => x.created_by === profile.id)
      : list;
  // Pelanggan: hanya buatan sendiri yang tampil di menu Pelanggan
  // dan pemilih pelanggan. Pengecualian sempit: pelanggan yang
  // sudah terikat pada dokumen/pekerjaan/jadwal buatan teknisi ini
  // tetap ikut dimuat HANYA agar nama pada dokumennya sendiri tetap
  // terbaca — halaman Pelanggan, detail pelanggan, dan ClientPicker
  // menyaringnya lagi sehingga tidak tampil sebagai pilihan/daftar.
  // Sebelum SQL pelanggan dijalankan kolom created_by belum ada
  // (undefined) dan pelanggan belum bisa dibedakan pemiliknya.
  const work = db.work.filter((w) => w.created_by === profile.id);
  const schedules = db.schedules.filter((s) => s.created_by === profile.id);
  const receipts = db.receipts.filter((r) => r.created_by === profile.id);
  const referencedClientIds = new Set(
    [...invoices, ...rabs, ...receipts, ...work, ...schedules]
      .map((x) => x.client_id).filter(Boolean) as string[],
  );
  // Pelanggan yang dibagikan (shared_with_technicians, bawaan true)
  // juga terlihat teknisi untuk dipakai pada dokumennya, tetapi
  // tidak bisa ia ubah/hapus (penjaga mutasi + RLS). Yang tidak
  // dibagikan hanya pemiliknya (admin/teknisi pembuat).
  const clients = db.clients.some((c) => c.created_by !== undefined)
    ? db.clients.filter((c) => c.created_by === profile.id || c.shared_with_technicians !== false || referencedClientIds.has(c.id))
    : db.clients;
  return {
    ...db,
    clients,
    products: scopeCatalog(db.products),
    services: scopeCatalog(db.services),
    work,
    schedules,
    invoices,
    items: db.items.filter((i) => invoiceIds.has(i.invoice_id)),
    payments: db.payments.filter((p) => p.invoice_id && invoiceIds.has(p.invoice_id)),
    rabs,
    rabItems: db.rabItems.filter((i) => rabIds.has(i.rab_id)),
    receipts,
    stockMovements: [],
    auditLogs: [],
    workStageEvents: (db.workStageEvents || []).filter((e) =>
      work.some((w) => w.id === e.work_record_id)),
    workProblems: (db.workProblems || []).filter((x) => work.some((w) => w.id === x.work_record_id)),
    workProblemPhotos: (db.workProblemPhotos || []).filter((x) => work.some((w) => w.id === x.work_record_id)),
    workReports: (db.workReports || []).filter((x) => x.work_record_id && work.some((w) => w.id === x.work_record_id)),
  };
}

const DB_KEY = "gtg-kerja-demo-db-v1";
const USERS_KEY = "gtg-kerja-demo-users-v1";
const SESSION_KEY = "gtg-kerja-demo-session-v1";

type Result = { ok: boolean; error?: string; /** Peringatan sesudah simpan berhasil (mis. satuan belum tersimpan permanen sebelum SQL). */ warning?: string };
type WithId<T> = T & { id: string };

interface Store {
  ready: boolean;
  isDemo: boolean;
  /** Pengguna yang sudah disetujui admin (boleh akses data usaha). */
  user: Profile | null;
  /** Akun yang sudah masuk tetapi menunggu persetujuan / nonaktif.
   * Sesi tetap disimpan agar bisa "Cek Lagi", tetapi TIDAK ada data
   * usaha yang dimuat untuk akun ini. */
  pendingUser: Profile | null;
  /** Periksa ulang status persetujuan akun yang sedang menunggu. */
  recheckApproval: () => Promise<Result>;
  db: DB;
  schedulesError: string | null;
  /** Pesan bila tabel master kategori/satuan produk belum ada (SQL belum dijalankan). */
  productMasterError: string | null;
  /** Pesan bila tabel master kategori/satuan jasa belum ada (SQL belum dijalankan). */
  serviceMasterError: string | null;
  /** Pesan bila tabel master sapaan pelanggan belum ada (SQL belum dijalankan). */
  salutationMasterError: string | null;
  rabsError: string | null;
  receiptsError: string | null;
  /** True bila kolom modal per item invoice belum ada (SQL modal belum dijalankan). */
  modalSqlMissing: boolean;
  /** Pesan bila tabel riwayat stok belum ada (SQL Persediaan belum dijalankan). */
  stockError: string | null;
  /** Pesan bila tabel audit log belum ada (SQL audit belum dijalankan). */
  auditError: string | null;
  /** True bila kolom kas Tahap C belum ada (SQL kas-pembayaran belum
   * dijalankan): halaman kas tetap membaca pembayaran lama, aksi
   * DP/verifikasi/refund ditolak dengan notice aktivasi. */
  kasSqlMissing: boolean;
  /** Pesan bila tabel catatan waktu tahap belum ada (SQL
   * waktu-tahap-durasi belum dijalankan): semua proses tetap jalan,
   * hanya analisa durasi yang belum aktif. */
  stageError: string | null;
  /** Pesan bila tabel Catatan Masalah/Laporan Hasil belum ada (SQL paket belum dijalankan). */
  catatanError: string | null;
  saveWorkProblem: (input: Partial<WorkProblem> & { work_record_id: string; problem_found: string }) => Promise<Result & { id?: string }>;
  deleteWorkProblem: (id: string) => Promise<Result>;
  addWorkProblemPhoto: (input: { problem_id: string; work_record_id: string; kind: WorkProblemPhoto["kind"]; caption: string; visibility: WorkProblemPhoto["visibility"]; file: File }) => Promise<Result & { id?: string }>;
  updateWorkProblemPhoto: (id: string, patch: Partial<Pick<WorkProblemPhoto, "kind" | "caption" | "visibility">>) => Promise<Result>;
  deleteWorkProblemPhoto: (id: string) => Promise<Result>;
  getWorkPhotoUrl: (photo: WorkProblemPhoto) => Promise<Result & { url?: string }>;
  createWorkReport: (workId: string) => Promise<Result & { id?: string }>;
  setWorkReportShare: (id: string, enabled: boolean, regenerate?: boolean) => Promise<Result>;
  resetWorkReportPin: (id: string) => Promise<Result & { pin?: string }>;
  /** Admin: tambah/kurang stok manual dengan alasan + modal terakhir opsional. */
  adjustStock: (input: { product_id: string; delta: number; reason: string; note?: string | null; cost_price?: number | null }) => Promise<Result>;
  login: (email: string, password: string) => Promise<Result>;
  register: (name: string, email: string, password: string) => Promise<Result>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  saveClient: (c: Partial<Client> & { name: string }) => Promise<Result & { id?: string }>;
  /** Hapus pelanggan permanen. Ditolak bila masih punya riwayat
   * (pekerjaan/invoice/RAB/tanda terima/jadwal) agar dokumen lama utuh;
   * untuk itu gunakan Nonaktifkan. */
  deleteClient: (id: string) => Promise<Result>;
  /** Admin: ubah status berbagi banyak pelanggan sekaligus
   * (dibagikan ke semua teknisi / hanya admin). */
  bulkSetClientSharing: (ids: string[], shared: boolean) => Promise<Result>;
  /** Admin: tambah/edit/aktif-nonaktif master sapaan pelanggan. Rename memperbarui pelanggan pemakai. */
  saveClientSalutationMaster: (input: { id?: string; name: string; is_active?: boolean }) => Promise<Result>;
  /** Admin: hapus master sapaan. Ditolak bila masih dipakai pelanggan. */
  deleteClientSalutationMaster: (id: string) => Promise<Result>;
  /** Admin: geser urutan master sapaan naik/turun. */
  moveClientSalutationMaster: (id: string, direction: -1 | 1) => Promise<Result>;
  saveProduct: (p: Partial<Product> & { name: string }) => Promise<Result & { id?: string }>;
  /** Hapus produk permanen beserta catatan stoknya. Item invoice/RAB lama
   * tetap utuh karena nama & harga tersimpan di dokumen (product_id
   * menjadi null, sesuai FK on delete set null). */
  deleteProduct: (id: string) => Promise<Result>;
  /** Admin: tambah/edit/aktif-nonaktif master kategori atau satuan.
   * Rename ikut memperbarui produk yang memakai nama lama. */
  saveProductMaster: (kind: ProductMasterKind, input: { id?: string; name: string; is_active?: boolean }) => Promise<Result>;
  /** Admin: hapus master. Ditolak bila masih dipakai produk. */
  deleteProductMaster: (kind: ProductMasterKind, id: string) => Promise<Result>;
  /** Admin: geser urutan master naik/turun. */
  moveProductMaster: (kind: ProductMasterKind, id: string, direction: -1 | 1) => Promise<Result>;
  /** Admin: tulis ulang urutan master produk (drag and drop). */
  reorderProductMaster: (kind: ProductMasterKind, orderedIds: string[]) => Promise<Result>;
  /** Admin: tambah/edit/aktif-nonaktif master kategori atau satuan jasa.
   * Rename ikut memperbarui jasa yang memakai nama lama. */
  saveServiceMaster: (kind: ServiceMasterKind, input: { id?: string; name: string; is_active?: boolean }) => Promise<Result>;
  /** Admin: hapus master jasa. Ditolak bila masih dipakai jasa. */
  deleteServiceMaster: (kind: ServiceMasterKind, id: string) => Promise<Result>;
  /** Admin: geser urutan master jasa naik/turun. */
  moveServiceMaster: (kind: ServiceMasterKind, id: string, direction: -1 | 1) => Promise<Result>;
  /** Admin: tulis ulang urutan master jasa (drag and drop). */
  reorderServiceMaster: (kind: ServiceMasterKind, orderedIds: string[]) => Promise<Result>;
  saveWork: (w: Partial<WorkRecord>) => Promise<Result & { id?: string }>;
  deleteWork: (id: string) => Promise<Result>;
  /**
   * Hapus Permanen kartu pekerjaan + jadwal/RAB/tanda terima
   * terhubung, khusus admin, termasuk status Selesai/Invoice
   * Dibuat (data salah/tes). Invoice dipertahankan (Belum
   * Terhubung) atau ikut dihapus hanya bila belum ada
   * pembayaran/kas. Tercatat Audit Log.
   */
  deleteWorkPermanent: (id: string, opts: { deleteInvoice: boolean }) => Promise<Result>;
  setWorkStatus: (id: string, status: WorkStatus) => Promise<Result>;
  /** Ubah status alur workflow kartu pekerjaan (RAB/jadwal/workshop). */
  setWorkFlow: (id: string, flow: WorkFlowStatus) => Promise<Result>;
  /** Admin: koreksi riwayat tahap kasus lewat/dicatat belakangan. */
  editWorkStageHistory: (workId: string, input: {
    path: import("./edit-riwayat").RiwayatPath; backfilled: boolean;
    rows: Array<{ id?: string; stage: WorkStageKey; occurred_at: string }>;
  }) => Promise<Result>;
  /** Admin: edit/tambah/hapus SATU tahap progres kasus lewat. */
  editWorkStageEvent: (workId: string, input: {
    eventId?: string; stage: WorkStageKey; occurred_at?: string;
    note?: string | null; backfilled?: boolean; remove?: boolean;
  }) => Promise<Result & { warning?: string }>;
  createInvoice: (input: {
    client_id: string | null; work_record_id: string | null; issue_date: string; due_date: string | null;
    discount: number; notes: string | null;
    items: Array<{ product_id: string | null; description: string; detail: string | null; warranty?: string | null; qty: number; unit?: string; unit_price: number; cost_price?: number | null; item_kind?: "produk" | "jasa" | null }>;
    initialPayment: number; paymentMethod: string;
  }) => Promise<Result & { id?: string }>;
  updateInvoice: (invoiceId: string, input: {
    client_id: string | null; issue_date: string; due_date: string | null;
    discount: number; notes: string | null;
    items: Array<{ product_id: string | null; description: string; detail: string | null; warranty?: string | null; qty: number; unit?: string; unit_price: number; cost_price?: number | null; item_kind?: "produk" | "jasa" | null }>;
  }) => Promise<Result & { id?: string }>;
  addPayment: (invoiceId: string, amount: number, method: string, paidAt: string, note: string, proofFile?: File | null) => Promise<Result>;
  /** Lampirkan/ganti (file) atau hapus (null) bukti pembayaran. */
  setPaymentProof: (paymentId: string, file: File | null) => Promise<Result>;
  /** URL sementara untuk membuka bukti (signed URL; demo: data URL). */
  getPaymentProofUrl: (payment: Payment) => Promise<Result & { url?: string }>;
  /** Koreksi pembayaran (admin, alasan wajib, tercatat audit). */
  updatePayment: (paymentId: string, input: { amount: number; method: string; paid_at: string; note: string }, reason: string) => Promise<Result>;
  /** Batalkan pembayaran (admin, alasan wajib). Baris tetap ada untuk
   * audit, tidak dihitung uang masuk/sisa/status. */
  voidPayment: (paymentId: string, reason: string) => Promise<Result>;
  /** Catat DP diterima tanpa invoice (admin). Masuk kas hari itu,
   * belum mengurangi sisa invoice mana pun sampai ditempel. */
  addUnallocatedPayment: (input: { amount: number; method: string; paid_at: string; client_id: string | null; payer_name: string; note: string }) => Promise<Result>;
  /** Tempel DP belum teralokasi ke invoice (admin, tercatat audit).
   * Jumlah bersih DP tidak boleh melebihi sisa invoice. */
  allocatePayment: (paymentId: string, invoiceId: string) => Promise<Result>;
  /** Verifikasi / batalkan verifikasi pembayaran (admin, audit).
   * Membatalkan verifikasi wajib alasan. */
  verifyPayment: (paymentId: string, verified: boolean, reason?: string) => Promise<Result>;
  /** Pengembalian uang tercatat (admin, alasan wajib): baris refund
   * baru mengurangi kas dan membuka lagi sisa invoice, bukan hapus. */
  refundPayment: (paymentId: string, input: { amount: number; method: string; paid_at: string; reason: string }) => Promise<Result>;
  setInvoiceStatus: (invoiceId: string, status: "batal" | "belum_lunas") => Promise<Result>;
  /**
   * Lengkapi Riwayat invoice yang belum terhubung kartu/jadwal
   * (opsional, invoice tanpa riwayat sah): membuat hanya bagian yang
   * belum ada — kartu Pekerjaan Invoice Dibuat dan/atau Jadwal
   * selesai — ditandai dicatat belakangan, tanpa dobel.
   */
  completeInvoiceHistory: (invoiceId: string, input: {
    date: string; title: string; description: string; location: string;
  }) => Promise<Result & { workId?: string; scheduleId?: string; createdCard?: boolean; createdSchedule?: boolean }>;
  deleteInvoice: (invoiceId: string) => Promise<Result>;
  setShare: (invoiceId: string, enabled: boolean, regenerate?: boolean) => Promise<Result>;
  /** Ganti PIN tanda tangan (sekaligus membuka kunci percobaan).
   * Hanya untuk dokumen yang belum ditandatangani. */
  resetSignPin: (kind: "invoice" | "rab" | "receipt", id: string) => Promise<Result & { pin?: string }>;
  saveService: (s: Partial<Service> & { name: string }) => Promise<Result & { id?: string }>;
  /** Hapus jasa permanen. Item invoice/RAB lama tetap utuh karena nama &
   * harga tersimpan sebagai teks di dokumen. */
  deleteService: (id: string) => Promise<Result>;
  saveSchedule: (s: Partial<Schedule> & { title: string; scheduled_date: string }) => Promise<Result & { id?: string }>;
  setScheduleStatus: (id: string, status: ScheduleStatus, workRecordId?: string | null) => Promise<Result>;
  /** Hapus jadwal tes/tanpa riwayat dokumen; terhubung riwayat nyata ditolak beralasan. */
  deleteSchedule: (id: string) => Promise<Result>;
  completeSchedule: (id: string, workRecordId: string) => Promise<Result>;
  saveSettings: (patch: Settings) => Promise<Result>;
  saveRab: (input: {
    id?: string; client_id: string | null; title: string; issue_date: string; valid_until: string | null;
    discount: number; tax_percent: number; dp_amount: number; status: RabStatus; notes: string | null; work_record_id?: string | null;
    items: Array<{ product_id: string | null; group_name: RabGroup; description: string; detail: string | null; warranty?: string | null; volume: number; unit: string; unit_price: number }>;
  }) => Promise<Result & { id?: string }>;
  deleteRab: (id: string) => Promise<Result>;
  setRabStatus: (id: string, status: RabStatus) => Promise<Result>;
  setRabShare: (id: string, enabled: boolean, regenerate?: boolean) => Promise<Result>;
  convertRabToInvoice: (id: string) => Promise<Result & { id?: string }>;
  saveReceipt: (input: {
    id?: string; client_id: string | null; item_name: string;
    accessories: string | null; condition: string | null; complaint: string | null;
    purpose: string | null; received_date: string; estimated_done: string | null;
    photo_data: string | null; status: ReceiptStatus; notes: string | null; work_record_id?: string | null;
  }) => Promise<Result & { id?: string }>;
  deleteReceipt: (id: string) => Promise<Result>;
  setReceiptStatus: (id: string, status: ReceiptStatus) => Promise<Result>;
  /**
   * Update Estimasi & Berita: ubah estimasi selesai (atau kirim berita
   * saja) wajib alasan; tercatat riwayat lama -> baru + alasan + waktu.
   * Estimasi tidak boleh diubah lewat edit biasa supaya selalu ada jejak.
   */
  updateReceiptEstimate: (id: string, input: {
    estimated_done: string | null; reason: string; note: string | null;
  }) => Promise<Result>;
  setReceiptShare: (id: string, enabled: boolean, regenerate?: boolean) => Promise<Result>;
  /** Pengaturan akun sendiri: ubah nama user saja (semua peran). */
  updateOwnProfile: (name: string) => Promise<Result>;
  /** Ganti kata sandi akun sendiri; kata sandi lama diverifikasi dulu. */
  changeOwnPassword: (oldPassword: string, newPassword: string) => Promise<Result>;
  // Pengguna (demo: lokal; Supabase: API route server)
  demoCreateUser: (name: string, email: string, password: string, role: Profile["role"]) => Promise<Result>;
  demoUpdateUser: (id: string, patch: Partial<Profile> & { password?: string }) => Promise<Result>;
  demoDeleteUser: (id: string) => Promise<Result>;
  refreshProfiles: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

function loadDemoDB(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      const seed = seedDB();
      const merged = { ...seed, ...parsed };
      // Data demo lama mungkin belum punya kolom jasa/jadwal baru.
      merged.clients = (merged.clients || []).map(normalizeClient);
      merged.services = (merged.services || []).map(normalizeService);
      merged.payments = (merged.payments || []).map(normalizePayment);
      merged.schedules = Array.isArray(parsed.schedules) ? parsed.schedules.map(normalizeSchedule) : seed.schedules;
      merged.rabs = Array.isArray(parsed.rabs) ? parsed.rabs.map(normalizeRab) : seed.rabs;
      merged.invoices = (merged.invoices || []).map(normalizeInvoice);
      merged.rabItems = Array.isArray(parsed.rabItems) ? sortDocumentItems(parsed.rabItems.map(normalizeRabItem)) : seed.rabItems;
      merged.receipts = Array.isArray(parsed.receipts) ? parsed.receipts.map(normalizeReceipt) : seed.receipts;
      merged.items = sortDocumentItems((merged.items || []).map((i) => ({ ...i, warranty: i.warranty ?? null, unit: (i.unit || "").trim() || "unit", sort_order: i.sort_order == null ? null : num(i.sort_order) })));
      merged.products = (merged.products || []).map((x) => ({ ...x, warranty: x.warranty ?? null }));
      merged.productCategories = Array.isArray(parsed.productCategories) ? parsed.productCategories : seed.productCategories;
      merged.productUnits = Array.isArray(parsed.productUnits) ? parsed.productUnits : seed.productUnits;
      merged.serviceCategories = Array.isArray(parsed.serviceCategories) ? parsed.serviceCategories : seed.serviceCategories;
      merged.serviceUnits = Array.isArray(parsed.serviceUnits) ? parsed.serviceUnits : seed.serviceUnits;
      merged.clientSalutations = Array.isArray(parsed.clientSalutations) ? parsed.clientSalutations : seed.clientSalutations;
      merged.auditLogs = Array.isArray((parsed as DB).auditLogs) ? (parsed as DB).auditLogs : [];
      merged.workStageEvents = Array.isArray((parsed as DB).workStageEvents) ? (parsed as DB).workStageEvents : [];
      merged.workProblems = Array.isArray((parsed as DB).workProblems) ? (parsed as DB).workProblems : seed.workProblems;
      merged.workProblemPhotos = Array.isArray((parsed as DB).workProblemPhotos) ? (parsed as DB).workProblemPhotos : [];
      merged.workReports = Array.isArray((parsed as DB).workReports) ? (parsed as DB).workReports : [];
      merged.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
      return merged;
    }
  } catch { /* abaikan */ }
  const db = seedDB();
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* abaikan */ }
  return db;
}
function loadDemoUsers(): DemoUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) return JSON.parse(raw) as DemoUser[];
  } catch { /* abaikan */ }
  try { localStorage.setItem(USERS_KEY, JSON.stringify(DEMO_USERS)); } catch { /* abaikan */ }
  return DEMO_USERS;
}

const num = (v: unknown) => Number(v ?? 0);

/** Kolom jasa baru (description/category/unit) mungkin belum ada di
 * database lama sebelum SQL ALTER dijalankan — beri nilai default. */
function normalizeService(s: Service): Service {
  return {
    ...s,
    price: num(s.price),
    description: s.description ?? null,
    warranty: s.warranty ?? null,
    category: s.category || "Jasa",
    unit: s.unit || "paket",
    is_active: s.is_active !== false,
    sort_order: num(s.sort_order),
  };
}

function normalizeSchedule(s: Schedule): Schedule {
  return {
    ...s,
    client_id: s.client_id ?? null,
    description: s.description ?? null,
    scheduled_date: String(s.scheduled_date || "").slice(0, 10),
    start_time: s.start_time ? String(s.start_time).slice(0, 5) : null,
    duration_minutes: s.duration_minutes == null ? null : num(s.duration_minutes),
    location: s.location ?? null,
    status: s.status || "terjadwal",
    work_record_id: s.work_record_id ?? null,
    guest_name: s.guest_name?.trim() || null,
    guest_whatsapp: s.guest_whatsapp?.trim() || null,
  };
}

/** Kolom bukti pembayaran mungkin belum ada di database lama. */
function normalizePayment(p: Payment): Payment {
  return {
    ...p, amount: num(p.amount),
    invoice_id: p.invoice_id ?? null,
    kind: p.kind === "refund" ? "refund" : "pembayaran",
    client_id: p.client_id ?? null, payer_name: p.payer_name ?? null,
    refund_of: p.refund_of ?? null, refund_reason: p.refund_reason ?? null,
    verified_at: p.verified_at ?? null, verified_by: p.verified_by ?? null,
    allocated_at: p.allocated_at ?? null, allocated_by: p.allocated_by ?? null,
    proof_path: p.proof_path ?? null, proof_name: p.proof_name ?? null,
  };
}

function normalizeClient(c: Client): Client {
  return { ...c, company_name: c.company_name?.trim() || null, salutation: normalizeClientSalutation(c.salutation), is_active: c.is_active !== false };
}
function normalizeRab(r: RabDocument): RabDocument {
  return {
    ...r, no: num(r.no), discount: num(r.discount), tax_percent: num(r.tax_percent),
    dp_amount: num(r.dp_amount), status: r.status || "draft",
    share_enabled: r.share_enabled !== false, invoice_id: r.invoice_id ?? null,
    sign_pin: r.sign_pin ?? null, signed_name: r.signed_name ?? null, signed_company_name: r.signed_company_name ?? null,
    signed_at: r.signed_at ?? null, signature_data: r.signature_data ?? null,
    sign_ip: r.sign_ip ?? null, sign_attempts: num(r.sign_attempts),
    sign_locked_until: r.sign_locked_until ?? null,
  };
}
function normalizeInvoice(i: Invoice): Invoice {
  return {
    ...i, discount: num(i.discount),
    sign_pin: i.sign_pin ?? null, signed_name: i.signed_name ?? null, signed_company_name: i.signed_company_name ?? null,
    signed_at: i.signed_at ?? null, signature_data: i.signature_data ?? null,
    sign_ip: i.sign_ip ?? null, sign_attempts: num(i.sign_attempts),
    sign_locked_until: i.sign_locked_until ?? null,
  };
}
function normalizeRabItem(i: RabItem): RabItem {
  return {
    ...i, warranty: i.warranty ?? null, group_name: i.group_name === "jasa" || i.group_name === "lain" ? i.group_name : "perangkat",
    volume: num(i.volume), unit: i.unit || "unit", unit_price: num(i.unit_price), subtotal: num(i.subtotal), sort_order: i.sort_order == null ? null : num(i.sort_order),
  };
}
function normalizeReceipt(r: Receipt): Receipt {
  return {
    ...r, no: num(r.no), status: r.status || "diterima",
    received_date: String(r.received_date || "").slice(0, 10),
    estimated_done: r.estimated_done ? String(r.estimated_done).slice(0, 10) : null,
    photo_data: r.photo_data ?? null,
    status_history: normalizeStatusHistory(r.status_history),
    estimate_history: normalizeEstimateHistory(r.estimate_history),
    share_enabled: r.share_enabled !== false,
    sign_pin: r.sign_pin ?? null, signed_name: r.signed_name ?? null, signed_company_name: r.signed_company_name ?? null,
    signed_at: r.signed_at ?? null, signature_data: r.signature_data ?? null,
    sign_ip: r.sign_ip ?? null, sign_attempts: num(r.sign_attempts),
    sign_locked_until: r.sign_locked_until ?? null,
  };
}
function receiptTableError(message: string): string {
  if (/duplicate key|unique|_satu_aktif|23505/i.test(message)) {
    return "Tanda terima aktif untuk kartu pekerjaan ini sudah ada, jadi yang baru tidak dibuat supaya tidak dobel. Buka tanda terima yang sudah terhubung dari kartu pekerjaan.";
  }
  if (/receipts|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)) {
    return "Tabel tanda terima (receipts) belum ada di database. Jalankan SQL supabase/tanda-terima.sql di Supabase SQL Editor, lalu muat ulang halaman.";
  }
  return `Tanda terima gagal dimuat: ${message}`;
}
function rabTableError(message: string): string {
  if (/duplicate key|unique|_satu_aktif|23505/i.test(message)) {
    return "RAB aktif untuk kartu pekerjaan ini sudah ada, jadi yang baru tidak dibuat supaya tidak dobel. Buka rab yang sudah terhubung dari kartu pekerjaan.";
  }
  if (/rabs|rab_items|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)) {
    return "Tabel RAB (rabs & rab_items) belum ada di database. Jalankan SQL RAB di Supabase SQL Editor (file supabase/rab.sql / bagian RAB di supabase/schema.sql), lalu muat ulang halaman.";
  }
  return `RAB gagal dimuat: ${message}`;
}

export const PROOF_BUCKET = "payment-proofs";
/** PDF disimpan apa adanya, jadi dibatasi 5 MB. */
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
/**
 * Foto bukti dikompres otomatis sebelum disimpan (target ±350 KB),
 * jadi berkas asli dari kamera HP boleh sampai 20 MB.
 */
export const PROOF_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/** Validasi berkas bukti; mengembalikan pesan error atau null bila aman. */
export function paymentProofFileError(file: File, _isDemo: boolean): string | null {
  if (!PROOF_TYPES.includes(file.type)) return "Bukti harus berupa gambar JPG, PNG, WebP, atau PDF.";
  const isImage = file.type.startsWith("image/");
  const max = isImage ? PROOF_IMAGE_MAX_BYTES : PROOF_MAX_BYTES;
  if (file.size > max) {
    return isImage
      ? `Foto bukti maksimal 20 MB (akan dikompres otomatis). Berkas ini ${(file.size / 1024 / 1024).toFixed(1)} MB.`
      : `Ukuran PDF bukti maksimal 5 MB. Berkas ini ${(file.size / 1024 / 1024).toFixed(1)} MB.`;
  }
  return null;
}

/**
 * Siapkan berkas bukti untuk disimpan: foto dikompres kecil di browser
 * (maks 1600px, target ±350 KB, teks tetap terbaca); PDF apa adanya.
 */
async function prepareProofFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  return compressImageFile(file, IMAGE_PRESETS.paymentProof, file.name || "bukti-pembayaran");
}

function proofColumnError(message: string): string | null {
  if (/proof_path|proof_name|column|schema cache|PGRST204|42703/i.test(message)) {
    return "Kolom bukti pembayaran (proof_path/proof_name) belum ada di database. Jalankan SQL bukti pembayaran di Supabase SQL Editor (lihat supabase/schema.sql), lalu coba lagi.";
  }
  return null;
}

function proofStorageError(message: string): string {
  if (/bucket|not found|404|does not exist/i.test(message)) {
    return `Bucket penyimpanan "${PROOF_BUCKET}" belum ada. Jalankan SQL bukti pembayaran (bucket + policy) di Supabase SQL Editor (lihat supabase/schema.sql), lalu coba lagi.`;
  }
  return `Gagal mengunggah bukti pembayaran: ${message}`;
}

function safeProofName(name: string): string {
  const clean = name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(-80);
  return clean || "bukti";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Berkas bukti gagal dibaca."));
    reader.readAsDataURL(file);
  });
}

function scheduleTableError(message: string): string {
  if (/schedules_kind_check|work_records_flow_status_check|check constraint|23514/i.test(message)) {
    return "Jenis Datang ke Workshop belum dikenal database. Jalankan sekali SQL supabase/datang-ke-workshop.sql di Supabase SQL Editor, lalu coba lagi. Data lain tidak berubah.";
  }
  if (/duplicate key|unique|_satu_aktif|23505/i.test(message)) {
    return "Jadwal aktif untuk kartu pekerjaan ini sudah ada, jadi yang baru tidak dibuat supaya tidak dobel. Buka jadwal yang sudah terhubung dari kartu pekerjaan.";
  }
  if (/schedules|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)) {
    return "Tabel jadwal (schedules) belum ada di database. Jalankan SQL jadwal di Supabase SQL Editor (lihat halaman Jadwal atau supabase/schema.sql), lalu muat ulang halaman.";
  }
  return `Jadwal gagal dimuat: ${message}`;
}

function normalizeCatalogMaster<T extends CatalogMaster>(rows: T[]): T[] {
  return rows.map((r) => ({ ...r, name: String(r.name || "").trim(), sort_order: num(r.sort_order), is_active: r.is_active !== false }))
    .filter((r) => r.name)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "id"));
}
type MasterScope = "product" | "service";
function masterTableError(scope: MasterScope, message: string): string {
  const tables = scope === "product" ? /product_categories|product_units/ : /service_categories|service_units/;
  if (tables.test(message) || /relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)) {
    return scope === "product"
      ? "Tabel master kategori & satuan produk belum ada di database. Jalankan SQL supabase/produk-kategori-satuan.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Sebelum itu form produk tetap memakai daftar bawaan."
      : "Tabel master kategori & satuan jasa belum ada di database. Jalankan SQL supabase/jasa-kategori-satuan.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Sebelum itu form jasa tetap memakai daftar bawaan.";
  }
  return `Master kategori & satuan ${scope === "product" ? "produk" : "jasa"} gagal dimuat: ${message}`;
}

function salutationMasterTableError(message: string): string {
  if (/client_salutations|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)) {
    return "Tabel master sapaan pelanggan belum ada di database. Jalankan SQL supabase/pelanggan-sapaan-master.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Sebelum itu dropdown sapaan tetap memakai Bapak, Ibu, Kak, Bapak/Ibu, dan Tanpa Sapaan.";
  }
  return `Master sapaan pelanggan gagal dimuat: ${message}`;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const isDemo = !isSupabaseConfigured;
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [pendingUser, setPendingUser] = useState<Profile | null>(null);
  const userRef = useRef<Profile | null>(null);
  userRef.current = user;
  const [db, setDb] = useState<DB>(() => seedDB());
  const [schedulesError, setSchedulesError] = useState<string | null>(null);
  const [productMasterError, setProductMasterError] = useState<string | null>(null);
  const [serviceMasterError, setServiceMasterError] = useState<string | null>(null);
  const [salutationMasterError, setSalutationMasterError] = useState<string | null>(null);
  const [rabsError, setRabsError] = useState<string | null>(null);
  const [receiptsError, setReceiptsError] = useState<string | null>(null);
  const [modalSqlMissing, setModalSqlMissing] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [kasSqlMissing, setKasSqlMissing] = useState(false);
  const [stageError, setStageError] = useState<string | null>(null);
  const [catatanError, setCatatanError] = useState<string | null>(null);
  const stageSqlMissingRef = useRef(false);
  const dbRef = useRef(db);
  dbRef.current = db;

  const persistDemo = useCallback((next: DB) => {
    dbRef.current = next;
    setDb(next);
    try { localStorage.setItem(DB_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
  }, []);


  /** Catat audit log internal. Fire-and-forget: gagal/SQL belum jalan
   * tidak pernah menggagalkan simpan utama. Khusus admin membacanya. */
  const logAudit = useCallback((entity: string, entityId: string | null, action: string, summary: string) => {
    const actor = userRef.current;
    if (!actor) return;
    const row: AuditLog = {
      id: uid(), actor_id: actor.id, actor_name: actor.name, actor_role: actor.role,
      entity, entity_id: entityId, action, summary, created_at: new Date().toISOString(),
    };
    if (isDemo) {
      const next = { ...dbRef.current, auditLogs: [row, ...(dbRef.current.auditLogs || [])].slice(0, 500) };
      dbRef.current = next; setDb(next);
      try { localStorage.setItem(DB_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    void sb.from("audit_logs").insert(row).then(({ error }) => {
      if (!error && actor.role === "admin") {
        setDb((d) => ({ ...d, auditLogs: [row, ...(d.auditLogs || [])].slice(0, 500) }));
      }
    }, () => undefined);
  }, [isDemo]);

  /**
   * Catat waktu satu tahap pekerjaan (Tahap I). Otomatis penuh:
   * dipanggil store sendiri setiap transisi, Diyan tidak mengisi
   * apa pun. Fire-and-forget seperti audit log: SQL waktu tahap
   * belum dijalankan / gagal catat TIDAK pernah menggagalkan
   * proses utama, hanya analisa durasi yang belum aktif dan
   * notice-nya tampil di detail kartu + Laporan.
   */
  const recordStage = useCallback((
    workId: string,
    stage: WorkStageKey,
    opts?: { at?: string; source?: string; backfilled?: boolean },
  ) => {
    const actor = userRef.current;
    if (!actor || !workId) return;
    const at = opts?.at || new Date().toISOString();
    // Anti dobel: tahap sama dari dua jalur tombol dalam 5 menit
    // hanya dicatat sekali (mis. RAB Disetujui dari kartu + detail RAB).
    const mine = (dbRef.current.workStageEvents || [])
      .filter((e) => e.work_record_id === workId)
      .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)));
    const last = mine[mine.length - 1];
    if (last && last.stage === stage
      && Math.abs(new Date(at).getTime() - new Date(last.occurred_at).getTime()) < 5 * 60000) {
      return;
    }
    const row: WorkStageEvent = {
      id: uid(), work_record_id: workId, stage, occurred_at: at,
      source: opts?.source || "otomatis",
      is_backfilled: Boolean(opts?.backfilled),
      created_by: actor.id, created_at: new Date().toISOString(),
    };
    if (isDemo) {
      const next = { ...dbRef.current, workStageEvents: [...(dbRef.current.workStageEvents || []), row] };
      dbRef.current = next; setDb(next);
      try { localStorage.setItem(DB_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
      return;
    }
    if (stageSqlMissingRef.current) return;
    const sb = getSupabase();
    if (!sb) return;
    void sb.from("work_stage_events").insert(row).then(({ error }) => {
      if (error) {
        if (/work_stage_events|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(error.message)) {
          stageSqlMissingRef.current = true;
          setStageError("Analisa durasi belum aktif. Jalankan SQL supabase/waktu-tahap-durasi.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Semua proses tetap jalan, hanya waktu tahap yang belum tercatat.");
        }
        return;
      }
      setDb((d) => (d.workStageEvents || []).some((e) => e.id === row.id)
        ? d
        : { ...d, workStageEvents: [...(d.workStageEvents || []), row] });
    }, () => undefined);
  }, [isDemo]);

  /**
   * Pembayaran pertama & lunas satu invoice dicatat otomatis dari
   * semua jalur uang masuk: pembayaran invoice, DP kas yang
   * ditempel, koreksi, refund, dan pembatalan pembayaran.
   * Refund/batal yang membuka lunas dicatat "Kembali Belum Lunas"
   * supaya garis waktu tidak berbohong.
   */
  const recordPaymentStages = (
    invoice: Invoice | null | undefined,
    payments: Payment[],
    items: InvoiceItem[],
    source: string,
    backfilled = false,
  ) => {
    if (!invoice?.work_record_id || invoice.status === "batal") return;
    const total = invoiceTotal(invoice, items.filter((i) => i.invoice_id === invoice.id));
    const pay = paymentStageTimes(invoice, payments, total);
    const mine = (dbRef.current.workStageEvents || [])
      .filter((e) => e.work_record_id === invoice.work_record_id)
      .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)));
    const lastStage = mine[mine.length - 1]?.stage;
    if (pay.firstAt && !mine.some((e) => e.stage === "pembayaran_pertama")) {
      recordStage(invoice.work_record_id, "pembayaran_pertama",
        { at: pay.firstAt, source, backfilled });
    }
    if (pay.isLunas && pay.lunasAt && lastStage !== "lunas") {
      recordStage(invoice.work_record_id, "lunas",
        { at: pay.lunasAt, source, backfilled });
    } else if (!pay.isLunas && lastStage === "lunas") {
      recordStage(invoice.work_record_id, "belum_lunas", { source, backfilled });
    }
  };

  const recordPaymentStagesFromDb = (data: DB, invoiceId: string | null | undefined, source: string) => {
    if (!invoiceId) return;
    recordPaymentStages(
      data.invoices.find((i) => i.id === invoiceId), data.payments, data.items, source);
  };

  const loadSupabase = useCallback(async (profile?: Profile | null): Promise<DB | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const [profiles, clients, clientSalutations, products, productCategories, productUnits, serviceCategories, serviceUnits, work, invoices, items, payments, services, schedules, settings, rabs, rabItems, receipts, stockMovements, auditLogs, stageEvents, modalProbe, kasProbe, workProblems, workProblemPhotos, workReports] = await Promise.all([
      sb.from("profiles").select("*").order("created_at"),
      sb.from("clients").select("*").order("name"),
      sb.from("client_salutations").select("*").order("sort_order").order("name"),
      sb.from("products").select("*").order("name"),
      sb.from("product_categories").select("*").order("sort_order").order("name"),
      sb.from("product_units").select("*").order("sort_order").order("name"),
      sb.from("service_categories").select("*").order("sort_order").order("name"),
      sb.from("service_units").select("*").order("sort_order").order("name"),
      sb.from("work_records").select("*").order("work_date", { ascending: false }),
      sb.from("invoices").select("*").order("no", { ascending: false }),
      sb.from("invoice_items").select("*").order("created_at"),
      sb.from("payments").select("*").order("paid_at", { ascending: false }),
      sb.from("services").select("*").order("sort_order"),
      sb.from("schedules").select("*").order("scheduled_date").order("start_time", { ascending: true, nullsFirst: true }),
      sb.from("app_settings").select("*"),
      sb.from("rabs").select("*").order("no", { ascending: false }),
      sb.from("rab_items").select("*").order("created_at"),
      sb.from("receipts").select("*").order("no", { ascending: false }),
      sb.from("stock_movements").select("*").order("created_at", { ascending: false }).limit(500),
      sb.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500),
      // Catatan waktu tahap (Tahap I): tabel belum ada tidak merusak
      // aplikasi; proses tetap jalan, analisa durasi belum aktif.
      sb.from("work_stage_events").select("*").order("occurred_at", { ascending: true }).limit(5000),
      // Probe kolom modal per item: error kolom = SQL modal belum jalan.
      sb.from("invoice_items").select("cost_price,item_kind").limit(1),
      // Probe kolom kas Tahap C: error kolom = SQL kas belum jalan.
      sb.from("payments").select("kind,client_id,verified_at,refund_of").limit(1),
      // Catatan Masalah & Laporan Hasil: tabel belum ada tidak merusak
      // aplikasi; panel menampilkan pesan SQL paket, sistem lama jalan.
      sb.from("work_problems").select("*").order("sort_order").order("created_at"),
      sb.from("work_problem_photos").select("*").order("created_at"),
      sb.from("work_reports").select("*").order("no", { ascending: false }),
    ]);
    // Jadwal bersifat tambahan: bila tabelnya belum dibuat, aplikasi
    // tetap jalan dengan daftar kosong + penanda error khusus jadwal.
    setSchedulesError(schedules.error ? scheduleTableError(schedules.error.message) : null);
    // Master kategori/satuan tambahan: tabel belum dibuat tidak
    // merusak aplikasi; form produk memakai daftar bawaan.
    const masterError = productCategories.error || productUnits.error;
    setProductMasterError(masterError ? masterTableError("product", masterError.message) : null);
    const serviceMasterErr = serviceCategories.error || serviceUnits.error;
    setServiceMasterError(serviceMasterErr ? masterTableError("service", serviceMasterErr.message) : null);
    setSalutationMasterError(clientSalutations.error ? salutationMasterTableError(clientSalutations.error.message) : null);
    // RAB bersifat tambahan: tabel belum dibuat tidak merusak aplikasi.
    const rabError = rabs.error || rabItems.error;
    setRabsError(rabError ? rabTableError(rabError.message) : null);
    // Tanda terima tambahan: tabel belum dibuat tidak merusak aplikasi.
    setReceiptsError(receipts.error ? receiptTableError(receipts.error.message) : null);
    // Persediaan tambahan: tabel riwayat belum dibuat tidak merusak
    // aplikasi; daftar stok tetap tampil dari produk, penyesuaian
    // manual menunggu SQL dijalankan.
    setStockError(stockMovements.error
      ? (/stock_movements|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(stockMovements.error.message)
        ? "Riwayat stok belum aktif. Jalankan SQL supabase/persediaan-stok.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Daftar stok di bawah tetap terbaca dari Produk & Jasa."
        : `Riwayat stok gagal dimuat: ${stockMovements.error.message}`)
      : null);
    setAuditError(auditLogs.error
      ? "Audit log belum aktif. Jalankan SQL audit log sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Perubahan tetap bisa disimpan, hanya belum tercatat."
      : null);
    stageSqlMissingRef.current = Boolean(stageEvents.error);
    setStageError(stageEvents.error
      ? "Analisa durasi belum aktif. Jalankan SQL supabase/waktu-tahap-durasi.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Semua proses tetap jalan, hanya waktu tahap yang belum tercatat."
      : null);
    setCatatanError(workProblems.error || workProblemPhotos.error || workReports.error ? CATATAN_SQL_MESSAGE : null);
    setModalSqlMissing(Boolean(modalProbe.error && /cost_price|item_kind|column|schema cache|PGRST204|42703/i.test(modalProbe.error.message)));
    setKasSqlMissing(Boolean(kasProbe.error && /kind|client_id|verified_at|refund_of|column|schema cache|PGRST204|42703/i.test(kasProbe.error.message)));
    const firstError = [profiles, clients, products, work, invoices, items, payments, services, settings].find((r) => r.error);
    if (firstError?.error) throw new Error(firstError.error.message);
    const settingsObj: Settings = { ...DEFAULT_SETTINGS };
    (settings.data || []).forEach((r: { key: string; value: string }) => { settingsObj[r.key] = r.value; });
    return scopeOwnData({
      profiles: (profiles.data || []) as Profile[],
      clients: ((clients.data || []) as Client[]).map(normalizeClient)
        .sort((a, b) => a.name.localeCompare(b.name, "id") || (a.company_name || "").localeCompare(b.company_name || "", "id")),
      clientSalutations: clientSalutations.error ? [] : normalizeCatalogMaster((clientSalutations.data || []) as ClientSalutationMaster[]),
      products: ((products.data || []) as Product[]).map((p) => ({ ...p, warranty: p.warranty ?? null, sell_price: num(p.sell_price), cost_price: p.cost_price == null ? null : num(p.cost_price) })),
      productCategories: productCategories.error ? [] : normalizeCatalogMaster((productCategories.data || []) as ProductCategory[]),
      productUnits: productUnits.error ? [] : normalizeCatalogMaster((productUnits.data || []) as ProductUnit[]),
      serviceCategories: serviceCategories.error ? [] : normalizeCatalogMaster((serviceCategories.data || []) as ServiceCategory[]),
      serviceUnits: serviceUnits.error ? [] : normalizeCatalogMaster((serviceUnits.data || []) as ServiceUnit[]),
      work: ((work.data || []) as WorkRecord[]).map((w) => ({ ...w, service_fee: num(w.service_fee), parts_cost: num(w.parts_cost), total: num(w.total) })),
      invoices: ((invoices.data || []) as Invoice[]).map(normalizeInvoice),
      items: sortDocumentItems(((items.data || []) as InvoiceItem[]).map((i) => ({ ...i, warranty: i.warranty ?? null, unit: (i.unit || "").trim() || "unit", qty: num(i.qty), unit_price: num(i.unit_price), subtotal: num(i.subtotal), cost_price: i.cost_price == null ? null : num(i.cost_price), item_kind: i.item_kind === "produk" || i.item_kind === "jasa" ? i.item_kind : null, sort_order: i.sort_order == null ? null : num(i.sort_order) }))),
      payments: ((payments.data || []) as Payment[]).map(normalizePayment),
      services: ((services.data || []) as Service[]).map(normalizeService),
      schedules: schedules.error ? [] : ((schedules.data || []) as Schedule[]).map(normalizeSchedule),
      rabs: rabs.error ? [] : ((rabs.data || []) as RabDocument[]).map(normalizeRab),
      rabItems: rabItems.error ? [] : sortDocumentItems(((rabItems.data || []) as RabItem[]).map(normalizeRabItem)),
      receipts: receipts.error ? [] : ((receipts.data || []) as Receipt[]).map(normalizeReceipt),
      auditLogs: auditLogs.error ? [] : ((auditLogs.data || []) as AuditLog[]),
      workStageEvents: stageEvents.error ? [] : ((stageEvents.data || []) as WorkStageEvent[]),
      workProblems: workProblems.error ? [] : ((workProblems.data || []) as WorkProblem[]),
      workProblemPhotos: workProblemPhotos.error ? [] : ((workProblemPhotos.data || []) as WorkProblemPhoto[]),
      workReports: workReports.error ? [] : ((workReports.data || []) as WorkReport[]),
      stockMovements: stockMovements.error ? [] : ((stockMovements.data || []) as StockMovement[]).map((m) => ({ ...m, delta: num(m.delta), balance_after: num(m.balance_after), cost_price: m.cost_price == null ? null : num(m.cost_price) })),
      settings: settingsObj,
    }, profile ?? userRef.current);
  }, []);

  const userIdRef = useRef<string | null>(null);

  /** DB kosong untuk akun menunggu: tidak ada data usaha sama sekali. */
  const emptyDbFor = useCallback((profile: Profile): DB => ({
    profiles: [profile], clients: [], clientSalutations: [], products: [], productCategories: [], productUnits: [], serviceCategories: [], serviceUnits: [], work: [], invoices: [], items: [],
    payments: [], services: [], schedules: [], rabs: [], rabItems: [], receipts: [], stockMovements: [], auditLogs: [], workStageEvents: [], workProblems: [], workProblemPhotos: [], workReports: [],
    settings: { ...DEFAULT_SETTINGS },
  }), []);

  /** Ambil profil sendiri saja (satu-satunya data yang boleh dibaca
   * akun menunggu persetujuan). null = profil belum ada / gagal. */
  const fetchOwnProfile = useCallback(async (uid: string): Promise<Profile | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const { data, error } = await sb.from("profiles").select("*").eq("id", uid).maybeSingle();
    if (error || !data) return null;
    return data as Profile;
  }, []);

  /** Masukkan akun ke keadaan menunggu/nonaktif: tanpa data usaha,
   * tanpa cache, sesi tetap ada untuk tombol Cek Lagi / Keluar. */
  const enterPending = useCallback((profile: Profile) => {
    clearDataCache();
    userIdRef.current = null;
    setUser(null);
    setPendingUser(profile);
    setDb(emptyDbFor(profile));
  }, [emptyDbFor]);

  /** Pesan status untuk akun yang belum boleh masuk. */
  const pendingMessage = useCallback((profile: Profile): string =>
    profileApprovalStatus(profile) === "menunggu"
      ? "Pendaftaran diterima. Akun kamu menunggu persetujuan admin dan belum bisa mengakses data apa pun. Hubungi admin GTG COMPUTER untuk diaktifkan."
      : "Akun ini nonaktif. Hubungi admin GTG COMPUTER.",
  []);

  const reload = useCallback(async () => {
    if (isDemo) { setDb(loadDemoDB()); return; }
    const fresh = await loadSupabase();
    if (fresh) {
      setDb(fresh);
      // Segarkan cache data terakhir milik user yang sedang masuk.
      if (userIdRef.current) saveDataCache(userIdRef.current, fresh);
    }
  }, [isDemo, loadSupabase]);

  // Muat sesi awal
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (isDemo) {
        setDb(loadDemoDB());
        try {
          const email = localStorage.getItem(SESSION_KEY);
          if (email) {
            const found = loadDemoUsers().find((u) => u.email === email && u.is_active);
            if (found) { const { password: _p, ...profile } = found; setUser(profile); }
          }
        } catch { /* abaikan */ }
        if (!cancelled) setReady(true);
        return;
      }
      const sb = getSupabase();
      if (!sb) { setReady(true); return; }
      const { data } = await sb.auth.getSession();
      if (data.session?.user && !cancelled) {
        const uid = data.session.user.id;
        // Gerbang persetujuan DULU: cek profil sendiri sebelum memuat
        // data usaha apa pun. Akun menunggu/nonaktif langsung ke layar
        // menunggu, cache lama dibuang, data usaha tidak pernah dimuat.
        const ownProfile = await fetchOwnProfile(uid);
        if (!cancelled && ownProfile && !isProfileApproved(ownProfile)) {
          enterPending(ownProfile);
          setReady(true);
          return;
        }
        // Stale-while-revalidate (hanya akun aktif): tampilkan data
        // terakhir dari cache dulu agar aplikasi langsung terisi, lalu
        // segarkan dari server di latar.
        const cached = loadDataCache(uid);
        if (cached && !cancelled) {
          const cachedProfile = cached.profiles.find((p) => p.id === uid);
          if (cachedProfile && isProfileApproved(cachedProfile)) {
            setDb(scopeOwnData({ ...cached, workStageEvents: cached.workStageEvents || [], workProblems: cached.workProblems || [], workProblemPhotos: cached.workProblemPhotos || [], workReports: cached.workReports || [] }, cachedProfile));
            setUser(cachedProfile);
            userIdRef.current = uid;
            setReady(true);
          }
        }
        try {
          const fresh = await loadSupabase(ownProfile);
          if (fresh && !cancelled) {
            const profile = fresh.profiles.find((p) => p.id === uid) || ownProfile;
            if (profile && isProfileApproved(profile)) {
              setDb(fresh);
              setUser(profile);
              setPendingUser(null);
              userIdRef.current = uid;
              saveDataCache(uid, fresh);
            } else if (profile) {
              enterPending(profile);
            } else {
              clearDataCache();
              userIdRef.current = null;
              setUser(null);
              await sb.auth.signOut();
            }
          }
        } catch { /* offline: tampilan cache terakhir tetap dipakai */ }
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, [isDemo, loadSupabase, fetchOwnProfile, enterPending]);

  async function login(email: string, password: string): Promise<Result> {
    const clean = email.trim().toLowerCase();
    if (isDemo) {
      const found = loadDemoUsers().find((u) => u.email === clean);
      if (!found || found.password !== password) return { ok: false, error: "Email atau kata sandi salah. (Mode demo: admin@gtgcomputer.my.id / admin123)" };
      if (!isProfileApproved(found)) return { ok: false, error: pendingMessage(found) };
      try { localStorage.setItem(SESSION_KEY, clean); } catch { /* abaikan */ }
      const { password: _p, ...profile } = found;
      setDb(loadDemoDB());
      setUser(profile);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.auth.signInWithPassword({ email: clean, password });
    if (error || !data.user) {
      if (error && /email not confirmed/i.test(error.message)) return { ok: false, error: "Email belum dikonfirmasi. Periksa inbox email kamu." };
      if (error && /rate limit/i.test(error.message)) return { ok: false, error: "Terlalu banyak percobaan masuk. Tunggu beberapa menit." };
      return { ok: false, error: "Email atau kata sandi salah." };
    }
    try {
      // Gerbang persetujuan: profil sendiri dulu, data usaha belakangan.
      const profile = await fetchOwnProfile(data.user.id);
      if (!profile) { await sb.auth.signOut(); return { ok: false, error: "Profil pengguna belum ada. Jalankan SQL skema GTG COMPUTER, lalu coba lagi." }; }
      if (!isProfileApproved(profile)) {
        enterPending(profile);
        return { ok: true, error: pendingMessage(profile) };
      }
      const fresh = await loadSupabase(profile);
      if (!fresh) return { ok: false, error: "Gagal memuat data." };
      setDb(fresh);
      setUser(profile);
      setPendingUser(null);
      userIdRef.current = profile.id;
      saveDataCache(profile.id, fresh);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: `Gagal memuat data: ${e instanceof Error ? e.message : "kesalahan tidak dikenal"}. Pastikan SQL skema sudah dijalankan.` };
    }
  }

  async function register(name: string, email: string, password: string): Promise<Result> {
    if (name.trim().length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
    if (password.length < 6) return { ok: false, error: "Kata sandi minimal 6 karakter." };
    if (isDemo) {
      if (!isRegistrationOpen(dbRef.current.settings.registration_open)) {
        return { ok: false, error: REGISTRATION_CLOSED_MESSAGE };
      }
      return { ok: false, error: "Mode demo: pakai akun contoh admin@gtgcomputer.my.id / admin123." };
    }
    // Pendaftaran lewat server (app/api/register) agar saklar
    // pendaftaran di Pengaturan ditegakkan di server: saat
    // ditutup admin, akun baru ditolak walaupun formulir dilewati.
    let res: Response;
    try {
      res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase(), password }),
      });
    } catch {
      return { ok: false, error: "Tidak bisa menghubungi server. Periksa koneksi internet, lalu coba lagi." };
    }
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean; needsEmailConfirmation?: boolean; error?: string;
    } | null;
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Pendaftaran gagal. Coba lagi." };
    }
    if (!data.needsEmailConfirmation) return login(email, password);
    return { ok: true, error: "Pendaftaran diterima. Periksa email untuk konfirmasi, lalu masuk. Akun baru menunggu persetujuan admin dan belum bisa mengakses data apa pun sampai diaktifkan admin." };
  }

  async function logout(): Promise<void> {
    if (isDemo) { try { localStorage.removeItem(SESSION_KEY); } catch { /* abaikan */ } }
    else { const sb = getSupabase(); if (sb) await sb.auth.signOut(); }
    // Cache data pelanggan tidak boleh tertinggal setelah keluar akun.
    clearDataCache();
    userIdRef.current = null;
    setUser(null);
    setPendingUser(null);
  }

  /** Tombol "Cek Lagi" di layar menunggu: bila admin sudah
   * mengaktifkan, data usaha dimuat dan aplikasi terbuka. */
  async function recheckApproval(): Promise<Result> {
    if (isDemo) return { ok: false, error: "Mode demo tidak memakai persetujuan akun." };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data } = await sb.auth.getSession();
    if (!data.session?.user) return { ok: false, error: "Sesi berakhir. Masuk lagi." };
    const profile = await fetchOwnProfile(data.session.user.id);
    if (!profile) return { ok: false, error: "Profil pengguna belum ada. Hubungi admin." };
    if (!isProfileApproved(profile)) {
      enterPending(profile);
      return { ok: false, error: pendingMessage(profile) };
    }
    try {
      const fresh = await loadSupabase(profile);
      if (!fresh) return { ok: false, error: "Gagal memuat data." };
      setDb(fresh);
      setUser(profile);
      setPendingUser(null);
      userIdRef.current = profile.id;
      saveDataCache(profile.id, fresh);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: `Gagal memuat data: ${e instanceof Error ? e.message : "kesalahan tidak dikenal"}.` };
    }
  }

  // Gerbang tulis di aplikasi: akun menunggu/nonaktif (termasuk sesi
  // lama yang dinonaktifkan admin) tidak bisa mengubah data apa pun.
  // Penegakan utama tetap RLS database (SQL keamanan sekali jalan).
  const guardWrite = (): Result | null => {
    if (isDemo) return null;
    const me = userRef.current;
    if (me && isProfileApproved(me)) return null;
    return { ok: false, error: "Akun kamu belum aktif / menunggu persetujuan admin, jadi tidak bisa mengubah data. Hubungi admin GTG COMPUTER." };
  };

  /**
   * Penjaga kepemilikan: teknisi hanya boleh mengubah data
   * buatannya sendiri. Admin bebas. Dipakai semua mutasi invoice/
   * RAB/tanda terima/pekerjaan/jadwal, termasuk mode demo (db
   * internal demo utuh, yang disaring hanya tampilannya).
   */
  const guardOwn = (createdBy: string | null | undefined, label: string): Result | null => {
    const me = userRef.current;
    if (!me || me.role === "admin") return null;
    if (createdBy && createdBy === me.id) return null;
    return { ok: false, error: `${label} ini bukan buatanmu, jadi tidak bisa kamu ubah. Teknisi hanya mengakses data buatannya sendiri.` };
  };
  /** Cari dokumen lalu periksa kepemilikannya sekaligus. */
  const guardDocument = (kind: "invoice" | "rab" | "receipt" | "work" | "schedule" | "product" | "service" | "client", id: string): Result | null => {
    const d = dbRef.current;
    const doc = kind === "invoice" ? d.invoices.find((i) => i.id === id)
      : kind === "rab" ? d.rabs.find((r) => r.id === id)
      : kind === "receipt" ? d.receipts.find((r) => r.id === id)
      : kind === "work" ? d.work.find((w) => w.id === id)
      : kind === "product" ? d.products.find((x) => x.id === id)
      : kind === "service" ? d.services.find((x) => x.id === id)
      : kind === "client" ? d.clients.find((x) => x.id === id)
      : d.schedules.find((x) => x.id === id);
    const label = kind === "invoice" ? "Invoice" : kind === "rab" ? "RAB"
      : kind === "receipt" ? "Tanda terima" : kind === "work" ? "Pekerjaan"
      : kind === "product" ? "Produk" : kind === "service" ? "Jasa"
      : kind === "client" ? "Pelanggan" : "Jadwal";
    if (!doc) return { ok: false, error: `${label} tidak ditemukan.` };
    return guardOwn(doc.created_by, label);
  };
  /** Hanya admin (pengaturan usaha, Pengguna). */
  const guardAdmin = (label: string): Result | null => {
    const me = userRef.current;
    if (me && me.role === "admin") return null;
    return { ok: false, error: `${label} hanya untuk admin.` };
  };

  /** Item invoice/RAB hanya boleh memakai produk buatan sendiri. */
  const guardCatalogItems = (items: Array<{ product_id: string | null }>): Result | null => {
    for (const item of items) {
      if (!item.product_id) continue;
      const own = guardDocument("product", item.product_id);
      if (own) return own;
    }
    return null;
  };

  /**
   * Stok produk terlacak tidak boleh minus lewat invoice (Tahap B).
   * Jasa (product_id kosong) dan produk tidak terlacak tidak dipaksa
   * stok, sesuai cara GTG beli per penjualan. Pada edit invoice,
   * pemakaian item lama kembali dulu, jadi tersedia = stok tercatat
   * + pemakaian lama invoice ini. Qty dibulatkan per item, sama
   * seperti trigger database.
   */
  const trackedUsage = (items: Array<{ product_id: string | null; qty: number }>) => {
    const usage = new Map<string, number>();
    for (const item of items) {
      if (!item.product_id) continue;
      usage.set(item.product_id, (usage.get(item.product_id) || 0) + Math.round(item.qty));
    }
    return usage;
  };
  const guardInvoiceStock = (
    items: Array<{ product_id: string | null; qty: number }>,
    oldItems: Array<{ product_id: string | null; qty: number }> = [],
  ): Result | null => {
    const needed = trackedUsage(items);
    const returned = trackedUsage(oldItems);
    for (const [productId, qty] of needed) {
      const product = dbRef.current.products.find((x) => x.id === productId);
      if (!product || !product.track_stock) continue;
      const available = product.stock + (returned.get(productId) || 0);
      if (qty > available) {
        return {
          ok: false,
          error: `Stok ${product.name} tidak cukup: invoice ini memakai ${qty} ${product.unit}, stok tersedia ${available} ${product.unit}. Kurangi qty, tambah stok di menu Persediaan, atau matikan Lacak Stok produk ini bila memang beli per penjualan. Invoice belum disimpan.`,
        };
      }
    }
    return null;
  };
  /**
   * Demo: terapkan perubahan stok invoice + catat riwayatnya berlabel
   * nomor invoice, meniru trigger database di mode Supabase.
   */
  const demoInvoiceStock = (products: Product[], deltas: Map<string, number>, reason: string) => {
    const movements: StockMovement[] = [];
    const next = products.map((product) => {
      const delta = deltas.get(product.id) || 0;
      if (!product.track_stock || !delta) return product;
      const balance = product.stock + delta;
      movements.push({
        id: uid(), product_id: product.id, product_name: product.name, delta,
        balance_after: balance, reason, note: null, cost_price: null,
        created_by: user?.id || null, created_at: new Date().toISOString(),
      });
      return { ...product, stock: balance };
    });
    return { products: next, movements };
  };
  const invoiceStockLabel = (no: number) => `INV/${String(no).padStart(5, "0")}`;

  /**
   * Pelanggan yang dipilih untuk dokumen/pekerjaan/jadwal baru harus
   * buatan teknisi sendiri. Pelanggan yang sudah terikat pada
   * dokumen lama yang sedang diedit boleh dipertahankan (namanya
   * tetap terbaca), tetapi tidak bisa dipilih untuk dokumen baru.
   * Sebelum SQL pelanggan, created_by belum ada (undefined) dan
   * pilihan belum bisa dibedakan pemiliknya.
   */
  const guardClientChoice = (clientId: string | null | undefined, existingClientId?: string | null): Result | null => {
    const me = userRef.current;
    if (!me || me.role === "admin" || !clientId) return null;
    if (existingClientId && clientId === existingClientId) return null;
    const client = dbRef.current.clients.find((c) => c.id === clientId);
    if (!client) return { ok: false, error: "Pelanggan tidak ditemukan. Pilih pelanggan buatanmu sendiri atau buat pelanggan baru." };
    if (client.created_by === undefined || client.created_by === me.id || client.shared_with_technicians !== false) return null;
    // Kelanjutan dokumen sendiri (mis. RAB buatanmu dijadikan invoice)
    // untuk pelanggan yang sudah terikat dokumenmu tetap boleh.
    const d = dbRef.current;
    const alreadyMine = [...d.invoices, ...d.rabs, ...d.receipts, ...d.work, ...d.schedules]
      .some((x) => x.client_id === clientId && x.created_by === me.id);
    if (alreadyMine) return null;
    return { ok: false, error: "Pelanggan ini tidak dibagikan ke teknisi. Teknisi hanya bisa memakai pelanggan buatannya sendiri atau yang dibagikan admin — buat pelanggan baru bila perlu." };
  };

  // --- Helper mutasi generik ---
  async function upsertRow<T extends { id: string }>(table: string, row: T, demoApply: (db: DB) => DB): Promise<Result> {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (isDemo) { persistDemo(demoApply(dbRef.current)); return { ok: true }; }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from(table).upsert(row as Record<string, unknown>);
    if (error) {
      // Kolom garansi per item/katalog mungkin belum ditambah (SQL belum
      // dijalankan): simpan tanpa garansi bila memang kosong; bila garansi
      // diisi, jangan diam-diam membuangnya — minta SQL dijalankan.
      if (/company_name|created_by|shared_with_technicians|salutation|email/i.test(error.message)) {
        // Kolom opsional pelanggan mungkin belum ada (SQL belum
        // dijalankan): simpan tanpa kolom yang disebut error saja.
        // Nama perusahaan/tempat yang DIISI tidak boleh hilang
        // diam-diam; minta SQL dijalankan dulu.
        let rest = { ...(row as Record<string, unknown>) };
        let lastError = error.message;
        for (let attempt = 0; attempt < 6; attempt++) {
          if (/company_name/i.test(lastError)) {
            const companyName = (row as { company_name?: string | null }).company_name;
            if (companyName?.trim()) {
              return { ok: false, error: "Kolom Nama perusahaan / tempat (company_name) belum ada di database. Jalankan SQL supabase/pelanggan-perusahaan-tempat.sql di Supabase SQL Editor, lalu coba simpan lagi. Data lain belum disimpan agar nama perusahaan/tempat tidak hilang diam-diam." };
            }
            delete rest.company_name;
            delete rest.signed_company_name;
          }
          if (/salutation/i.test(lastError)) {
            // Sapaan bukan bawaan tidak boleh hilang diam-diam
            // sebelum SQL sapaan dijalankan; bawaan Bapak/Ibu aman
            // disimpan tanpa kolom agar simpan pelanggan tetap jalan.
            const salutation = normalizeClientSalutation(
              (row as { salutation?: string | null }).salutation,
            );
            if (salutation !== "Bapak/Ibu") {
              return { ok: false, error: "Kolom Sapaan pelanggan (salutation) belum ada di database. Jalankan SQL supabase/pelanggan-sapaan.sql di Supabase SQL Editor, lalu coba simpan lagi. Data lain belum disimpan agar pilihan sapaan tidak hilang diam-diam." };
            }
            delete rest.salutation;
          }
          if (/email/i.test(lastError) && table === "clients") {
            // Email yang DIISI tidak boleh hilang diam-diam sebelum
            // SQL pelanggan-email dijalankan; kosong aman dibuang.
            const email = (row as { email?: string | null }).email;
            if (email?.trim()) {
              return { ok: false, error: "Kolom Email pelanggan (email) belum ada di database. Jalankan SQL supabase/pelanggan-email.sql di Supabase SQL Editor, lalu coba simpan lagi. Data lain belum disimpan agar email tidak hilang diam-diam." };
            }
            delete rest.email;
          }
          if (/shared_with_technicians/i.test(lastError)) delete rest.shared_with_technicians;
          if (/created_by/i.test(lastError)) delete rest.created_by;
          const retry = await sb.from(table).upsert(rest);
          if (!retry.error) { await reload(); return { ok: true }; }
          lastError = retry.error.message;
          if (!/company_name|created_by|shared_with_technicians|salutation|email/i.test(lastError)) break;
        }
        return { ok: false, error: lastError };
      }
      if (table === "clients" && /clients_salutation_check|check constraint/i.test(error.message)) {
        const salutation = normalizeClientSalutation((row as { salutation?: string | null }).salutation);
        if (!["Bapak", "Ibu", "Kak", "Bapak/Ibu"].includes(salutation)) {
          return { ok: false, error: "Sapaan ini belum bisa disimpan karena batas sapaan lama masih aktif di database. Jalankan SQL supabase/pelanggan-tanpa-sapaan.sql di Supabase SQL Editor, lalu coba simpan lagi. Data lain belum disimpan agar sapaan tidak hilang diam-diam." };
        }
      }
      if (/backfilled_at/i.test(error.message)) {
        // Kolom penanda dicatat belakangan belum ada (SQL
        // lengkapi-riwayat-invoice belum dijalankan): simpan tanpa
        // kolom itu, penanda berlabel di catatan/deskripsi tetap
        // tersimpan, dan pemanggil menampilkan warning ini di dekat
        // tombol — penanda tidak hilang diam-diam.
        const { backfilled_at: _b, ...rest } = row as Record<string, unknown>;
        const retry = await sb.from(table).upsert(rest);
        if (!retry.error) {
          await reload();
          // Warning hanya bila penanda memang diisi; simpan kartu/
          // jadwal biasa (backfilled_at kosong) tidak ikut diperingatkan.
          const hadMarker = Boolean((row as Record<string, unknown>).backfilled_at);
          return {
            ok: true,
            warning: hadMarker
              ? "Penanda dicatat belakangan tersimpan berlabel di catatan, tetapi kolom resminya belum aktif di database. Jalankan SQL supabase/lengkapi-riwayat-invoice.sql sekali di Supabase SQL Editor project gtg; SQL itu memindahkan label yang sudah ada ke kolom resmi."
              : undefined,
          };
        }
        return { ok: false, error: retry.error.message };
      }
      if (/started_at|completed_at/i.test(error.message)) {
        const { started_at: _s, completed_at: _c2, ...rest } = row as Record<string, unknown>;
        const retry = await sb.from(table).upsert(rest);
        if (!retry.error) { await reload(); return { ok: true }; }
        return { ok: false, error: /check|constraint/i.test(retry.error.message) ? "Status Batal belum aktif di database. Jalankan SQL supabase/proses-kerja.sql di Supabase SQL Editor, lalu coba lagi." : retry.error.message };
      }
      if (/flow_status|rab_id|kind|work_record_id/i.test(error.message) && /column|schema cache|PGRST204|42703/i.test(error.message)) {
        // Kolom workflow belum ada: nilai bermakna tidak boleh hilang diam-diam.
        const r = row as Record<string, unknown>;
        const meaningful = (r.flow_status && r.flow_status !== "booking") || r.rab_id
          || (r.kind && r.kind !== "keluar") || (table === "rabs" && r.work_record_id);
        if (meaningful) {
          return { ok: false, error: "Kolom workflow jadwal-pekerjaan belum ada di database. Jalankan SQL supabase/workflow-jadwal-pekerjaan.sql di Supabase SQL Editor project gtg, lalu coba simpan lagi. Data belum disimpan agar status alur tidak hilang diam-diam." };
        }
        const { flow_status: _f, rab_id: _r, kind: _k, ...rest } = r;
        if (table === "rabs") delete rest.work_record_id;
        const retry = await sb.from(table).upsert(rest);
        if (!retry.error) { await reload(); return { ok: true }; }
        return { ok: false, error: retry.error.message };
      }
      if (/sparepart_name|sparepart_status|sparepart_eta|estimated_done/i.test(error.message) && table === "work_records") {
        const r = row as Record<string, unknown>;
        if (r.flow_status === "menunggu_sparepart" || r.sparepart_name || r.sparepart_eta) {
          return { ok: false, error: "Kolom menunggu sparepart belum ada di database. Jalankan SQL supabase/alur-sparepart-tanda-terima.sql di Supabase SQL Editor project gtg, lalu coba simpan lagi. Data belum disimpan agar status sparepart tidak hilang diam-diam." };
        }
        const { sparepart_name: _sn, sparepart_status: _ss, sparepart_eta: _se, estimated_done: _ed, ...rest } = r;
        const retry = await sb.from(table).upsert(rest);
        if (!retry.error) { await reload(); return { ok: true }; }
        return { ok: false, error: retry.error.message };
      }
      if (table === "work_records" && /waiting_kind|waiting_party|waiting_note|waiting_tool|waiting_follow_up|waiting_next_step|waiting_since/i.test(error.message)) {
        // Kolom Menunggu generik belum ada: keterangan tunggu tidak
        // boleh hilang diam-diam; kartu biasa tetap bisa disimpan.
        const r = row as Record<string, unknown>;
        if (r.waiting_kind || r.waiting_note || r.waiting_follow_up) {
          return { ok: false, error: "Kolom Menunggu generik belum ada di database. Jalankan SQL supabase/catatan-masalah-laporan-hasil.sql sekali di Supabase SQL Editor project gtg (satu paket termasuk Menunggu Generik), lalu coba simpan lagi. Data belum disimpan agar keterangan menunggu tidak hilang diam-diam." };
        }
        const { waiting_kind: _wk, waiting_party: _wp, waiting_note: _wn, waiting_tool: _wt,
          waiting_follow_up: _wf, waiting_next_step: _wnext, waiting_since: _wsince, ...rest } = r;
        const retry = await sb.from(table).upsert(rest);
        if (!retry.error) { await reload(); return { ok: true }; }
        return { ok: false, error: retry.error.message };
      }
      if (table === "work_records" && /origin_work_id|complaint|warranty_status|warranty_until/i.test(error.message)) {
        // Kolom komplain garansi belum ada: data komplain tidak boleh
        // hilang diam-diam; kartu biasa tetap bisa disimpan tanpa kolom itu.
        const r = row as Record<string, unknown>;
        if (r.origin_work_id || r.complaint || r.warranty_status || r.warranty_until) {
          return { ok: false, error: "Kolom komplain garansi belum ada di database. Jalankan SQL supabase/komplain-garansi.sql di Supabase SQL Editor project gtg, lalu coba simpan lagi. Data belum disimpan agar hubungan kartu asal dan keluhan tidak hilang diam-diam." };
        }
        const { origin_work_id: _o, complaint: _cp, warranty_status: _ws, warranty_until: _wu, ...rest } = r;
        const retry = await sb.from(table).upsert(rest);
        if (!retry.error) { await reload(); return { ok: true }; }
        return { ok: false, error: retry.error.message };
      }
      if (/warranty|column|schema cache|PGRST204|42703/i.test(error.message)) {
        const warranty = (row as { warranty?: string | null }).warranty;
        if (!warranty) {
          const { warranty: _w, ...rest } = row as Record<string, unknown>;
          const retry = await sb.from(table).upsert(rest);
          if (!retry.error) { await reload(); return { ok: true }; }
          return { ok: false, error: retry.error.message };
        }
        return { ok: false, error: "Kolom garansi (warranty) belum ada di database. Jalankan SQL supabase/garansi-per-item.sql di Supabase SQL Editor, lalu coba simpan lagi." };
      }
      if (/check|constraint/i.test(error.message) && table === "work_records" && (row as Record<string, unknown>).flow_status === "menunggu_sparepart") {
        return { ok: false, error: "Status Menunggu Sparepart belum aktif di database. Jalankan SQL supabase/alur-sparepart-tanda-terima.sql di Supabase SQL Editor project gtg, lalu coba lagi." };
      }
      if (/check|constraint/i.test(error.message) && table === "work_records") {
        return { ok: false, error: "Status Batal belum aktif di database. Jalankan SQL supabase/proses-kerja.sql di Supabase SQL Editor, lalu coba lagi." };
      }
      return { ok: false, error: error.message };
    }
    await reload();
    return { ok: true };
  }
  /** Insert item RAB/invoice dengan fallback kolom opsional belum ada:
   *  - warranty (garansi per item): hanya dibuang bila semua kosong;
   *    bila terisi, simpan ditolak dengan pesan SQL garansi agar
   *    garansi tidak hilang diam-diam.
   *  - unit (satuan item invoice): dibuang agar simpan tetap jalan
   *    sebelum SQL invoice-item-satuan; unitStripped=true bila ada
   *    satuan selain "unit" yang belum tersimpan permanen.
   *  - sort_order (urutan item): dibuang agar simpan tetap jalan
   *    sebelum SQL urutan-item-dokumen; orderStripped=true agar
   *    pemanggil memberi peringatan urutan belum permanen. */
  async function insertItems(table: string, rows: Array<Record<string, unknown>>): Promise<{ error: string | null; unitStripped: boolean; orderStripped: boolean; costStripped?: boolean }> {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase belum dikonfigurasi.", unitStripped: false, orderStripped: false };
    if (rows.length === 0) return { error: null, unitStripped: false, orderStripped: false };
    let current = rows;
    let unitStripped = false;
    let orderStripped = false;
    for (let attempt = 0; attempt < 7; attempt++) {
      const { error } = await sb.from(table).insert(current);
      if (!error) return { error: null, unitStripped, orderStripped };
      if (!/warranty|unit|sort_order|cost_price|item_kind|column|schema cache|PGRST204|42703/i.test(error.message)) {
        return { error: error.message, unitStripped, orderStripped };
      }
      const hasWarranty = current.some((r) => "warranty" in r);
      const hasUnit = table === "invoice_items" && current.some((r) => "unit" in r);
      const hasOrder = current.some((r) => "sort_order" in r);
      const hasCost = table === "invoice_items" && current.some((r) => "cost_price" in r || "item_kind" in r);
      if ((/cost_price|item_kind/i.test(error.message)) && hasCost) {
        if (current.some((r) => r.cost_price != null)) {
          return { error: "Kolom modal per item (cost_price) belum ada di database. Jalankan SQL supabase/modal-item-invoice.sql di Supabase SQL Editor, lalu coba simpan lagi. Modal tidak dibuang diam-diam.", unitStripped, orderStripped };
        }
        current = current.map(({ cost_price: _c, item_kind: _k, ...rest }) => rest);
        continue;
      }
      if (/sort_order/i.test(error.message) && hasOrder) {
        orderStripped = true;
        current = current.map(({ sort_order: _o, ...rest }) => rest);
        continue;
      }
      if (/warranty/i.test(error.message) && hasWarranty) {
        if (current.some((r) => r.warranty)) {
          return { error: "Kolom garansi per item (warranty) belum ada di database. Jalankan SQL supabase/garansi-per-item.sql di Supabase SQL Editor, lalu coba simpan lagi.", unitStripped, orderStripped };
        }
        current = current.map(({ warranty: _w, ...rest }) => rest);
        continue;
      }
      if (hasCost) {
        if (current.some((r) => r.cost_price != null)) {
          return { error: "Kolom modal per item (cost_price) belum ada di database. Jalankan SQL supabase/modal-item-invoice.sql di Supabase SQL Editor, lalu coba simpan lagi. Modal tidak dibuang diam-diam.", unitStripped, orderStripped };
        }
        current = current.map(({ cost_price: _c, item_kind: _k, ...rest }) => rest);
        continue;
      }
      if (hasUnit) {
        if (current.some((r) => typeof r.unit === "string" && r.unit.trim() && r.unit.trim().toLowerCase() !== "unit")) unitStripped = true;
        current = current.map(({ unit: _u, ...rest }) => rest);
        continue;
      }
      if (hasOrder) {
        orderStripped = true;
        current = current.map(({ sort_order: _o, ...rest }) => rest);
        continue;
      }
      if (hasWarranty) {
        if (current.some((r) => r.warranty)) {
          return { error: "Kolom garansi per item (warranty) belum ada di database. Jalankan SQL supabase/garansi-per-item.sql di Supabase SQL Editor, lalu coba simpan lagi.", unitStripped, orderStripped };
        }
        current = current.map(({ warranty: _w, ...rest }) => rest);
        continue;
      }
      return { error: error.message, unitStripped, orderStripped };
    }
    return { error: "Gagal menyimpan item. Muat ulang halaman lalu coba lagi.", unitStripped, orderStripped };
  }
  const UNIT_SQL_WARNING = "Invoice tersimpan, tetapi satuan item selain \"unit\" belum tersimpan permanen karena kolom satuan belum ada di database. Jalankan SQL supabase/invoice-item-satuan.sql di Supabase SQL Editor, lalu edit dan simpan ulang invoice ini agar satuannya tercatat.";
  const ORDER_SQL_WARNING = "Dokumen tersimpan, tetapi urutan item belum tersimpan permanen karena kolom urutan belum ada di database. Jalankan SQL supabase/urutan-item-dokumen.sql di Supabase SQL Editor, lalu edit dan simpan ulang dokumen ini agar urutannya tercatat.";
  const itemWarnings = (res: { unitStripped: boolean; orderStripped: boolean }) =>
    [res.unitStripped ? UNIT_SQL_WARNING : "", res.orderStripped ? ORDER_SQL_WARNING : ""].filter(Boolean).join(" ");
  async function deleteRow(table: string, id: string, demoApply: (db: DB) => DB): Promise<Result> {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (isDemo) { persistDemo(demoApply(dbRef.current)); return { ok: true }; }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.from(table).delete().eq("id", id).select("id");
    if (error) return { ok: false, error: error.message };
    if (!data || data.length === 0) {
      return { ok: false, error: "Data tidak bisa dihapus (bukan buatanmu, atau masih terikat riwayat pengguna lain). Muat ulang halaman lalu coba lagi." };
    }
    await reload();
    return { ok: true };
  }
  const replaceById = <T extends { id: string }>(list: T[], row: T): T[] =>
    list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [row, ...list];

  const saveClient: Store["saveClient"] = async (c) => {
    const existing = c.id ? dbRef.current.clients.find((x) => x.id === c.id) : undefined;
    if (c.id && existing && existing.created_by !== undefined) {
      const own = guardOwn(existing.created_by, "Pelanggan"); if (own) return own;
    }
    if (c.id && !existing) return { ok: false, error: "Pelanggan tidak ditemukan." };
    const row: Client = {
      id: c.id || uid(), created_by: existing?.created_by || user?.id || null,
      shared_with_technicians: c.shared_with_technicians ?? existing?.shared_with_technicians ?? true,
      name: c.name.trim(), company_name: c.company_name !== undefined ? (c.company_name?.trim() || null) : existing?.company_name ?? null,
      salutation: normalizeClientSalutation(c.salutation !== undefined ? c.salutation : existing?.salutation),
      whatsapp: c.whatsapp ?? existing?.whatsapp ?? null,
      email: c.email !== undefined ? (c.email?.trim().toLowerCase() || null) : existing?.email ?? null,
      address: c.address ?? existing?.address ?? null,
      // Catatan Umum tersimpan terenkripsi lewat API server, bukan
      // kolom plaintext clients.notes. Nilai lama hanya dipertahankan
      // di memori/demo agar bisa ditampilkan + dimigrasikan kartu;
      // payload Supabase tidak pernah mengirim notes lagi.
      notes: existing?.notes ?? null,
      is_active: c.is_active ?? existing?.is_active ?? true, created_at: existing?.created_at || new Date().toISOString(),
    };
    if (!row.name) return { ok: false, error: "Nama pelanggan wajib diisi." };
    const { created_at: _c, notes: _n, ...payload } = row;
    const res = await upsertRow("clients", isDemo ? row : (payload as Client), (d) => ({ ...d, clients: replaceById(d.clients, row) }));
    if (res.ok) logAudit("pelanggan", row.id, existing ? "ubah" : "buat", `${existing ? "Mengubah" : "Membuat"} pelanggan ${clientDisplayName(row)}`);
    return { ...res, id: row.id };
  };

  const saveProduct: Store["saveProduct"] = async (p) => {
    if (p.id) { const own = guardDocument("product", p.id); if (own) return own; }
    const existing = p.id ? dbRef.current.products.find((x) => x.id === p.id) : undefined;
    const row: Product = {
      id: p.id || uid(), created_by: existing?.created_by || user?.id || null, name: p.name.trim(), sku: p.sku ?? existing?.sku ?? null,
      category: (p.category ?? existing?.category ?? "Sparepart").trim() || "Lainnya",
      sell_price: p.sell_price ?? existing?.sell_price ?? 0,
      cost_price: p.cost_price !== undefined ? p.cost_price : existing?.cost_price ?? null,
      unit: p.unit ?? existing?.unit ?? "pcs",
      track_stock: p.track_stock ?? existing?.track_stock ?? false,
      stock: p.stock ?? existing?.stock ?? 0, min_stock: p.min_stock ?? existing?.min_stock ?? 0,
      description: p.description ?? existing?.description ?? null,
      warranty: p.warranty !== undefined ? p.warranty : existing?.warranty ?? null,
      is_active: p.is_active ?? existing?.is_active ?? true,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    if (!row.name) return { ok: false, error: "Nama produk wajib diisi." };
    const { created_at: _c, updated_at: _u, ...payload } = row;
    const res = await upsertRow("products", isDemo ? row : (payload as Product), (d) => ({ ...d, products: replaceById(d.products, row) }));
    if (res.ok) logAudit("produk", row.id, existing ? "ubah" : "buat", `${existing ? "Mengubah" : "Membuat"} produk ${row.name}, harga jual Rp${row.sell_price.toLocaleString("id-ID")}, stok ${row.stock} ${row.unit}`);
    return { ...res, id: row.id };
  };

  const adjustStock: Store["adjustStock"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Persediaan"); if (adminOnly) return adminOnly;
    const product = dbRef.current.products.find((x) => x.id === input.product_id);
    if (!product) return { ok: false, error: "Produk tidak ditemukan." };
    const delta = Math.round(input.delta);
    if (!delta) return { ok: false, error: "Jumlah perubahan stok tidak boleh nol." };
    const reason = input.reason.trim();
    if (!reason) return { ok: false, error: "Alasan perubahan stok wajib diisi." };
    const cost = input.cost_price == null ? null : Math.max(0, Math.round(input.cost_price));
    const balance = product.stock + delta;
    if (balance < 0) return { ok: false, error: `Stok ${product.name} hanya ${product.stock} ${product.unit}, tidak bisa dikurangi ${Math.abs(delta)}.` };
    if (isDemo) {
      const movement: StockMovement = {
        id: uid(), product_id: product.id, product_name: product.name, delta,
        balance_after: balance, reason, note: input.note?.trim() || null,
        cost_price: cost, created_by: user?.id || null, created_at: new Date().toISOString(),
      };
      persistDemo({
        ...dbRef.current,
        products: dbRef.current.products.map((x) => x.id === product.id
          ? { ...x, track_stock: true, stock: balance, cost_price: cost ?? x.cost_price } : x),
        stockMovements: [movement, ...dbRef.current.stockMovements],
      });
      logAudit("stok", product.id, "sesuaikan", `Stok ${product.name} ${delta > 0 ? "+" : ""}${delta} ${product.unit} menjadi ${balance} (${reason})`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.rpc("adjust_stock_manual", {
      p_product_id: input.product_id, p_delta: delta, p_reason: reason,
      p_note: input.note?.trim() || null, p_cost_price: cost,
    });
    if (error) {
      if (/adjust_stock_manual|stock_movements|function|schema cache|PGRST202|42883|does not exist/i.test(error.message)) {
        return { ok: false, error: "Persediaan belum aktif di database. Jalankan SQL supabase/persediaan-stok.sql sekali di Supabase SQL Editor project gtg, lalu coba lagi." };
      }
      return { ok: false, error: error.message };
    }
    logAudit("stok", product.id, "sesuaikan", `Stok ${product.name} ${delta > 0 ? "+" : ""}${delta} ${product.unit} menjadi ${balance} (${reason})`);
    await reload();
    return { ok: true };
  };

  const saveWork: Store["saveWork"] = async (w) => {
    if (w.id) { const own = guardDocument("work", w.id); if (own) return own; }
    const existing = w.id ? dbRef.current.work.find((x) => x.id === w.id) : undefined;
    const clientGuard = guardClientChoice(
      w.client_id !== undefined ? w.client_id : existing?.client_id ?? null, existing?.client_id);
    if (clientGuard) return clientGuard;
    // Satu kartu satu RAB aktif (aturan satu-satu).
    if (w.rab_id && w.rab_id !== existing?.rab_id) {
      const rab = dbRef.current.rabs.find((r) => r.id === w.rab_id);
      if (rab && rab.status !== "batal" && rab.work_record_id && rab.work_record_id !== w.id) {
        return { ok: false, error: `RAB ${rabNoLabel(rab.no)} sudah terhubung ke kartu pekerjaan lain, jadi tidak ditempel ke kartu ini.` };
      }
      if (existing) {
        const linked = linkedRabForWork(dbRef.current.rabs, existing);
        if (linked && linked.id !== w.rab_id) {
          return { ok: false, error: `Kartu pekerjaan ini sudah punya RAB aktif ${rabNoLabel(linked.no)}. RAB baru tidak ditempel supaya tidak dobel; buka RAB yang sudah terhubung.` };
        }
      }
    }
    // Harga pekerjaan tidak lagi dimasukkan manual: harga berasal dari
    // katalog Produk & Jasa lewat RAB/Invoice. Biaya manual lama pada
    // kartu yang sudah ada dipertahankan apa adanya sebagai riwayat dan
    // tidak bisa diubah dari form; kartu baru selalu mulai dari nol.
    const service = existing?.service_fee ?? 0;
    const parts = existing?.parts_cost ?? 0;
    const row: WorkRecord = {
      id: w.id || uid(), work_date: w.work_date || existing?.work_date || todayISO(),
      client_id: w.client_id !== undefined ? w.client_id : existing?.client_id ?? null,
      job_type: w.job_type || existing?.job_type || "Lainnya",
      description: (w.description ?? existing?.description ?? "").trim(),
      device: w.device !== undefined ? w.device : existing?.device ?? null,
      status: w.status || existing?.status || "menunggu",
      // Waktu eksplisit dari pemanggil menang (Lengkapi Riwayat
      // mencatat tanggal pekerjaan lampau, bukan waktu menekan tombol).
      started_at: w.started_at !== undefined ? w.started_at
        : (w.status || existing?.status) === "proses" || (w.status || existing?.status) === "selesai"
          ? existing?.started_at || new Date().toISOString() : existing?.started_at ?? null,
      completed_at: w.completed_at !== undefined ? w.completed_at
        : (w.status || existing?.status) === "selesai"
          ? existing?.completed_at || new Date().toISOString() : null,
      service_fee: service, parts_cost: parts, total: service + parts,
      payment_method: existing?.payment_method ?? null,
      notes: w.notes !== undefined ? w.notes : existing?.notes ?? null,
      flow_status: w.flow_status !== undefined ? w.flow_status : existing?.flow_status ?? null,
      rab_id: w.rab_id !== undefined ? w.rab_id : existing?.rab_id ?? null,
      origin_work_id: w.origin_work_id !== undefined ? w.origin_work_id : existing?.origin_work_id ?? null,
      complaint: w.complaint !== undefined ? (w.complaint?.trim() || null) : existing?.complaint ?? null,
      warranty_status: w.warranty_status !== undefined ? w.warranty_status : existing?.warranty_status ?? null,
      warranty_until: w.warranty_until !== undefined ? w.warranty_until : existing?.warranty_until ?? null,
      sparepart_name: w.sparepart_name !== undefined ? (w.sparepart_name?.trim() || null) : existing?.sparepart_name ?? null,
      sparepart_status: w.sparepart_status !== undefined ? w.sparepart_status : existing?.sparepart_status ?? null,
      sparepart_eta: w.sparepart_eta !== undefined ? w.sparepart_eta : existing?.sparepart_eta ?? null,
      estimated_done: w.estimated_done !== undefined ? w.estimated_done : existing?.estimated_done ?? null,
      waiting_kind: w.waiting_kind !== undefined ? w.waiting_kind : existing?.waiting_kind ?? null,
      waiting_party: w.waiting_party !== undefined ? (w.waiting_party?.trim() || null) : existing?.waiting_party ?? null,
      waiting_note: w.waiting_note !== undefined ? (w.waiting_note?.trim() || null) : existing?.waiting_note ?? null,
      waiting_tool: w.waiting_tool !== undefined ? (w.waiting_tool?.trim() || null) : existing?.waiting_tool ?? null,
      waiting_follow_up: w.waiting_follow_up !== undefined ? w.waiting_follow_up : existing?.waiting_follow_up ?? null,
      waiting_next_step: w.waiting_next_step !== undefined ? (w.waiting_next_step?.trim() || null) : existing?.waiting_next_step ?? null,
      waiting_since: w.waiting_since !== undefined ? w.waiting_since : existing?.waiting_since ?? null,
      backfilled_at: w.backfilled_at !== undefined ? w.backfilled_at : existing?.backfilled_at ?? null,
      created_by: existing?.created_by || user?.id || null,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    if (!row.description) return { ok: false, error: "Deskripsi pekerjaan wajib diisi." };
    if (row.flow_status === "menunggu_sparepart" && (!row.sparepart_name || !row.sparepart_eta)) {
      return { ok: false, error: "Menunggu Sparepart wajib diisi: sparepart apa dan estimasi datangnya. Isi dulu, lalu simpan lagi." };
    }
    // Menunggu generik (workflow simple): flow ditunda dengan
    // waiting_kind terisi wajib lengkap. Ditunda lama tanpa
    // waiting_kind tetap sah (data lama tidak dipaksa).
    const waitingFlows = ["ditunda", "menunggu_sparepart", "menunggu_persetujuan_rab"];
    if (row.flow_status && !waitingFlows.includes(row.flow_status)) {
      // Keluar dari Menunggu: keterangan tunggu kini dibersihkan,
      // riwayatnya tetap di work_stage_events + audit log.
      row.waiting_kind = null; row.waiting_party = null; row.waiting_note = null;
      row.waiting_tool = null; row.waiting_follow_up = null;
      row.waiting_next_step = null; row.waiting_since = null;
    }
    if (row.flow_status === "ditunda" && row.waiting_kind) {
      const missing = [
        !row.waiting_party && "pihak yang ditunggu",
        !row.waiting_note && "keterangan",
        (row.waiting_kind === "sparepart" || row.waiting_kind === "alat_tidak_dibawa") && !row.waiting_tool && "alat/part",
        !row.waiting_follow_up && "estimasi follow-up",
        !row.waiting_next_step && "langkah berikutnya",
      ].filter(Boolean);
      if (missing.length) {
        return { ok: false, error: `Menunggu wajib diisi lengkap: ${missing.join(", ")}. Isi dulu, lalu simpan lagi.` };
      }
      if (!row.waiting_since) row.waiting_since = new Date().toISOString();
    }
    // Case Catatan Masalah yang masih Terbuka/Menunggu menahan kartu
    // masuk Selesai: selesaikan case-nya dulu (masalah+tindakan+hasil).
    const prevFlowForSync = existing ? effectiveFlow(existing) : null;
    if (existing && row.flow_status && ["selesai", "invoice_dibuat"].includes(row.flow_status)
      && prevFlowForSync && !["selesai", "invoice_dibuat"].includes(prevFlowForSync)) {
      const open = openProblems(dbRef.current.workProblems, row.id);
      if (open.length) {
        return { ok: false, error: `Kartu belum bisa Selesai: masih ada ${open.length} masalah Terbuka/Menunggu di Catatan Masalah & Hasil (${open[0].problem_found}). Selesaikan case itu dulu (tindakan + hasil akhir), lalu tandai kartu Selesai.` };
      }
    }
    const { total: _t, created_at: _c, updated_at: _u, ...payload } = row;
    const res = await upsertRow("work_records", isDemo ? row : (payload as WorkRecord), (d) => ({ ...d, work: replaceById(d.work, row) }));
    if (res.ok) {
      // Waktu tahap dicatat otomatis di sini, satu pintu untuk semua
      // jalur tombol (Pekerjaan, Jadwal, tanda terima, edit form).
      const stageFromFlow = (flow: WorkFlowStatus, prev: WorkFlowStatus | null): WorkStageKey =>
        flow === "selesai" && prev === "dikerjakan_lokasi" ? "selesai_lokasi"
        : (flow === "dikerjakan_lokasi" || flow === "barang_workshop") && prev === "menunggu_sparepart" ? "sparepart_datang"
        : flow === "terjadwal" && prev === "siap_diantar" ? "antar_kembali"
        : flow;
      const backfilledNow = Boolean(row.backfilled_at && !existing?.backfilled_at);
      if (!existing) {
        if (row.backfilled_at) {
          recordStage(row.id, "invoice_dibuat", {
            at: row.completed_at || undefined,
            source: "dicatat_belakangan", backfilled: true,
          });
        } else if (row.flow_status) {
          recordStage(row.id, stageFromFlow(row.flow_status, null), {
            at: row.flow_status === "selesai" || row.flow_status === "invoice_dibuat"
              ? row.completed_at || undefined : undefined,
          });
        } else if (row.status === "selesai") {
          recordStage(row.id, "selesai", { at: row.completed_at || undefined });
        } else if (row.status === "proses") {
          recordStage(row.id, "dikerjakan_lokasi");
        } else if (row.status !== "batal") {
          recordStage(row.id, "booking");
        }
      } else {
        const prevFlow = effectiveFlow(existing);
        const newFlow = row.flow_status || prevFlow;
        if (newFlow !== prevFlow) {
          recordStage(row.id, stageFromFlow(newFlow, prevFlow), {
            at: (newFlow === "selesai" || newFlow === "invoice_dibuat") && w.completed_at
              ? w.completed_at : undefined,
            source: backfilledNow ? "dicatat_belakangan" : "otomatis",
            backfilled: backfilledNow,
          });
        } else if (row.status !== existing.status && row.status === "selesai") {
          recordStage(row.id, "selesai", { at: w.completed_at || undefined });
        } else if (row.status !== existing.status && row.status === "proses"
          && existing.status === "menunggu") {
          recordStage(row.id, "dikerjakan_lokasi");
        }
      }
    }
    if (res.ok && existing && (row.waiting_kind !== existing.waiting_kind
      || row.waiting_note !== existing.waiting_note
      || row.waiting_follow_up !== existing.waiting_follow_up)) {
      logAudit("pekerjaan", row.id, "menunggu",
        row.waiting_kind
          ? `Menunggu ${row.waiting_kind}: ${row.description} — ${row.waiting_note || ""} (ditunggu: ${row.waiting_party || "-"}, follow-up ${row.waiting_follow_up || "-"})`
          : `Selesai menunggu: ${row.description} lanjut ${row.flow_status || row.status}`);
    }
    if (res.ok && row.flow_status) {
      const sync = await syncReceiptsForWork(row.id, row.flow_status, prevFlowForSync);
      if (!sync.ok) return { ok: false, id: row.id, error: sync.error };
      // Status case mengikuti Menunggu kartu: masuk Menunggu -> case
      // terbuka jadi Menunggu; keluar Menunggu -> kembali Terbuka.
      const waitingFlowsSync = ["ditunda", "menunggu_sparepart", "menunggu_persetujuan_rab"];
      const wasWaiting = prevFlowForSync ? waitingFlowsSync.includes(prevFlowForSync) : false;
      const isWaiting = waitingFlowsSync.includes(row.flow_status);
      if (wasWaiting !== isWaiting) {
        await syncProblemWaitingStatus(row.id, isWaiting, row.waiting_tool || row.sparepart_name);
      }
    }
    return { ...res, id: row.id };
  };

  const deleteClient: Store["deleteClient"] = async (id) => {
    const d = dbRef.current;
    const client = d.clients.find((x) => x.id === id);
    if (!client) return { ok: false, error: "Pelanggan tidak ditemukan." };
    if (client.created_by !== undefined) {
      const own = guardOwn(client.created_by, "Pelanggan"); if (own) return own;
    }
    const refs = [
      [d.work.filter((x) => x.client_id === id).length, "pekerjaan"],
      [d.invoices.filter((x) => x.client_id === id).length, "invoice"],
      [d.rabs.filter((x) => x.client_id === id).length, "RAB"],
      [d.receipts.filter((x) => x.client_id === id).length, "tanda terima"],
      [d.schedules.filter((x) => x.client_id === id).length, "jadwal"],
    ].filter(([n]) => Number(n) > 0).map(([n, label]) => `${n} ${label}`);
    if (refs.length > 0) {
      return { ok: false, error: `Pelanggan "${clientDisplayName(client)}" tidak bisa dihapus karena masih punya riwayat: ${refs.join(", ")}. Dokumen lama harus tetap utuh — gunakan tombol Nonaktifkan bila pelanggan sudah tidak dipakai.` };
    }
    const res = await deleteRow("clients", id, (db) => ({ ...db, clients: db.clients.filter((x) => x.id !== id) }));
    if (res.ok) logAudit("pelanggan", id, "hapus", `Menghapus pelanggan ${clientDisplayName(client)}`);
    return res;
  };

  const bulkSetClientSharing: Store["bulkSetClientSharing"] = async (ids, shared) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Mengubah berbagi pelanggan"); if (adminOnly) return adminOnly;
    const uniqueIds = [...new Set(ids)].filter((id) => dbRef.current.clients.some((c) => c.id === id));
    if (uniqueIds.length === 0) return { ok: false, error: "Tidak ada pelanggan yang dipilih." };
    if (isDemo) {
      persistDemo({ ...dbRef.current, clients: dbRef.current.clients.map((c) => (uniqueIds.includes(c.id) ? { ...c, shared_with_technicians: shared } : c)) });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.from("clients")
      .update({ shared_with_technicians: shared }).in("id", uniqueIds).select("id");
    if (error) {
      if (/shared_with_technicians|column|schema cache|PGRST204|42703/i.test(error.message)) {
        return { ok: false, error: "Kolom berbagi pelanggan belum ada di database. Jalankan SQL supabase/pelanggan-berbagi-teknisi.sql di Supabase SQL Editor, lalu coba lagi." };
      }
      return { ok: false, error: error.message };
    }
    if (!data || data.length === 0) return { ok: false, error: "Tidak ada pelanggan yang berubah. Muat ulang halaman lalu coba lagi." };
    await reload();
    return { ok: true };
  };

  const deleteProduct: Store["deleteProduct"] = async (id) => {
    const own = guardDocument("product", id); if (own) return own;
    const product = dbRef.current.products.find((x) => x.id === id);
    const res = await deleteRow("products", id, (d) => ({
      ...d,
      products: d.products.filter((x) => x.id !== id),
      items: d.items.map((i) => (i.product_id === id ? { ...i, product_id: null } : i)),
      rabItems: d.rabItems.map((i) => (i.product_id === id ? { ...i, product_id: null } : i)),
    }));
    if (res.ok) logAudit("produk", id, "hapus", `Menghapus produk ${product?.name || id}`);
    return res;
  };


  // --- Master kategori & satuan katalog produk/jasa (admin) ---
  // Satu inti generik untuk Produk dan Jasa: bedanya hanya tabel
  // master, tabel pemakai (products/services), dan label pesan.
  interface MasterConfig {
    /** Label ruang lingkup untuk pesan, mis. "Produk" / "Jasa". */
    scopeLabel: string;
    /** Label pemakai untuk pesan jumlah, mis. "produk" / "jasa". */
    entityLabel: string;
    list: CatalogMaster[];
    table: string;
    entityTable: string;
    field: "category" | "unit";
    entities: Array<{ category: string; unit: string }>;
    /** DB demo sesudah daftar master diganti (dan pemakai di-rename). */
    applyDemo: (rows: CatalogMaster[], rename?: { from: string; to: string }) => DB;
  }
  const masterConfig = (scope: MasterScope, kind: CatalogMasterKind): MasterConfig => {
    const d = dbRef.current;
    const field = kind === "category" ? "category" : "unit";
    const renamedEntities = <T extends { category: string; unit: string }>(rows: T[], rename?: { from: string; to: string }): T[] =>
      rename ? rows.map((x) => x[field].trim().toLowerCase() === rename.from.trim().toLowerCase()
        ? { ...x, [field]: rename.to } : x) : rows;
    if (scope === "product") {
      return {
        scopeLabel: "Produk", entityLabel: "produk",
        list: (kind === "category" ? d.productCategories : d.productUnits) || [],
        table: kind === "category" ? "product_categories" : "product_units",
        entityTable: "products", field, entities: d.products,
        applyDemo: (rows, rename) => ({
          ...d,
          productCategories: kind === "category" ? rows as ProductCategory[] : d.productCategories,
          productUnits: kind === "unit" ? rows as ProductUnit[] : d.productUnits,
          products: renamedEntities(d.products, rename),
        }),
      };
    }
    return {
      scopeLabel: "Jasa", entityLabel: "jasa",
      list: (kind === "category" ? d.serviceCategories : d.serviceUnits) || [],
      table: kind === "category" ? "service_categories" : "service_units",
      entityTable: "services", field, entities: d.services,
      applyDemo: (rows, rename) => ({
        ...d,
        serviceCategories: kind === "category" ? rows as ServiceCategory[] : d.serviceCategories,
        serviceUnits: kind === "unit" ? rows as ServiceUnit[] : d.serviceUnits,
        services: renamedEntities(d.services, rename),
      }),
    };
  };
  const masterLabel = (kind: CatalogMasterKind) => kind === "category" ? "Kategori" : "Satuan";
  const masterUsage = (cfg: MasterConfig, name: string) =>
    cfg.entities.filter((x) => x[cfg.field].trim().toLowerCase() === name.trim().toLowerCase()).length;
  const masterSqlError = (scope: MasterScope, message: string) =>
    /categories|units|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)
      ? masterTableError(scope, message) : message;

  const saveCatalogMaster = async (
    scope: MasterScope, kind: CatalogMasterKind,
    input: { id?: string; name: string; is_active?: boolean },
  ): Promise<Result> => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const cfg = masterConfig(scope, kind);
    const adminOnly = guardAdmin(`Kelola ${masterLabel(kind)} ${cfg.scopeLabel}`); if (adminOnly) return adminOnly;
    const name = input.name.trim().replace(/\s+/g, " ");
    if (!name) return { ok: false, error: `Nama ${masterLabel(kind).toLowerCase()} wajib diisi.` };
    if (name.length > 60) return { ok: false, error: `Nama ${masterLabel(kind).toLowerCase()} maksimal 60 karakter.` };
    const list = cfg.list;
    const existing = input.id ? list.find((x) => x.id === input.id) : undefined;
    if (input.id && !existing) return { ok: false, error: `${masterLabel(kind)} tidak ditemukan. Muat ulang halaman.` };
    const duplicate = list.find((x) => x.id !== input.id && x.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) return { ok: false, error: `${masterLabel(kind)} "${duplicate.name}" sudah ada.` };
    const row: CatalogMaster = {
      id: existing?.id || uid(), name,
      sort_order: existing?.sort_order ?? (Math.max(0, ...list.map((x) => x.sort_order)) + 10),
      is_active: input.is_active ?? existing?.is_active ?? true,
      created_by: existing?.created_by || user?.id || null,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    const renamed = existing && existing.name !== name ? { from: existing.name, to: name } : undefined;
    if (isDemo) {
      persistDemo(cfg.applyDemo(normalizeCatalogMaster(replaceById(list, row)), renamed));
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { created_at: _c, ...payload } = row;
    const { error } = await sb.from(cfg.table).upsert(payload);
    if (error) {
      if (/duplicate|unique/i.test(error.message)) return { ok: false, error: `${masterLabel(kind)} "${name}" sudah ada.` };
      return { ok: false, error: masterSqlError(scope, error.message) };
    }
    if (renamed) {
      // Perbarui semua pemakai nama lama (admin melihat semua katalog;
      // RLS admin mengizinkan update katalog siapa pun).
      const pattern = renamed.from.replace(/[%_\\]/g, "\\$&");
      const { error: entityError } = await sb.from(cfg.entityTable)
        .update({ [cfg.field]: name })
        .ilike(cfg.field, pattern);
      if (entityError) {
        await reload();
        return { ok: false, error: `${masterLabel(kind)} sudah diganti menjadi "${name}", tetapi ${cfg.entityLabel} lama gagal diperbarui: ${entityError.message}. Edit ${cfg.entityLabel} tersebut manual.` };
      }
    }
    await reload();
    return { ok: true };
  };

  const deleteCatalogMaster = async (scope: MasterScope, kind: CatalogMasterKind, id: string): Promise<Result> => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const cfg = masterConfig(scope, kind);
    const adminOnly = guardAdmin(`Kelola ${masterLabel(kind)} ${cfg.scopeLabel}`); if (adminOnly) return adminOnly;
    const existing = cfg.list.find((x) => x.id === id);
    if (!existing) return { ok: false, error: `${masterLabel(kind)} tidak ditemukan. Muat ulang halaman.` };
    const used = masterUsage(cfg, existing.name);
    if (used > 0) {
      return { ok: false, error: `${masterLabel(kind)} "${existing.name}" tidak bisa dihapus karena masih dipakai ${used} ${cfg.entityLabel}. Ubah kategori/satuan ${cfg.entityLabel} tersebut dulu, atau nonaktifkan ${masterLabel(kind).toLowerCase()} ini.` };
    }
    if (isDemo) {
      persistDemo(cfg.applyDemo(cfg.list.filter((x) => x.id !== id)));
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.from(cfg.table).delete().eq("id", id).select("id");
    if (error) return { ok: false, error: masterSqlError(scope, error.message) };
    if (!data || data.length === 0) return { ok: false, error: `${masterLabel(kind)} tidak bisa dihapus. Muat ulang halaman lalu coba lagi.` };
    await reload();
    return { ok: true };
  };

  const moveCatalogMaster = async (
    scope: MasterScope, kind: CatalogMasterKind, id: string, direction: -1 | 1,
  ): Promise<Result> => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const cfg = masterConfig(scope, kind);
    const adminOnly = guardAdmin(`Kelola ${masterLabel(kind)} ${cfg.scopeLabel}`); if (adminOnly) return adminOnly;
    const list = [...cfg.list].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "id"));
    const index = list.findIndex((x) => x.id === id);
    const target = list[index + direction];
    if (index < 0 || !target) return { ok: true };
    const current = list[index];
    // Tulis ulang urutan 10,20,30... agar hasil geser selalu pasti
    // walau sort_order lama kembar.
    const reordered = [...list];
    reordered[index] = target; reordered[index + direction] = current;
    const rows = reordered.map((x, i) => ({ ...x, sort_order: (i + 1) * 10 }));
    if (isDemo) {
      persistDemo(cfg.applyDemo(rows));
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    for (const row of rows) {
      const { error } = await sb.from(cfg.table).update({ sort_order: row.sort_order }).eq("id", row.id);
      if (error) return { ok: false, error: masterSqlError(scope, error.message) };
    }
    await reload();
    return { ok: true };
  };

  const reorderCatalogMaster = async (
    scope: MasterScope, kind: CatalogMasterKind, orderedIds: string[],
  ): Promise<Result> => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const cfg = masterConfig(scope, kind);
    const adminOnly = guardAdmin(`Kelola ${masterLabel(kind)} ${cfg.scopeLabel}`); if (adminOnly) return adminOnly;
    const byId = new Map(cfg.list.map((x) => [x.id, x]));
    if (orderedIds.length !== cfg.list.length || orderedIds.some((id) => !byId.has(id))) {
      return { ok: false, error: "Urutan berubah. Muat ulang halaman lalu coba lagi." };
    }
    const rows = orderedIds.map((id, i) => ({ ...byId.get(id)!, sort_order: (i + 1) * 10 }));
    if (isDemo) {
      persistDemo(cfg.applyDemo(rows));
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    for (const row of rows) {
      const { error } = await sb.from(cfg.table).update({ sort_order: row.sort_order }).eq("id", row.id);
      if (error) return { ok: false, error: masterSqlError(scope, error.message) };
    }
    await reload();
    return { ok: true };
  };

  const saveProductMaster: Store["saveProductMaster"] = (kind, input) => saveCatalogMaster("product", kind, input);
  const deleteProductMaster: Store["deleteProductMaster"] = (kind, id) => deleteCatalogMaster("product", kind, id);
  const moveProductMaster: Store["moveProductMaster"] = (kind, id, direction) => moveCatalogMaster("product", kind, id, direction);
  const saveServiceMaster: Store["saveServiceMaster"] = (kind, input) => saveCatalogMaster("service", kind, input);
  const deleteServiceMaster: Store["deleteServiceMaster"] = (kind, id) => deleteCatalogMaster("service", kind, id);
  const moveServiceMaster: Store["moveServiceMaster"] = (kind, id, direction) => moveCatalogMaster("service", kind, id, direction);
  const reorderProductMaster: Store["reorderProductMaster"] = (kind, orderedIds) => reorderCatalogMaster("product", kind, orderedIds);
  const reorderServiceMaster: Store["reorderServiceMaster"] = (kind, orderedIds) => reorderCatalogMaster("service", kind, orderedIds);

  // --- Master sapaan pelanggan (admin) ---
  const salutationUsage = (name: string) =>
    dbRef.current.clients.filter((c) => normalizeClientSalutation(c.salutation).toLowerCase() === name.trim().toLowerCase()).length;
  const saveClientSalutationMaster: Store["saveClientSalutationMaster"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Kelola Sapaan Pelanggan"); if (adminOnly) return adminOnly;
    const name = input.name.trim().replace(/\s+/g, " ");
    if (!name) return { ok: false, error: "Nama sapaan wajib diisi." };
    if (name.length > 60) return { ok: false, error: "Nama sapaan maksimal 60 karakter." };
    const list = dbRef.current.clientSalutations || [];
    const existing = input.id ? list.find((x) => x.id === input.id) : undefined;
    if (input.id && !existing) return { ok: false, error: "Sapaan tidak ditemukan. Muat ulang halaman." };
    if (existing && isNoClientSalutation(existing.name) && (name.toLowerCase() !== existing.name.toLowerCase() || input.is_active === false)) {
      return { ok: false, error: `"${NO_CLIENT_SALUTATION}" adalah pilihan bawaan untuk pelanggan unit/perusahaan, jadi tidak bisa diganti nama atau dinonaktifkan.` };
    }
    const duplicate = list.find((x) => x.id !== input.id && x.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) return { ok: false, error: `Sapaan "${duplicate.name}" sudah ada.` };
    const row: ClientSalutationMaster = {
      id: existing?.id || uid(), name,
      sort_order: existing?.sort_order ?? (Math.max(0, ...list.map((x) => x.sort_order)) + 10),
      is_active: input.is_active ?? existing?.is_active ?? true,
      created_by: existing?.created_by || user?.id || null,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    const renamed = existing && existing.name !== name ? { from: existing.name, to: name } : undefined;
    if (isDemo) {
      const d = dbRef.current;
      persistDemo({
        ...d,
        clientSalutations: normalizeCatalogMaster(replaceById(list, row)),
        clients: renamed ? d.clients.map((c) => normalizeClientSalutation(c.salutation).toLowerCase() === renamed.from.toLowerCase() ? { ...c, salutation: renamed.to } : c) : d.clients,
      });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { created_at: _c, ...payload } = row;
    const { error } = await sb.from("client_salutations").upsert(payload);
    if (error) {
      if (/duplicate|unique/i.test(error.message)) return { ok: false, error: `Sapaan "${name}" sudah ada.` };
      return { ok: false, error: salutationMasterTableError(error.message) };
    }
    if (renamed) {
      const pattern = renamed.from.replace(/[%_\\]/g, "\\$&");
      const { error: clientError } = await sb.from("clients").update({ salutation: name }).ilike("salutation", pattern);
      if (clientError) {
        await reload();
        return { ok: false, error: `Sapaan sudah diganti menjadi "${name}", tetapi pelanggan lama gagal diperbarui: ${clientError.message}. Edit pelanggan tersebut manual.` };
      }
    }
    await reload();
    return { ok: true };
  };
  const deleteClientSalutationMaster: Store["deleteClientSalutationMaster"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Kelola Sapaan Pelanggan"); if (adminOnly) return adminOnly;
    const list = dbRef.current.clientSalutations || [];
    const existing = list.find((x) => x.id === id);
    if (!existing) return { ok: false, error: "Sapaan tidak ditemukan. Muat ulang halaman." };
    if (isNoClientSalutation(existing.name)) return { ok: false, error: `"${NO_CLIENT_SALUTATION}" adalah pilihan bawaan untuk pelanggan unit/perusahaan, jadi tidak bisa dihapus.` };
    const used = salutationUsage(existing.name);
    if (used > 0) return { ok: false, error: `Sapaan "${existing.name}" tidak bisa dihapus karena masih dipakai ${used} pelanggan. Ubah sapaan pelanggan tersebut dulu, atau nonaktifkan sapaan ini.` };
    if (isDemo) {
      persistDemo({ ...dbRef.current, clientSalutations: list.filter((x) => x.id !== id) });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.from("client_salutations").delete().eq("id", id).select("id");
    if (error) return { ok: false, error: salutationMasterTableError(error.message) };
    if (!data || data.length === 0) return { ok: false, error: "Sapaan tidak bisa dihapus. Muat ulang halaman lalu coba lagi." };
    await reload();
    return { ok: true };
  };
  const moveClientSalutationMaster: Store["moveClientSalutationMaster"] = async (id, direction) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Kelola Sapaan Pelanggan"); if (adminOnly) return adminOnly;
    const list = [...(dbRef.current.clientSalutations || [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "id"));
    const index = list.findIndex((x) => x.id === id);
    const target = list[index + direction];
    if (index < 0 || !target) return { ok: true };
    const reordered = [...list];
    reordered[index] = target; reordered[index + direction] = list[index];
    const rows = reordered.map((x, i) => ({ ...x, sort_order: (i + 1) * 10 }));
    if (isDemo) {
      persistDemo({ ...dbRef.current, clientSalutations: rows });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    for (const row of rows) {
      const { error } = await sb.from("client_salutations").update({ sort_order: row.sort_order }).eq("id", row.id);
      if (error) return { ok: false, error: salutationMasterTableError(error.message) };
    }
    await reload();
    return { ok: true };
  };

  const deleteService: Store["deleteService"] = async (id) => {
    const own = guardDocument("service", id); if (own) return own;
    return deleteRow("services", id, (d) => ({ ...d, services: d.services.filter((x) => x.id !== id) }));
  };

  const deleteWork: Store["deleteWork"] = async (id) => {
    const own = guardDocument("work", id); if (own) return own;
    const work = dbRef.current.work.find((x) => x.id === id);
    if (!work) return { ok: false, error: "Pekerjaan tidak ditemukan." };
    // Kartu tes tanpa dokumen boleh dihapus; riwayat nyata tidak
    // dihapus diam-diam. Batalkan pekerjaan bila masih ada dokumen.
    const rab = linkedRabForWork(dbRef.current.rabs, work);
    const invoice = linkedInvoiceForWork(dbRef.current.invoices, id);
    const receipt = linkedReceiptForWork(dbRef.current.receipts, id);
    const flow = effectiveFlow(work);
    const progressed = !["booking_masuk", "terjadwal_keluar", "ditunda"].includes(flow)
      || work.status === "selesai";
    // Jalan resmi kasus INV/00092: kartu hasil Lengkapi Riwayat
    // (dicatat belakangan) boleh dihapus beserta jadwalnya; invoice
    // TIDAK ikut terhapus, hanya dilepas tautannya sehingga kembali
    // "Belum Terhubung". Pembayaran/kas/stok invoice tidak disentuh.
    const backfilledHistory = isBackfilledWork(work) && !rab && !receipt;
    if (!backfilledHistory && (rab || invoice || receipt || progressed)) {
      const sebab = [
        rab ? `RAB ${rabNoLabel(rab.no)}` : "",
        invoice ? `Invoice ${invoiceStockLabel(invoice.no)}` : "",
        receipt ? `Tanda Terima ${receiptNoLabel(receipt.no)}` : "",
        progressed ? `sudah berjalan (${WORK_FLOW_LABEL[flow] || flow})` : "",
      ].filter(Boolean).join(", ");
      return { ok: false, error: `Pekerjaan ini tidak dihapus karena ${sebab}. Riwayat nyata dijaga; pakai Batalkan Pekerjaan bila tidak jadi dikerjakan.` };
    }
    // Jadwal milik kartu ikut dihapus; catatan tahap ikut lewat
    // cascade database (demo dibersihkan manual). Invoice riwayat
    // belakangan dilepas tautannya dulu, isinya tidak diubah.
    if (!isDemo) {
      const sb = getSupabase();
      if (sb) {
        if (backfilledHistory && invoice) {
          const { error } = await sb.from("invoices")
            .update({ work_record_id: null }).eq("id", invoice.id);
          if (error) return { ok: false, error: `Tautan invoice belum bisa dilepas: ${error.message}` };
        }
        await sb.from("schedules").delete().eq("work_record_id", id);
      }
    }
    const res = await deleteRow("work_records", id, (d) => ({
      ...d,
      invoices: backfilledHistory && invoice
        ? d.invoices.map((x) => x.id === invoice.id ? { ...x, work_record_id: null } : x)
        : d.invoices,
      work: d.work.filter((x) => x.id !== id),
      schedules: d.schedules.filter((x) => x.work_record_id !== id),
      workStageEvents: d.workStageEvents.filter((x) => x.work_record_id !== id),
    }));
    if (res.ok) logAudit("pekerjaan", id, "hapus", backfilledHistory
      ? `Menghapus riwayat dicatat belakangan ${work.description}; invoice ${invoice ? invoiceStockLabel(invoice.no) : ""} tetap utuh, kembali Belum Terhubung`
      : `Menghapus pekerjaan tes ${work.description}`);
    return res;
  };

  const deleteWorkPermanent: Store["deleteWorkPermanent"] = async (id, opts) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Hapus Permanen pekerjaan"); if (adminOnly) return adminOnly;
    const preview = buildWorkDeletePreview(dbRef.current, id);
    if (!preview) return { ok: false, error: "Pekerjaan tidak ditemukan. Muat ulang halaman." };
    const { work, schedules, rab, invoice, receipts } = preview;
    if (opts.deleteInvoice) {
      const reason = invoiceDeleteBlockReason(preview);
      if (reason) return { ok: false, error: reason };
    }
    const ringkas = [
      `kartu "${work.description}"`,
      schedules.length ? `${schedules.length} jadwal` : "",
      rab ? `RAB ${rabNoLabel(rab.no)}` : "",
      receipts.length ? receipts.map((r) => `Tanda Terima ${receiptNoLabel(r.no)}`).join(", ") : "",
      invoice
        ? opts.deleteInvoice
          ? `Invoice ${invoiceStockLabel(invoice.no)} ikut dihapus (belum ada pembayaran)`
          : `Invoice ${invoiceStockLabel(invoice.no)} dipertahankan, kembali Belum Terhubung`
        : "",
    ].filter(Boolean).join(", ");

    if (isDemo) {
      const d = dbRef.current;
      let products = d.products;
      let movements: StockMovement[] = [];
      if (opts.deleteInvoice && invoice && invoice.status !== "batal") {
        const stock = demoInvoiceStock(
          d.products,
          trackedUsage(d.items.filter((i) => i.invoice_id === invoice.id)),
          `Kembali — invoice ${invoiceStockLabel(invoice.no)} dihapus permanen bersama kartu tes`,
        );
        products = stock.products;
        movements = stock.movements;
      }
      persistDemo({
        ...d, products,
        stockMovements: [...movements, ...d.stockMovements],
        work: d.work.filter((x) => x.id !== id),
        schedules: d.schedules.filter((x) => x.work_record_id !== id),
        rabs: rab ? d.rabs.filter((x) => x.id !== rab.id) : d.rabs,
        rabItems: rab ? d.rabItems.filter((x) => x.rab_id !== rab.id) : d.rabItems,
        receipts: d.receipts.filter((x) => x.work_record_id !== id),
        invoices: invoice
          ? opts.deleteInvoice
            ? d.invoices.filter((x) => x.id !== invoice.id)
            : d.invoices.map((x) => x.id === invoice.id ? { ...x, work_record_id: null } : x)
          : d.invoices,
        items: opts.deleteInvoice && invoice
          ? d.items.filter((x) => x.invoice_id !== invoice.id) : d.items,
        workStageEvents: d.workStageEvents.filter((x) => x.work_record_id !== id),
        workProblems: (d.workProblems || []).filter((x) => x.work_record_id !== id),
        workProblemPhotos: (d.workProblemPhotos || []).filter((x) => x.work_record_id !== id),
        workReports: (d.workReports || []).map((x) => x.work_record_id === id ? { ...x, work_record_id: null } : x),
      });
      logAudit("pekerjaan", id, "hapus-permanen", `Hapus Permanen (admin): ${ringkas}`);
      return { ok: true };
    }

    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const langkah: Array<[string, () => PromiseLike<{ error: { message: string } | null }>]> = [
      ["jadwal terhubung", () => sb.from("schedules").delete().eq("work_record_id", id)],
      ["tanda terima terhubung", () => sb.from("receipts").delete().eq("work_record_id", id)],
    ];
    if (rab) langkah.push([`RAB ${rabNoLabel(rab.no)}`, () => sb.from("rabs").delete().eq("id", rab.id)]);
    if (invoice && opts.deleteInvoice) {
      langkah.push([`Invoice ${invoiceStockLabel(invoice.no)}`, () => sb.from("invoices").delete().eq("id", invoice.id)]);
    } else if (invoice) {
      langkah.push([`melepas tautan Invoice ${invoiceStockLabel(invoice.no)}`,
        () => sb.from("invoices").update({ work_record_id: null }).eq("id", invoice.id)]);
    }
    // Foto masalah privat ikut dibersihkan dari storage (baris case/
    // foto cascade dari kartu; laporan hasil snapshot dipertahankan,
    // tautan kartunya lepas otomatis on delete set null).
    const photoPaths = (dbRef.current.workProblemPhotos || [])
      .filter((x) => x.work_record_id === id).map((x) => x.storage_path);
    if (photoPaths.length) {
      langkah.push(["foto masalah privat", async () => {
        const { error } = await sb.storage.from("work-photos").remove(photoPaths);
        return { error: error ? { message: error.message } : null };
      }]);
    }
    langkah.push(["kartu pekerjaan", () => sb.from("work_records").delete().eq("id", id)]);
    for (const [nama, run] of langkah) {
      const { error } = await run();
      if (error) {
        await reload();
        return { ok: false, error: `Hapus Permanen berhenti pada ${nama}: ${error.message}. Bagian sebelum itu mungkin sudah terhapus; muat ulang dan periksa pratinjau lagi sebelum mengulang.` };
      }
    }
    logAudit("pekerjaan", id, "hapus-permanen", `Hapus Permanen (admin): ${ringkas}`);
    await reload();
    return { ok: true };
  };

  const setWorkStatus: Store["setWorkStatus"] = async (id, status) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const existing = dbRef.current.work.find((x) => x.id === id);
    if (!existing) return { ok: false, error: "Pekerjaan tidak ditemukan." };
    const own = guardOwn(existing.created_by, "Pekerjaan"); if (own) return own;
    const now = new Date().toISOString();
    const patch: Partial<WorkRecord> = {
      status,
      started_at: status === "proses" || status === "selesai" ? existing.started_at || now : existing.started_at ?? null,
      completed_at: status === "selesai" ? existing.completed_at || now : null,
    };
    if (isDemo) {
      persistDemo({ ...dbRef.current, work: dbRef.current.work.map((x) => x.id === id ? { ...x, ...patch } : x) });
      if (status === "selesai" && existing.status !== "selesai") recordStage(id, "selesai", { at: patch.completed_at || undefined });
      else if (status === "proses" && existing.status === "menunggu") recordStage(id, "dikerjakan_lokasi");
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    let res = await sb.from("work_records").update(patch).eq("id", id);
    if (res.error && /started_at|completed_at/i.test(res.error.message)) {
      // Kolom waktu belum ada: status tetap bisa diubah.
      res = await sb.from("work_records").update({ status }).eq("id", id);
    }
    if (res.error) {
      return { ok: false, error: /check|constraint/i.test(res.error.message)
        ? "Status Batal belum aktif di database. Jalankan SQL supabase/proses-kerja.sql di Supabase SQL Editor, lalu coba lagi."
        : res.error.message };
    }
    if (status === "selesai" && existing.status !== "selesai") recordStage(id, "selesai", { at: patch.completed_at || undefined });
    else if (status === "proses" && existing.status === "menunggu") recordStage(id, "dikerjakan_lokasi");
    await reload();
    return { ok: true };
  };

  /** Tanda terima terhubung mengikuti status kartu (satu kebenaran).
   * Dipanggil dari saveWork, jadi semua tombol Jadwal/Pekerjaan/
   * Hasil Pemeriksaan/edit tahap ikut sync, bukan hanya setWorkFlow. */
  /** Case terbuka mengikuti status Menunggu kartu (satu cerita). */
  async function syncProblemWaitingStatus(workId: string, waiting: boolean, tool?: string | null): Promise<void> {
    const cases = problemsForWork(dbRef.current.workProblems, workId)
      .filter((x) => waiting ? x.status === "terbuka" : x.status === "menunggu");
    if (!cases.length) return;
    const nextStatus = waiting ? "menunggu" as const : "terbuka" as const;
    if (isDemo) {
      persistDemo({
        ...dbRef.current,
        workProblems: (dbRef.current.workProblems || []).map((x) =>
          cases.some((c) => c.id === x.id)
            ? { ...x, status: nextStatus, parts: x.parts || tool?.trim() || null, updated_at: new Date().toISOString() }
            : x),
      });
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    for (const c of cases) {
      await sb.from("work_problems")
        .update({ status: nextStatus, parts: c.parts || tool?.trim() || null, updated_at: new Date().toISOString() })
        .eq("id", c.id);
    }
    await reload();
  }

  async function syncReceiptsForWork(workId: string, flow: WorkFlowStatus, prevFlow?: WorkFlowStatus | null): Promise<Result> {
    const target = receiptStatusForWorkFlow(flow);
    if (!target) return { ok: true };
    let linked = dbRef.current.receipts.filter((r) => r.work_record_id === workId);
    // Tanda Terima OTOMATIS hanya saat barang benar-benar dibawa ke
    // workshop / diterima GTG (transisi masuk), bukan pekerjaan di
    // lokasi dan bukan mode Ditunggu. Isi dari kartu + case.
    const masukWorkshop = (flow === "barang_workshop" || flow === "dikerjakan_workshop")
      && prevFlow !== flow;
    if (linked.length === 0 && masukWorkshop) {
      const work = dbRef.current.work.find((w) => w.id === workId);
      const datang = dbRef.current.schedules
        .filter((x) => x.work_record_id === workId && x.kind === "datang_workshop")
        .sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date))[0];
      const ditunggu = parseWorkshopMode(datang?.description) === "ditunggu";
      if (work && !ditunggu) {
        const prefill = receiptPrefillFromCase(work, problemsForWork(dbRef.current.workProblems, workId));
        const header = {
          client_id: work.client_id,
          item_name: work.device?.trim() || work.description,
          accessories: null,
          condition: prefill.condition || null,
          complaint: prefill.complaint || null,
          purpose: prefill.purpose,
          received_date: todayISO(),
          estimated_done: work.estimated_done || null,
          photo_data: null,
          status: target,
          notes: null,
          work_record_id: workId,
        };
        const status_history = [{ status: target, at: new Date().toISOString() }];
        if (isDemo) {
          const receipt: Receipt = {
            id: uid(), no: Math.max(0, ...dbRef.current.receipts.map((r) => r.no)) + 1,
            ...header, status_history, share_token: randomToken(), share_enabled: true,
            sign_pin: randomPin(), created_by: user?.id || null, created_at: new Date().toISOString(),
          };
          persistDemo({ ...dbRef.current, receipts: [receipt, ...dbRef.current.receipts] });
          logAudit("tanda-terima", receipt.id, "buat-otomatis",
            `Tanda Terima otomatis ${receiptNoLabel(receipt.no)} untuk kartu ${work.description} (barang dibawa/diterima GTG)`);
          linked = [receipt];
        } else {
          const sb = getSupabase();
          if (!sb) return { ok: false, error: "Kartu tersimpan, tetapi Tanda Terima otomatis belum dibuat: database belum terhubung. Muat ulang lalu buat Tanda Terima Terhubung dari kartu." };
          const { data, error } = await sb.from("receipts")
            .insert({ ...header, status_history, created_by: user?.id || null }).select().single();
          if (error || !data) {
            return { ok: false, error: `Kartu tersimpan, tetapi Tanda Terima otomatis gagal dibuat: ${error?.message || "kesalahan database"}. Buat Tanda Terima Terhubung dari kartu; jangan buat dobel.` };
          }
          logAudit("tanda-terima", data.id as string, "buat-otomatis",
            `Tanda Terima otomatis untuk kartu ${work.description} (barang dibawa/diterima GTG)`);
          await reload();
          linked = dbRef.current.receipts.filter((r) => r.work_record_id === workId);
        }
      }
    }
    if (linked.length === 0) return { ok: true };
    const applyLocal = () => {
      const next = { ...dbRef.current, receipts: dbRef.current.receipts.map((r) =>
        r.work_record_id === workId ? { ...r, status: target, status_history: appendStatusHistory(r, target) } : r) };
      if (isDemo) persistDemo(next); else { dbRef.current = next; setDb(next); saveDataCache(userIdRef.current || user?.id || "", next); }
    };
    if (isDemo) { applyLocal(); return { ok: true }; }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Kartu tersimpan, tetapi tanda terima belum sync: database belum terhubung. Muat ulang lalu ubah tahap sekali lagi." };
    for (const r of linked.filter((x) => x.status !== target)) {
      let { data, error }: { data: Array<{ id: string; status: string }> | null; error: { message: string } | null } = await sb.from("receipts")
        .update({ status: target, status_history: appendStatusHistory(r, target) }).eq("id", r.id).select("id,status");
      if (error && /status_history/.test(error.message)) {
        ({ data, error } = await sb.from("receipts").update({ status: target }).eq("id", r.id).select("id,status"));
      }
      if (error) return { ok: false, error: `Kartu tersimpan, tetapi Tanda Terima ${receiptNoLabel(r.no)} belum sync: ${error.message}. Muat ulang lalu coba lagi.` };
      if (!data?.length || data[0].status !== target) {
        return { ok: false, error: `Kartu tersimpan, tetapi Tanda Terima ${receiptNoLabel(r.no)} belum sync di database. Muat ulang lalu coba lagi; jangan buat tanda terima baru.` };
      }
    }
    applyLocal();
    await reload();
    return { ok: true };
  }

  const setWorkFlow: Store["setWorkFlow"] = async (id, flow) => {
    const existing = dbRef.current.work.find((x) => x.id === id);
    if (!existing) return { ok: false, error: "Pekerjaan tidak ditemukan." };
    // Aturan RAB: belum disetujui -> belum boleh dijadwalkan keluar.
    const linkedRab = existing.rab_id ? dbRef.current.rabs.find((r) => r.id === existing.rab_id) : undefined;
    if ((flow === "terjadwal" || flow === "berangkat") && linkedRab && linkedRab.status !== "disetujui") {
      return { ok: false, error: "RAB belum disetujui pelanggan, pekerjaan belum bisa dijadwalkan keluar. Tandai RAB Disetujui dulu." };
    }
    const res = await saveWork({ ...existing, flow_status: flow, status: boardStatusFromFlow(flow) });
    if (res.ok) {
      logAudit("pekerjaan", id, "status-alur", `Status alur ${existing.description}: ${WORK_FLOW_LABEL[effectiveFlow(existing)] || effectiveFlow(existing)} -> ${WORK_FLOW_LABEL[flow] || flow}`);
    }
    return res;
  };

  const editWorkStageHistory: Store["editWorkStageHistory"] = async (workId, input) => {
    const adminOnly = guardAdmin("Edit Riwayat Tahap"); if (adminOnly) return adminOnly;
    const blocked = guardWrite(); if (blocked) return blocked;
    const work = dbRef.current.work.find((x) => x.id === workId);
    if (!work) return { ok: false, error: "Pekerjaan tidak ditemukan." };
    const rows = sortRowsByPath(input.path, input.rows);
    if (rows.some((r) => !PATH_STAGE_ORDER[input.path].includes(r.stage))) {
      return { ok: false, error: "Ada tahap yang tidak sesuai jalur pekerjaan. Pilih jalur yang benar atau hapus tahap itu." };
    }
    if (rows.some((r, i) => i > 0 && r.occurred_at < rows[i - 1].occurred_at)) {
      return { ok: false, error: "Tanggal jam tahap belum kronologis mengikuti urutan jalur. Periksa tahap yang waktunya lebih awal dari tahap sebelumnya." };
    }
    if (!rows.length) return { ok: false, error: "Riwayat tahap tidak boleh kosong. Tambahkan minimal satu tahap." };
    if (rows.some((r) => !EDITABLE_STAGES.includes(r.stage) || isNaN(new Date(r.occurred_at).getTime()))) {
      return { ok: false, error: "Ada tahap atau tanggal jam yang tidak valid. Periksa lagi, lalu simpan." };
    }
    if (new Set(rows.map((r) => r.stage)).size !== rows.length) {
      return { ok: false, error: "Ada tahap yang dobel. Satu tahap cukup satu baris; hapus baris dobelnya." };
    }
    const incompatible: Record<string, WorkStageKey[]> = {
      selesai_lokasi: ["barang_workshop", "dikerjakan_workshop", "siap_diantar", "antar_kembali", "pelanggan_datang", "siap_diambil", "diambil_pelanggan"],
      workshop_antar: ["selesai_lokasi", "pelanggan_datang", "siap_diambil", "diambil_pelanggan"],
      datang_ditunggu: ["terjadwal", "berangkat", "dikerjakan_lokasi", "selesai_lokasi", "barang_workshop", "siap_diantar", "antar_kembali", "siap_diambil", "diambil_pelanggan"],
      datang_ditinggal: ["terjadwal", "berangkat", "dikerjakan_lokasi", "selesai_lokasi", "barang_workshop", "siap_diantar", "antar_kembali"],
      berjalan: [],
    };
    const bad = rows.filter((r) => incompatible[input.path].includes(r.stage));
    if (bad.length) return { ok: false, error: `Tahap ${bad.map((r) => r.stage).join(", ")} tidak sesuai jalur yang dipilih. Hapus tahap itu atau ganti jalur.` };
    const old = (dbRef.current.workStageEvents || []).filter((e) => e.work_record_id === workId && EDITABLE_STAGES.includes(e.stage));
    const keepIds = new Set(rows.map((r) => r.id).filter(Boolean));
    const removed = old.filter((e) => !keepIds.has(e.id));
    const nowIso = new Date().toISOString();
    const actor = userRef.current;
    const nextRows: WorkStageEvent[] = rows.map((r) => {
      const prev = old.find((e) => e.id === r.id);
      return {
        id: prev?.id || uid(), work_record_id: workId, stage: r.stage,
        occurred_at: new Date(r.occurred_at).toISOString(), source: "edit",
        is_backfilled: input.backfilled, note: prev?.note ?? null, created_by: actor?.id || prev?.created_by || null,
        created_at: prev?.created_at || nowIso,
      };
    });
    const flow = flowFromEditedStages(input.path, rows.map((r) => r.stage));
    const selesaiRow = [...rows].reverse().find((r) => r.stage === "selesai" || r.stage === "selesai_lokasi" || r.stage === "diambil_pelanggan");
    const startRow = rows.find((r) => r.stage === "dikerjakan_lokasi" || r.stage === "dikerjakan_workshop" || r.stage === "berangkat");
    const workPatch: WorkRecord = {
      ...work, flow_status: flow, status: boardStatusFromFlow(flow),
      started_at: startRow ? new Date(startRow.occurred_at).toISOString() : work.started_at ?? null,
      completed_at: flow === "selesai" && selesaiRow ? new Date(selesaiRow.occurred_at).toISOString()
        : flow === "selesai" ? work.completed_at ?? null : null,
      backfilled_at: input.backfilled ? (work.backfilled_at || nowIso) : null,
    };
    const applyLocal = () => {
      const next: DB = {
        ...dbRef.current,
        work: dbRef.current.work.map((w) => w.id === workId ? workPatch : w),
        workStageEvents: [
          ...(dbRef.current.workStageEvents || []).filter((e) => e.work_record_id !== workId || !EDITABLE_STAGES.includes(e.stage)),
          ...nextRows,
        ].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)),
      };
      if (isDemo) persistDemo(next); else { dbRef.current = next; setDb(next); }
    };
    if (!isDemo) {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Database belum terhubung. Riwayat belum diubah." };
      const stageError = (error: { code?: string; message: string }) =>
        error.code === "42501" || /row-level security|permission denied/i.test(error.message)
          ? "Edit Riwayat Tahap ditolak izin database. SQL 15 sudah terbukti jalan, jangan diulang; kirim screenshot pesan ini ke Muse. Riwayat lama belum berubah."
          : `Edit Riwayat Tahap gagal disimpan: ${error.message}. Riwayat lama belum berubah; kirim screenshot pesan ini ke Muse.`;
      for (const e of removed) {
        const { data, error } = await sb.from("work_stage_events").delete().eq("id", e.id).select("id");
        if (error) return { ok: false, error: stageError(error) };
        if (!data?.length) return { ok: false, error: "Edit Riwayat Tahap ditolak izin database saat menghapus tahap salah. SQL 15 sudah terbukti jalan, jangan diulang; kirim screenshot pesan ini ke Muse." };
      }
      for (const row of nextRows) {
        const { data, error } = await sb.from("work_stage_events").upsert(row).select("id");
        if (error) return { ok: false, error: stageError(error) };
        if (!data?.length) return { ok: false, error: "Edit Riwayat Tahap ditolak izin database saat menyimpan tahap. SQL 15 sudah terbukti jalan, jangan diulang; kirim screenshot pesan ini ke Muse." };
      }
      const { total: _t, created_at: _c, updated_at: _u, ...payload } = workPatch;
      const { error } = await sb.from("work_records").update(payload).eq("id", workId);
      if (error) return { ok: false, error: `Tahap tersimpan tetapi kartu gagal diperbarui: ${error.message}. Muat ulang halaman dan periksa riwayatnya.` };
    }
    applyLocal();
    logAudit("pekerjaan", workId, "edit-riwayat-tahap",
      `Edit Riwayat Tahap (admin) ${work.description}: jalur ${input.path}, ${nextRows.length} tahap, ${removed.length} tahap salah dihapus, dicatat belakangan ${input.backfilled ? "ya" : "tidak"}. Tahap: ${nextRows.map((r) => `${r.stage}@${r.occurred_at}`).join(", ")}`);
    return { ok: true };
  };


  const editWorkStageEvent: Store["editWorkStageEvent"] = async (workId, input) => {
    const adminOnly = guardAdmin("Edit Tahap Progres"); if (adminOnly) return adminOnly;
    const blocked = guardWrite(); if (blocked) return blocked;
    const work = dbRef.current.work.find((x) => x.id === workId);
    if (!work) return { ok: false, error: "Pekerjaan tidak ditemukan." };
    if (!EDITABLE_STAGES.includes(input.stage)) {
      return { ok: false, error: "Tahap invoice dan pembayaran tidak diedit di sini; sumbernya dokumen dan pembayaran nyata." };
    }
    const mine = (dbRef.current.workStageEvents || []).filter((e) => e.work_record_id === workId);
    const existing = input.eventId ? mine.find((e) => e.id === input.eventId)
      : mine.find((e) => e.stage === input.stage);
    if (input.remove) {
      if (!existing) return { ok: false, error: "Tahap ini belum tercatat, tidak ada yang dihapus." };
      if (!isDemo) {
        const sb = getSupabase(); if (!sb) return { ok: false, error: "Database belum terhubung. Tahap belum dihapus." };
        const { data, error } = await sb.from("work_stage_events").delete().eq("id", existing.id).select("id");
        if (error) return { ok: false, error: `Hapus tahap gagal: ${error.message}. Riwayat lama belum berubah.` };
        if (!data?.length) return { ok: false, error: "Hapus tahap ditolak izin database. SQL 15 sudah terbukti jalan, jangan diulang; kirim screenshot pesan ini ke Muse." };
      }
      const next = { ...dbRef.current, workStageEvents: (dbRef.current.workStageEvents || []).filter((e) => e.id !== existing.id) };
      if (isDemo) persistDemo(next); else { dbRef.current = next; setDb(next); }
      logAudit("pekerjaan", workId, "edit-tahap-progres",
        `Edit Tahap Progres (admin) ${work.description}: tahap ${existing.stage}@${existing.occurred_at} dihapus. Tahap lain, invoice, dan pembayaran tidak berubah.`);
      return { ok: true };
    }
    const occurred = input.occurred_at ? new Date(input.occurred_at) : null;
    if (!occurred || isNaN(occurred.getTime())) return { ok: false, error: "Tanggal dan jam tahap wajib diisi dengan benar." };
    const actor = userRef.current;
    const row: WorkStageEvent = {
      id: existing?.id || uid(), work_record_id: workId, stage: input.stage,
      occurred_at: occurred.toISOString(), source: "edit",
      is_backfilled: input.backfilled ?? true,
      note: (input.note || "").trim() || null,
      created_by: actor?.id || existing?.created_by || null,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    let warning: string | undefined;
    if (!isDemo) {
      const sb = getSupabase(); if (!sb) return { ok: false, error: "Database belum terhubung. Tahap belum diubah." };
      let res = await sb.from("work_stage_events").upsert(row).select("id");
      if (res.error && /note|schema cache|column/i.test(res.error.message)) {
        const { note: _note, ...withoutNote } = row;
        res = await sb.from("work_stage_events").upsert(withoutNote).select("id");
        if (!res.error && row.note) warning = "Tanggal jam tahap tersimpan. Keterangan tahap menunggu SQL 16 sekali jalan supaya ikut tersimpan permanen.";
      }
      if (res.error) return { ok: false, error: `Edit tahap gagal disimpan: ${res.error.message}. Riwayat lama belum berubah.` };
      if (!res.data?.length) return { ok: false, error: "Edit tahap ditolak izin database. SQL 15 sudah terbukti jalan, jangan diulang; kirim screenshot pesan ini ke Muse." };
    }
    const events = [...(dbRef.current.workStageEvents || []).filter((e) => e.id !== row.id), row]
      .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
    const next = { ...dbRef.current, workStageEvents: events };
    if (isDemo) persistDemo(next); else { dbRef.current = next; setDb(next); }
    logAudit("pekerjaan", workId, "edit-tahap-progres",
      `Edit Tahap Progres (admin) ${work.description}: tahap ${row.stage} ${existing ? "diubah" : "ditambah"} ke ${row.occurred_at}, dicatat belakangan ${row.is_backfilled ? "ya" : "tidak"}${row.note ? `, keterangan: ${row.note}` : ""}. Tahap lain, invoice, dan pembayaran tidak berubah.`);
    return { ok: true, warning };
  };

  const createInvoice: Store["createInvoice"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (input.work_record_id) { const own = guardDocument("work", input.work_record_id); if (own) return own; }
    // Satu kartu satu invoice aktif: kartu hasil Lengkapi Riwayat
    // sudah punya invoice, jangan sampai terbuat invoice dobel.
    if (input.work_record_id) {
      const linked = linkedInvoiceForWork(dbRef.current.invoices, input.work_record_id);
      if (linked) {
        return {
          ok: false, id: linked.id,
          error: `Kartu pekerjaan ini sudah punya invoice ${invoiceStockLabel(linked.no)}. Invoice baru tidak dibuat supaya tidak dobel; buka invoice yang sudah terhubung itu.`,
        };
      }
    }
    const clientGuard = guardClientChoice(input.client_id); if (clientGuard) return clientGuard;
    const catalog = guardCatalogItems(input.items); if (catalog) return catalog;
    if (input.items.length === 0) return { ok: false, error: "Invoice harus punya minimal satu item." };
    // Snapshot Catatan Masalah saat invoice DIBUAT (masalah/tindakan/
    // hasil) ke detail item pertama; sesudah itu invoice tidak berubah
    // diam-diam walau case di kartu diubah lagi.
    if (input.work_record_id) {
      const snap = invoiceSnapshotText(problemsForWork(dbRef.current.workProblems, input.work_record_id));
      if (snap && !input.items.some((i) => (i.detail || "").includes("Masalah ditemukan:"))) {
        const idx = Math.max(0, input.items.findIndex((i) => !i.product_id));
        input = {
          ...input,
          items: input.items.map((i, n) => n === idx
            ? { ...i, detail: [i.detail?.trim(), snap].filter(Boolean).join("\n") }
            : i),
        };
      }
    }
    const stockGuard = guardInvoiceStock(input.items); if (stockGuard) return stockGuard;
    const total = Math.max(input.items.reduce((s, i) => s + Math.round(i.qty * i.unit_price), 0) - input.discount, 0);
    const paid = Math.min(input.initialPayment || 0, total);
    const status = total > 0 && paid >= total ? "lunas" : paid > 0 ? "dp" : "belum_lunas";
    if (isDemo) {
      const d = dbRef.current;
      const no = Math.max(90, ...d.invoices.map((i) => i.no)) + 1;
      const inv: Invoice = {
        id: uid(), no, client_id: input.client_id, work_record_id: input.work_record_id,
        issue_date: input.issue_date, due_date: input.due_date, discount: input.discount,
        status, share_token: randomToken(), share_enabled: true, sign_pin: randomPin(), notes: input.notes,
        created_by: user?.id || null, created_at: new Date().toISOString(),
      };
      const items: InvoiceItem[] = input.items.map((i, idx) => ({ id: uid(), invoice_id: inv.id, ...i, unit: (i.unit || "").trim() || "unit", sort_order: (idx + 1) * 10, subtotal: Math.round(i.qty * i.unit_price) }));
      const payments: Payment[] = paid > 0 ? [{ id: uid(), invoice_id: inv.id, amount: paid, method: input.paymentMethod, paid_at: input.issue_date, note: paid >= total ? "Lunas" : "DP", proof_path: null, proof_name: null, created_by: user?.id || null, created_at: new Date().toISOString() }] : [];
      const deltas = new Map([...trackedUsage(items)].map(([id, qty]) => [id, -qty]));
      const stock = demoInvoiceStock(d.products, deltas, `Keluar — invoice ${invoiceStockLabel(inv.no)}`);
      persistDemo({ ...d, invoices: [inv, ...d.invoices], items: [...items, ...d.items], payments: [...payments, ...d.payments], products: stock.products, stockMovements: [...stock.movements, ...d.stockMovements] });
      if (inv.work_record_id) {
        recordStage(inv.work_record_id, "invoice_dibuat", { source: "invoice" });
        recordPaymentStages(inv, payments, items, "invoice");
      }
      logAudit("invoice", inv.id, "buat", `Membuat invoice INV/${String(inv.no).padStart(5, "0")} total Rp${total.toLocaleString("id-ID")}${paid > 0 ? `, pembayaran awal Rp${paid.toLocaleString("id-ID")}` : ""}`);
      return { ok: true, id: inv.id };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data: inv, error } = await sb.from("invoices").insert({
      client_id: input.client_id, work_record_id: input.work_record_id, issue_date: input.issue_date,
      due_date: input.due_date, discount: input.discount, status, notes: input.notes, created_by: user?.id || null,
    }).select().single();
    if (error || !inv) return { ok: false, error: error?.message || "Gagal membuat invoice." };
    const itemRes = await insertItems("invoice_items",
      input.items.map((i, idx) => ({ invoice_id: inv.id, product_id: i.product_id, description: i.description, detail: i.detail, warranty: i.warranty || null, qty: i.qty, unit: (i.unit || "").trim() || "unit", unit_price: i.unit_price, cost_price: i.cost_price ?? null, item_kind: i.item_kind ?? (i.product_id ? "produk" : "jasa"), sort_order: (idx + 1) * 10 }))
    );
    if (itemRes.error) {
      await sb.from("invoices").delete().eq("id", inv.id);
      return { ok: false, error: itemRes.error };
    }
    if (paid > 0) {
      const { error: payError } = await sb.from("payments").insert({
        invoice_id: inv.id, amount: paid, method: input.paymentMethod, paid_at: input.issue_date,
        note: paid >= total ? "Lunas" : "DP", created_by: user?.id || null,
      });
      if (payError) return { ok: false, error: `Invoice terbuat, tetapi pembayaran awal gagal: ${payError.message}` };
    }
    logAudit("invoice", inv.id as string, "buat", `Membuat invoice total Rp${total.toLocaleString("id-ID")}${paid > 0 ? `, pembayaran awal Rp${paid.toLocaleString("id-ID")}` : ""}`);
    if (input.work_record_id) {
      recordStage(input.work_record_id, "invoice_dibuat", { source: "invoice" });
      if (paid > 0) {
        const at = `${input.issue_date}T05:00:00.000Z`;
        recordStage(input.work_record_id, "pembayaran_pertama", { at, source: "invoice" });
        if (total > 0 && paid >= total) recordStage(input.work_record_id, "lunas", { at, source: "invoice" });
      }
    }
    await reload();
    const warning = itemWarnings(itemRes); return { ok: true, id: inv.id as string, ...(warning ? { warning } : {}) };
  };

  const updateInvoice: Store["updateInvoice"] = async (invoiceId, input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const d0 = dbRef.current;
    const existing = d0.invoices.find((i) => i.id === invoiceId);
    if (!existing) return { ok: false, error: "Invoice tidak ditemukan." };
    const own = guardOwn(existing.created_by, "Invoice"); if (own) return own;
    const clientGuard = guardClientChoice(input.client_id, existing.client_id); if (clientGuard) return clientGuard;
    const catalog = guardCatalogItems(input.items); if (catalog) return catalog;
    if (existing.status === "batal") return { ok: false, error: "Invoice batal tidak dapat diedit. Aktifkan invoice dulu untuk mengedit." };
    if (input.items.length === 0) return { ok: false, error: "Invoice harus punya minimal satu item." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.issue_date)) return { ok: false, error: "Tanggal terbit wajib diisi." };

    const oldItems = d0.items.filter((i) => i.invoice_id === invoiceId);
    const stockGuard = guardInvoiceStock(input.items, oldItems); if (stockGuard) return stockGuard;
    const payments = d0.payments.filter((p) => p.invoice_id === invoiceId);
    // Status dihitung ulang dari total baru vs pembayaran yang sudah tercatat
    // (pembayaran tidak disentuh; kelebihan bayar => Lunas, sisa Rp0).
    const status = deriveStatus(
      { ...existing, status: "belum_lunas", discount: input.discount },
      input.items.map((i) => ({ ...i, id: "", invoice_id: invoiceId, subtotal: Math.round(i.qty * i.unit_price) })),
      payments
    );
    // Nomor invoice, token tautan publik, dan kaitan catatan pekerjaan tidak berubah.
    const header = {
      client_id: input.client_id, issue_date: input.issue_date, due_date: input.due_date,
      discount: input.discount, notes: input.notes, status,
    };

    if (isDemo) {
      // Stok disesuaikan dari selisih pemakaian lama vs baru per produk
      // terlacak (qty dibulatkan per item, sama seperti trigger database):
      // qty berubah, produk diganti, dan item dihapus semuanya tertangani.
      const oldUsage = trackedUsage(oldItems);
      const newUsage = trackedUsage(input.items);
      const deltas = new Map<string, number>();
      for (const id of new Set([...oldUsage.keys(), ...newUsage.keys()])) {
        const delta = (oldUsage.get(id) || 0) - (newUsage.get(id) || 0);
        if (delta) deltas.set(id, delta);
      }
      const stock = demoInvoiceStock(
        d0.products, deltas,
        `Koreksi — invoice ${invoiceStockLabel(existing.no)} diubah`,
      );
      const products = stock.products;
      const items: InvoiceItem[] = input.items.map((i, idx) => ({
        id: uid(), invoice_id: invoiceId, ...i, unit: (i.unit || "").trim() || "unit", sort_order: (idx + 1) * 10, subtotal: Math.round(i.qty * i.unit_price),
      }));
      persistDemo({
        ...d0,
        products,
        stockMovements: [...stock.movements, ...d0.stockMovements],
        invoices: d0.invoices.map((i) => (i.id === invoiceId
          ? { ...i, ...header, updated_at: new Date().toISOString() }
          : i)),
        items: [...items, ...d0.items.filter((i) => i.invoice_id !== invoiceId)],
      });
      recordPaymentStagesFromDb(dbRef.current, invoiceId, "invoice");
      logAudit("invoice", invoiceId, "ubah", `Mengubah invoice INV/${String(existing.no).padStart(5, "0")}, status ${status}`);
      return { ok: true, id: invoiceId };
    }

    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    // Item lama diganti utuh: DELETE memicu trigger pengembalian stok lama,
    // INSERT item baru memicu trigger pengurangan stok baru, sehingga qty
    // berubah / produk diganti / item dihapus semuanya menyesuaikan stok.
    const oldPayload = oldItems.map((i) => ({
      id: i.id, invoice_id: invoiceId, product_id: i.product_id, description: i.description,
      detail: i.detail, warranty: i.warranty || null, qty: i.qty, unit: (i.unit || "").trim() || "unit", unit_price: i.unit_price,
      ...(i.cost_price !== undefined ? { cost_price: i.cost_price } : {}),
      ...(i.item_kind !== undefined ? { item_kind: i.item_kind } : {}),
      ...(i.sort_order != null ? { sort_order: i.sort_order } : {}),
      ...(i.created_at ? { created_at: i.created_at } : {}),
    }));
    const rollbackItems = async (): Promise<string | null> => {
      const { error: delError } = await sb.from("invoice_items").delete().eq("invoice_id", invoiceId);
      if (delError) return delError.message;
      if (oldPayload.length) {
        const insRes = await insertItems("invoice_items", oldPayload);
        if (insRes.error) return insRes.error;
      }
      return null;
    };

    const { error: deleteError } = await sb.from("invoice_items").delete().eq("invoice_id", invoiceId);
    if (deleteError) return { ok: false, error: deleteError.message };
    const insertRes = await insertItems("invoice_items",
      input.items.map((i, idx) => ({
        invoice_id: invoiceId, product_id: i.product_id, description: i.description,
        detail: i.detail, warranty: i.warranty || null, qty: i.qty, unit: (i.unit || "").trim() || "unit", unit_price: i.unit_price, cost_price: i.cost_price ?? null, item_kind: i.item_kind ?? (i.product_id ? "produk" : "jasa"), sort_order: (idx + 1) * 10,
      }))
    );
    const insertError = insertRes.error ? { message: insertRes.error } : null;
    if (insertError) {
      const rollbackError = await rollbackItems();
      await reload();
      return {
        ok: false,
        error: rollbackError
          ? `Gagal menyimpan item invoice: ${insertError.message}. Pemulihan item lama juga gagal: ${rollbackError}. Periksa invoice ini sebelum mencoba lagi.`
          : `Gagal menyimpan item invoice: ${insertError.message}. Item lama sudah dipulihkan.`,
      };
    }
    const { error: headerError } = await sb.from("invoices").update(header).eq("id", invoiceId);
    if (headerError) {
      const rollbackError = await rollbackItems();
      await reload();
      return {
        ok: false,
        error: rollbackError
          ? `Gagal menyimpan perubahan invoice: ${headerError.message}. Pemulihan item lama juga gagal: ${rollbackError}. Periksa invoice ini sebelum mencoba lagi.`
          : `Gagal menyimpan perubahan invoice: ${headerError.message}. Item lama sudah dipulihkan.`,
      };
    }
    recordPaymentStages(
      { ...existing, status, discount: input.discount },
      payments,
      input.items.map((i) => ({ ...i, id: "", invoice_id: invoiceId, subtotal: Math.round(i.qty * i.unit_price) })),
      "invoice");
    await reload();
    logAudit("invoice", invoiceId, "ubah", `Mengubah invoice INV/${String(existing.no).padStart(5, "0")}, status ${status}`);
    const warning = itemWarnings(insertRes); return { ok: true, id: invoiceId, ...(warning ? { warning } : {}) };
  };

  async function syncInvoiceStatus(invoiceId: string, d: DB): Promise<void> {
    const inv = d.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === "batal") return;
    const status = deriveStatus(inv, d.items.filter((i) => i.invoice_id === invoiceId), d.payments.filter((p) => p.invoice_id === invoiceId));
    if (status !== inv.status && !isDemo) {
      const sb = getSupabase();
      if (sb) await sb.from("invoices").update({ status }).eq("id", invoiceId);
    }
  }

  // --- Bukti pembayaran (bucket privat; demo: data URL lokal) ---
  async function uploadProofFile(invoiceId: string, file: File): Promise<{ path: string } | { error: string }> {
    const sb = getSupabase();
    if (!sb) return { error: "Supabase belum dikonfigurasi." };
    const path = `${invoiceId}/${uid()}-${safeProofName(file.name)}`;
    const { error } = await sb.storage.from(PROOF_BUCKET).upload(path, file, {
      contentType: file.type, upsert: false,
    });
    if (error) return { error: proofStorageError(error.message) };
    return { path };
  }

  /** Hapus berkas bukti di storage; best effort, tidak pernah melempar. */
  async function removeProofFile(path: string | null | undefined): Promise<void> {
    if (!path || path.startsWith("data:")) return;
    try {
      const sb = getSupabase();
      if (sb) await sb.storage.from(PROOF_BUCKET).remove([path]);
    } catch { /* best effort */ }
  }

  const addPayment: Store["addPayment"] = async (invoiceId, amount, method, paidAt, note, proofFile) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("invoice", invoiceId); if (own) return own;
    if (amount <= 0) return { ok: false, error: "Jumlah pembayaran harus lebih dari 0." };
    {
      const d0 = dbRef.current;
      const inv0 = d0.invoices.find((i) => i.id === invoiceId);
      if (!inv0) return { ok: false, error: "Invoice tidak ditemukan." };
      if (inv0.status === "batal") return { ok: false, error: "Invoice batal tidak bisa menerima pembayaran." };
      const total0 = invoiceTotal(inv0, d0.items.filter((i) => i.invoice_id === invoiceId));
      const sisa0 = Math.max(total0 - paidTotal(d0.payments.filter((x) => x.invoice_id === invoiceId)), 0);
      if (amount > sisa0) return { ok: false, error: `Jumlah melebihi sisa pembayaran. Sisa saat ini Rp${sisa0.toLocaleString("id-ID")}.` };
    }
    let preparedProof: File | null = null;
    if (proofFile) {
      const fileError = paymentProofFileError(proofFile, isDemo);
      if (fileError) return { ok: false, error: fileError };
      try { preparedProof = await prepareProofFile(proofFile); }
      catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Foto bukti gagal diproses." }; }
    }
    const row: Payment = {
      id: uid(), invoice_id: invoiceId, amount, method, paid_at: paidAt, note: note || null,
      proof_path: null, proof_name: null,
      created_by: user?.id || null, created_at: new Date().toISOString(),
    };
    if (isDemo) {
      if (preparedProof) {
        try { row.proof_path = await readFileAsDataUrl(preparedProof); }
        catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Berkas bukti gagal dibaca." }; }
        row.proof_name = preparedProof.name;
      }
      const d = dbRef.current;
      const payments = [row, ...d.payments];
      const invoices = d.invoices.map((inv) => inv.id === invoiceId
        ? { ...inv, status: deriveStatus(inv, d.items.filter((i) => i.invoice_id === invoiceId), payments.filter((p) => p.invoice_id === invoiceId)) }
        : inv);
      persistDemo({ ...d, payments, invoices });
      recordPaymentStagesFromDb(dbRef.current, invoiceId, "pembayaran");
      logAudit("pembayaran", row.id, "buat", `Mencatat pembayaran Rp${amount.toLocaleString("id-ID")} via ${method} untuk invoice`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    if (preparedProof) {
      const uploaded = await uploadProofFile(invoiceId, preparedProof);
      if ("error" in uploaded) return { ok: false, error: uploaded.error };
      row.proof_path = uploaded.path;
      row.proof_name = preparedProof.name;
    }
    const { created_at: _c, ...payload } = row;
    // Tanpa bukti, jangan kirim kolom proof_* agar pembayaran tetap bisa
    // dicatat di database lama yang belum menjalankan SQL bukti.
    if (!preparedProof) { delete payload.proof_path; delete payload.proof_name; }
    const { error } = await sb.from("payments").insert(payload);
    if (error) {
      await removeProofFile(row.proof_path);
      return { ok: false, error: proofColumnError(error.message) || error.message };
    }
    logAudit("pembayaran", row.id, "buat", `Mencatat pembayaran Rp${amount.toLocaleString("id-ID")} via ${method} untuk invoice`);
    const fresh = await loadSupabase();
    if (fresh) { await syncInvoiceStatus(invoiceId, fresh); recordPaymentStagesFromDb(fresh, invoiceId, "pembayaran"); await reload(); }
    notifyTelegram("invoice", dbRef.current.invoices.find((i) => i.id === invoiceId)?.share_token);
    return { ok: true };
  };

  const setPaymentProof: Store["setPaymentProof"] = async (paymentId, file) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const payment = dbRef.current.payments.find((p) => p.id === paymentId);
    if (!payment) return { ok: false, error: "Pembayaran tidak ditemukan." };
    if (payment.invoice_id) { const own = guardDocument("invoice", payment.invoice_id); if (own) return own; }
    else if (user?.role !== "admin") return { ok: false, error: "Bukti DP belum teralokasi hanya untuk admin." };
    let prepared: File | null = null;
    if (file) {
      const fileError = paymentProofFileError(file, isDemo);
      if (fileError) return { ok: false, error: fileError };
      try { prepared = await prepareProofFile(file); }
      catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Foto bukti gagal diproses." }; }
    }
    if (isDemo) {
      let proofPath: string | null = null;
      if (prepared) {
        try { proofPath = await readFileAsDataUrl(prepared); }
        catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Berkas bukti gagal dibaca." }; }
      }
      const d = dbRef.current;
      persistDemo({
        ...d,
        payments: d.payments.map((p) => (p.id === paymentId
          ? { ...p, proof_path: proofPath, proof_name: prepared ? prepared.name : null }
          : p)),
      });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    let newPath: string | null = null;
    if (prepared) {
      const uploaded = await uploadProofFile(payment.invoice_id || payment.id, prepared);
      if ("error" in uploaded) return { ok: false, error: uploaded.error };
      newPath = uploaded.path;
    }
    const { error } = await sb.from("payments")
      .update({ proof_path: newPath, proof_name: prepared ? prepared.name : null })
      .eq("id", paymentId);
    if (error) {
      await removeProofFile(newPath);
      return { ok: false, error: proofColumnError(error.message) || error.message };
    }
    // Berkas lama dibersihkan setelah baris berhasil menunjuk berkas baru.
    if (payment.proof_path && payment.proof_path !== newPath) await removeProofFile(payment.proof_path);
    await reload();
    return { ok: true };
  };

  const getPaymentProofUrl: Store["getPaymentProofUrl"] = async (payment) => {
    if (payment.invoice_id) { const own = guardDocument("invoice", payment.invoice_id); if (own) return own; }
    else if (user?.role !== "admin") return { ok: false, error: "Bukti DP belum teralokasi hanya untuk admin." };
    if (!payment.proof_path) return { ok: false, error: "Pembayaran ini belum punya bukti." };
    if (isDemo || payment.proof_path.startsWith("data:")) return { ok: true, url: payment.proof_path };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.storage.from(PROOF_BUCKET).createSignedUrl(payment.proof_path, 300);
    if (error || !data?.signedUrl) return { ok: false, error: proofStorageError(error?.message || "Tautan bukti gagal dibuat.") };
    return { ok: true, url: data.signedUrl };
  };

  const paymentSqlError = (msg: string) =>
    /voided_at|void_reason|voided_by|corrected_at|correction_reason|corrected_by|schema cache|column/i.test(msg)
      ? "Kolom audit pembayaran belum ada. Jalankan SQL pembayaran-nyata sekali di Supabase SQL Editor, lalu coba lagi."
      : null;

  /** Aksi kas Tahap C butuh kolom baru; sebelum SQL ditolak jelas,
   * pembayaran per invoice lama tetap jalan seperti biasa. */
  const kasSqlGuard = (): Result | null =>
    !isDemo && kasSqlMissing
      ? { ok: false, error: "Fitur kas ini belum aktif di database. Jalankan SQL kas-pembayaran sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman. Pembayaran per invoice tetap bisa dicatat seperti biasa." }
      : null;
  const kasSqlError = (msg: string) =>
    /kind|client_id|payer_name|refund_of|refund_reason|verified_at|verified_by|allocated_at|allocated_by|invoice_id|schema cache|column|not-null|null value/i.test(msg)
      ? "Kolom kas belum ada di database. Jalankan SQL kas-pembayaran sekali di Supabase SQL Editor project gtg, lalu coba lagi."
      : null;

  const updatePayment: Store["updatePayment"] = async (paymentId, input, reason) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (user?.role !== "admin") return { ok: false, error: "Hanya admin yang bisa mengoreksi pembayaran." };
    if (!reason.trim()) return { ok: false, error: "Alasan koreksi wajib diisi." };
    if (input.amount <= 0) return { ok: false, error: "Jumlah pembayaran harus lebih dari 0." };
    const payment = dbRef.current.payments.find((x) => x.id === paymentId);
    if (!payment) return { ok: false, error: "Pembayaran tidak ditemukan." };
    if (payment.voided_at) return { ok: false, error: "Pembayaran yang sudah dibatalkan tidak bisa dikoreksi." };
    if (isRefund(payment)) return { ok: false, error: "Baris refund tidak bisa dikoreksi. Batalkan refund ini dengan alasan bila salah, lalu catat refund yang benar." };
    const sudahRefund = refundedTotal(payment, dbRef.current.payments);
    if (input.amount < sudahRefund) return { ok: false, error: `Jumlah koreksi tidak boleh di bawah refund yang sudah tercatat Rp${sudahRefund.toLocaleString("id-ID")}.` };
    const d0 = dbRef.current;
    const inv0 = d0.invoices.find((i) => i.id === payment.invoice_id);
    if (inv0) {
      const total0 = invoiceTotal(inv0, d0.items.filter((i) => i.invoice_id === inv0.id));
      const lain = paidTotal(d0.payments.filter((x) => x.invoice_id === inv0.id && x.id !== paymentId));
      if (input.amount - sudahRefund > Math.max(total0 - lain, 0)) return { ok: false, error: "Jumlah koreksi melebihi total invoice dikurangi pembayaran lain." };
    }
    const patch = { amount: input.amount, method: input.method, paid_at: input.paid_at, note: input.note || null,
      corrected_at: new Date().toISOString(), correction_reason: reason.trim(), corrected_by: user?.id || null };
    if (isDemo) {
      const d = dbRef.current;
      const payments = d.payments.map((x) => (x.id === paymentId ? { ...x, ...patch } : x));
      const invoices = d.invoices.map((inv) => inv.id === payment.invoice_id
        ? { ...inv, status: deriveStatus(inv, d.items.filter((i) => i.invoice_id === inv.id), payments.filter((x) => x.invoice_id === inv.id)) } : inv);
      persistDemo({ ...d, payments, invoices });
      recordPaymentStagesFromDb(dbRef.current, payment.invoice_id, "pembayaran");
      logAudit("pembayaran", paymentId, "koreksi", `Mengoreksi pembayaran menjadi Rp${input.amount.toLocaleString("id-ID")} via ${input.method}: ${reason.trim()}`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("payments").update(patch).eq("id", paymentId);
    if (error) return { ok: false, error: paymentSqlError(error.message) || error.message };
    logAudit("pembayaran", paymentId, "koreksi", `Mengoreksi pembayaran menjadi Rp${input.amount.toLocaleString("id-ID")} via ${input.method}: ${reason.trim()}`);
    const fresh = await loadSupabase();
    if (fresh) { if (payment.invoice_id) await syncInvoiceStatus(payment.invoice_id, fresh); recordPaymentStagesFromDb(fresh, payment.invoice_id, "pembayaran"); await reload(); }
    return { ok: true };
  };

  const voidPayment: Store["voidPayment"] = async (paymentId, reason) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (user?.role !== "admin") return { ok: false, error: "Hanya admin yang bisa membatalkan pembayaran." };
    if (!reason.trim()) return { ok: false, error: "Alasan pembatalan wajib diisi." };
    const payment = dbRef.current.payments.find((x) => x.id === paymentId);
    if (!payment) return { ok: false, error: "Pembayaran tidak ditemukan." };
    if (payment.voided_at) return { ok: false, error: "Pembayaran ini sudah dibatalkan." };
    if (!isRefund(payment) && refundedTotal(payment, dbRef.current.payments) > 0) {
      return { ok: false, error: "Pembayaran ini sudah punya refund tercatat, jadi tidak bisa dibatalkan. Batalkan refund-nya dulu bila memang salah catat." };
    }
    const patch = { voided_at: new Date().toISOString(), void_reason: reason.trim(), voided_by: user?.id || null };
    if (isDemo) {
      const d = dbRef.current;
      const payments = d.payments.map((x) => (x.id === paymentId ? { ...x, ...patch } : x));
      const invoices = d.invoices.map((inv) => inv.id === payment.invoice_id
        ? { ...inv, status: deriveStatus(inv, d.items.filter((i) => i.invoice_id === inv.id), payments.filter((x) => x.invoice_id === inv.id)) } : inv);
      persistDemo({ ...d, payments, invoices });
      recordPaymentStagesFromDb(dbRef.current, payment.invoice_id, "pembayaran");
      logAudit("pembayaran", paymentId, "batalkan", `Membatalkan pembayaran Rp${payment.amount.toLocaleString("id-ID")}: ${reason.trim()}`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("payments").update(patch).eq("id", paymentId);
    if (error) return { ok: false, error: paymentSqlError(error.message) || error.message };
    logAudit("pembayaran", paymentId, "batalkan", `Membatalkan ${isRefund(payment) ? "refund" : "pembayaran"} Rp${payment.amount.toLocaleString("id-ID")}: ${reason.trim()}`);
    const fresh = await loadSupabase();
    if (fresh) { if (payment.invoice_id) await syncInvoiceStatus(payment.invoice_id, fresh); recordPaymentStagesFromDb(fresh, payment.invoice_id, "pembayaran"); await reload(); }
    if (payment.invoice_id) notifyTelegram("invoice", dbRef.current.invoices.find((i) => i.id === payment.invoice_id)?.share_token);
    return { ok: true };
  };

  // --- Halaman kas Pembayaran (Tahap C): DP belum teralokasi,
  // tempel ke invoice, verifikasi, refund. Semua khusus admin dan
  // tercatat Audit Log; teknisi tidak melihat keuangan kas. ---

  const addUnallocatedPayment: Store["addUnallocatedPayment"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (user?.role !== "admin") return { ok: false, error: "Hanya admin yang bisa mencatat DP belum teralokasi." };
    const kasGuard = kasSqlGuard(); if (kasGuard) return kasGuard;
    if (input.amount <= 0) return { ok: false, error: "Jumlah DP harus lebih dari 0." };
    if (!input.client_id && !input.payer_name.trim()) {
      return { ok: false, error: "Pilih pelanggan atau isi nama pembayar, supaya DP ini bisa ditempel ke invoice yang benar nanti." };
    }
    const row: Payment = {
      id: uid(), invoice_id: null, kind: "pembayaran",
      client_id: input.client_id, payer_name: input.payer_name.trim() || null,
      amount: input.amount, method: input.method, paid_at: input.paid_at,
      note: input.note.trim() || null, proof_path: null, proof_name: null,
      verified_at: null, verified_by: null,
      created_by: user?.id || null, created_at: new Date().toISOString(),
    };
    if (isDemo) {
      const d = dbRef.current;
      persistDemo({ ...d, payments: [row, ...d.payments] });
      logAudit("pembayaran", row.id, "buat", `Mencatat DP belum teralokasi Rp${input.amount.toLocaleString("id-ID")} via ${input.method}`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { created_at: _c, proof_path: _pp, proof_name: _pn, ...payload } = row;
    const { error } = await sb.from("payments").insert(payload);
    if (error) return { ok: false, error: kasSqlError(error.message) || error.message };
    logAudit("pembayaran", row.id, "buat", `Mencatat DP belum teralokasi Rp${input.amount.toLocaleString("id-ID")} via ${input.method}`);
    await reload();
    return { ok: true };
  };

  const allocatePayment: Store["allocatePayment"] = async (paymentId, invoiceId) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (user?.role !== "admin") return { ok: false, error: "Hanya admin yang bisa menempel DP ke invoice." };
    const kasGuard = kasSqlGuard(); if (kasGuard) return kasGuard;
    const d0 = dbRef.current;
    const dp = d0.payments.find((x) => x.id === paymentId);
    if (!dp) return { ok: false, error: "DP tidak ditemukan." };
    if (isRefund(dp)) return { ok: false, error: "Baris refund tidak bisa ditempel ke invoice." };
    if (dp.voided_at) return { ok: false, error: "DP yang sudah dibatalkan tidak bisa ditempel ke invoice." };
    if (dp.invoice_id) return { ok: false, error: "Pembayaran ini sudah menempel ke invoice." };
    const inv = d0.invoices.find((i) => i.id === invoiceId);
    if (!inv) return { ok: false, error: "Invoice tujuan tidak ditemukan." };
    if (inv.status === "batal") return { ok: false, error: "Invoice batal tidak bisa menerima DP." };
    if (dp.client_id && inv.client_id && dp.client_id !== inv.client_id) {
      return { ok: false, error: "Pelanggan DP ini berbeda dengan pelanggan invoice tujuan. Periksa lagi sebelum menempel." };
    }
    const bersih = unallocatedRemaining(dp, d0.payments);
    if (bersih <= 0) return { ok: false, error: "DP ini sudah habis dikembalikan (refund), tidak ada sisa untuk ditempel." };
    const total = invoiceTotal(inv, d0.items.filter((i) => i.invoice_id === inv.id));
    const sisa = Math.max(total - paidTotal(d0.payments.filter((x) => x.invoice_id === inv.id)), 0);
    if (bersih > sisa) {
      return { ok: false, error: `Sisa DP Rp${bersih.toLocaleString("id-ID")} melebihi sisa invoice Rp${sisa.toLocaleString("id-ID")}. Refund kelebihannya dulu atau pilih invoice lain; DP tidak ditempel sebagian agar kas tetap cocok.` };
    }
    const patch = {
      invoice_id: invoiceId,
      client_id: dp.client_id || inv.client_id,
      allocated_at: new Date().toISOString(), allocated_by: user?.id || null,
    };
    // Refund atas DP ini ikut menempel, supaya sisa invoice membaca
    // jumlah bersih DP (diterima dikurangi yang sudah dikembalikan).
    const refundIds = d0.payments.filter((x) => isRefund(x) && x.refund_of === dp.id).map((x) => x.id);
    if (isDemo) {
      const d = dbRef.current;
      const payments = d.payments.map((x) =>
        x.id === paymentId ? { ...x, ...patch }
        : refundIds.includes(x.id) ? { ...x, invoice_id: invoiceId }
        : x);
      const invoices = d.invoices.map((i) => i.id === invoiceId
        ? { ...i, status: deriveStatus(i, d.items.filter((it) => it.invoice_id === i.id), payments.filter((x) => x.invoice_id === i.id)) }
        : i);
      persistDemo({ ...d, payments, invoices });
      recordPaymentStagesFromDb(dbRef.current, invoiceId, "kas");
      logAudit("pembayaran", paymentId, "alokasi", `Menempel DP Rp${bersih.toLocaleString("id-ID")} ke invoice INV/${String(inv.no).padStart(5, "0")}`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("payments").update(patch).eq("id", paymentId);
    if (error) return { ok: false, error: kasSqlError(error.message) || error.message };
    if (refundIds.length > 0) {
      const { error: refundError } = await sb.from("payments").update({ invoice_id: invoiceId }).in("id", refundIds);
      if (refundError) return { ok: false, error: `DP sudah menempel, tetapi refund terkait gagal ikut menempel: ${refundError.message}. Periksa sisa invoice ini.` };
    }
    logAudit("pembayaran", paymentId, "alokasi", `Menempel DP Rp${bersih.toLocaleString("id-ID")} ke invoice INV/${String(inv.no).padStart(5, "0")}`);
    const fresh = await loadSupabase();
    if (fresh) { await syncInvoiceStatus(invoiceId, fresh); recordPaymentStagesFromDb(fresh, invoiceId, "pembayaran"); await reload(); }
    notifyTelegram("invoice", inv.share_token);
    return { ok: true };
  };

  const verifyPayment: Store["verifyPayment"] = async (paymentId, verified, reason) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (user?.role !== "admin") return { ok: false, error: "Hanya admin yang bisa memverifikasi pembayaran." };
    const kasGuard = kasSqlGuard(); if (kasGuard) return kasGuard;
    const payment = dbRef.current.payments.find((x) => x.id === paymentId);
    if (!payment) return { ok: false, error: "Pembayaran tidak ditemukan." };
    if (payment.voided_at) return { ok: false, error: "Pembayaran yang sudah dibatalkan tidak perlu diverifikasi." };
    if (verified && payment.verified_at) return { ok: false, error: "Pembayaran ini sudah terverifikasi." };
    if (!verified && !payment.verified_at) return { ok: false, error: "Pembayaran ini belum terverifikasi." };
    if (!verified && !(reason || "").trim()) return { ok: false, error: "Alasan membatalkan verifikasi wajib diisi." };
    const patch = verified
      ? { verified_at: new Date().toISOString(), verified_by: user?.id || null }
      : { verified_at: null, verified_by: null };
    const ringkas = verified
      ? `Memverifikasi ${isRefund(payment) ? "refund" : "pembayaran"} Rp${payment.amount.toLocaleString("id-ID")} via ${payment.method}`
      : `Membatalkan verifikasi ${isRefund(payment) ? "refund" : "pembayaran"} Rp${payment.amount.toLocaleString("id-ID")}: ${(reason || "").trim()}`;
    if (isDemo) {
      const d = dbRef.current;
      persistDemo({ ...d, payments: d.payments.map((x) => (x.id === paymentId ? { ...x, ...patch } : x)) });
      logAudit("pembayaran", paymentId, verified ? "verifikasi" : "batal-verifikasi", ringkas);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("payments").update(patch).eq("id", paymentId);
    if (error) return { ok: false, error: kasSqlError(error.message) || error.message };
    logAudit("pembayaran", paymentId, verified ? "verifikasi" : "batal-verifikasi", ringkas);
    await reload();
    return { ok: true };
  };

  const refundPayment: Store["refundPayment"] = async (paymentId, input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (user?.role !== "admin") return { ok: false, error: "Hanya admin yang bisa mencatat refund." };
    const kasGuard = kasSqlGuard(); if (kasGuard) return kasGuard;
    if (input.amount <= 0) return { ok: false, error: "Jumlah refund harus lebih dari 0." };
    if (!input.reason.trim()) return { ok: false, error: "Alasan refund wajib diisi." };
    const payment = dbRef.current.payments.find((x) => x.id === paymentId);
    if (!payment) return { ok: false, error: "Pembayaran tidak ditemukan." };
    if (isRefund(payment)) return { ok: false, error: "Baris refund tidak bisa di-refund lagi." };
    if (payment.voided_at) return { ok: false, error: "Pembayaran yang sudah dibatalkan tidak bisa di-refund." };
    const bisaRefund = payment.amount - refundedTotal(payment, dbRef.current.payments);
    if (input.amount > bisaRefund) {
      return { ok: false, error: `Refund melebihi sisa yang bisa dikembalikan. Sisa saat ini Rp${Math.max(bisaRefund, 0).toLocaleString("id-ID")}.` };
    }
    const row: Payment = {
      id: uid(), invoice_id: payment.invoice_id, kind: "refund",
      client_id: payment.client_id ?? null, payer_name: payment.payer_name ?? null,
      refund_of: payment.id, refund_reason: input.reason.trim(),
      amount: input.amount, method: input.method, paid_at: input.paid_at,
      note: input.reason.trim(), proof_path: null, proof_name: null,
      verified_at: null, verified_by: null,
      created_by: user?.id || null, created_at: new Date().toISOString(),
    };
    const ringkas = `Refund Rp${input.amount.toLocaleString("id-ID")} via ${input.method}: ${input.reason.trim()}`;
    if (isDemo) {
      const d = dbRef.current;
      const payments = [row, ...d.payments];
      const invoices = d.invoices.map((inv) => inv.id === payment.invoice_id
        ? { ...inv, status: deriveStatus(inv, d.items.filter((i) => i.invoice_id === inv.id), payments.filter((x) => x.invoice_id === inv.id)) }
        : inv);
      persistDemo({ ...d, payments, invoices });
      recordPaymentStagesFromDb(dbRef.current, payment.invoice_id, "pembayaran");
      logAudit("pembayaran", row.id, "refund", ringkas);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { created_at: _c, proof_path: _pp, proof_name: _pn, ...payload } = row;
    const { error } = await sb.from("payments").insert(payload);
    if (error) return { ok: false, error: kasSqlError(error.message) || error.message };
    logAudit("pembayaran", row.id, "refund", ringkas);
    const fresh = await loadSupabase();
    if (fresh) { if (payment.invoice_id) await syncInvoiceStatus(payment.invoice_id, fresh); recordPaymentStagesFromDb(fresh, payment.invoice_id, "pembayaran"); await reload(); }
    if (payment.invoice_id) {
      notifyTelegram("invoice", dbRef.current.invoices.find((i) => i.id === payment.invoice_id)?.share_token);
    }
    return { ok: true };
  };

  const setInvoiceStatus: Store["setInvoiceStatus"] = async (invoiceId, status) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("invoice", invoiceId); if (own) return own;
    if (status !== "batal") {
      const inv0 = dbRef.current.invoices.find((i) => i.id === invoiceId);
      const linked = inv0?.work_record_id
        ? linkedInvoiceForWork(dbRef.current.invoices, inv0.work_record_id) : null;
      if (inv0?.status === "batal" && linked && linked.id !== invoiceId) {
        return { ok: false, error: `Kartu pekerjaan invoice ini sudah punya invoice aktif ${invoiceStockLabel(linked.no)}, jadi invoice batal ini tidak diaktifkan lagi supaya tidak dobel.` };
      }
    }
    // Invoice batal yang diaktifkan lagi mengurangi stok kembali:
    // tolak bila stok sekarang tidak cukup, jangan sampai minus.
    {
      const inv0 = dbRef.current.invoices.find((i) => i.id === invoiceId);
      if (inv0 && inv0.status === "batal" && status !== "batal") {
        const stockGuard = guardInvoiceStock(
          dbRef.current.items.filter((i) => i.invoice_id === invoiceId),
        );
        if (stockGuard) return stockGuard;
      }
    }
    if (isDemo) {
      const d = dbRef.current;
      const inv = d.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: "Invoice tidak ditemukan." };
      const wasBatal = inv.status === "batal";
      const willBatal = status === "batal";
      let products = d.products;
      let movements: StockMovement[] = [];
      if (wasBatal !== willBatal) {
        const sign = willBatal ? 1 : -1;
        const deltas = new Map(
          [...trackedUsage(d.items.filter((i) => i.invoice_id === invoiceId))]
            .map(([id, qty]) => [id, sign * qty]),
        );
        const stock = demoInvoiceStock(
          d.products, deltas,
          willBatal
            ? `Kembali — invoice ${invoiceStockLabel(inv.no)} dibatalkan`
            : `Keluar — invoice ${invoiceStockLabel(inv.no)} diaktifkan lagi`,
        );
        products = stock.products;
        movements = stock.movements;
      }
      const nextStatus = willBatal ? "batal" : deriveStatus({ ...inv, status: "belum_lunas" }, d.items.filter((i) => i.invoice_id === invoiceId), d.payments.filter((p) => p.invoice_id === invoiceId));
      persistDemo({ ...d, products, stockMovements: [...movements, ...d.stockMovements], invoices: d.invoices.map((i) => (i.id === invoiceId ? { ...i, status: nextStatus } : i)) });
      if (nextStatus !== "batal") recordPaymentStagesFromDb(dbRef.current, invoiceId, "invoice");
      logAudit("invoice", invoiceId, "status", `Mengubah status invoice INV/${String(inv.no).padStart(5, "0")} menjadi ${nextStatus}`);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    let next: string = status;
    if (status !== "batal") {
      const d = dbRef.current;
      const inv = d.invoices.find((i) => i.id === invoiceId);
      if (inv) next = deriveStatus({ ...inv, status: "belum_lunas" }, d.items.filter((i) => i.invoice_id === invoiceId), d.payments.filter((p) => p.invoice_id === invoiceId));
    }
    const { error } = await sb.from("invoices").update({ status: next }).eq("id", invoiceId);
    if (error) return { ok: false, error: error.message };
    logAudit("invoice", invoiceId, "status", `Mengubah status invoice menjadi ${next}`);
    if (next !== "batal") recordPaymentStagesFromDb(dbRef.current, invoiceId, "invoice");
    await reload();
    notifyTelegram("invoice", dbRef.current.invoices.find((i) => i.id === invoiceId)?.share_token);
    return { ok: true };
  };

  const deleteInvoice: Store["deleteInvoice"] = async (invoiceId) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("invoice", invoiceId); if (own) return own;
    if (isDemo) {
      const d = dbRef.current;
      const inv = d.invoices.find((i) => i.id === invoiceId);
      let products = d.products;
      let movements: StockMovement[] = [];
      if (inv && inv.status !== "batal") {
        const stock = demoInvoiceStock(
          d.products,
          trackedUsage(d.items.filter((i) => i.invoice_id === invoiceId)),
          `Kembali — invoice ${invoiceStockLabel(inv.no)} dihapus`,
        );
        products = stock.products;
        movements = stock.movements;
      }
      persistDemo({ ...d, products, stockMovements: [...movements, ...d.stockMovements], invoices: d.invoices.filter((i) => i.id !== invoiceId), items: d.items.filter((i) => i.invoice_id !== invoiceId), payments: d.payments.filter((p) => p.invoice_id !== invoiceId) });
      logAudit("invoice", invoiceId, "hapus", `Menghapus invoice ${inv ? `INV/${String(inv.no).padStart(5, "0")}` : invoiceId}`);
      return { ok: true };
    }
    const proofPaths = dbRef.current.payments
      .filter((x) => x.invoice_id === invoiceId)
      .map((x) => x.proof_path);
    const invNo = dbRef.current.invoices.find((i) => i.id === invoiceId)?.no;
    const res = await deleteRow("invoices", invoiceId, (d) => d);
    if (res.ok) logAudit("invoice", invoiceId, "hapus", `Menghapus invoice ${invNo ? `INV/${String(invNo).padStart(5, "0")}` : invoiceId}`);
    if (res.ok) {
      // Baris pembayaran ikut terhapus cascade; berkas buktinya dibersihkan.
      for (const path of proofPaths) await removeProofFile(path);
    }
    return res;
  };

  const setShare: Store["setShare"] = async (invoiceId, enabled, regenerate) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("invoice", invoiceId); if (own) return own;
    const patch: Partial<Invoice> = { share_enabled: enabled };
    if (regenerate) patch.share_token = randomToken();
    if (isDemo) {
      persistDemo({ ...dbRef.current, invoices: dbRef.current.invoices.map((i) => (i.id === invoiceId ? { ...i, ...patch } : i)) });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("invoices").update(patch).eq("id", invoiceId);
    if (error) return { ok: false, error: error.message };
    await reload();
    return { ok: true };
  };

  const resetSignPin: Store["resetSignPin"] = async (kind, id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument(kind, id); if (own) return own;
    const pin = randomPin();
    const patch = { sign_pin: pin, sign_attempts: 0, sign_locked_until: null };
    if (isDemo) {
      const d = dbRef.current;
      const doc = kind === "invoice" ? d.invoices.find((i) => i.id === id)
        : kind === "rab" ? d.rabs.find((r) => r.id === id)
        : d.receipts.find((r) => r.id === id);
      if (!doc) return { ok: false, error: "Dokumen tidak ditemukan." };
      if (doc.signed_at) return { ok: false, error: "Dokumen sudah ditandatangani, PIN tidak bisa diganti." };
      persistDemo(kind === "invoice"
        ? { ...d, invoices: d.invoices.map((i) => (i.id === id ? { ...i, ...patch } : i)) }
        : kind === "rab"
          ? { ...d, rabs: d.rabs.map((r) => (r.id === id ? { ...r, ...patch } : r)) }
          : { ...d, receipts: d.receipts.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
      return { ok: true, pin };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from(kind === "invoice" ? "invoices" : kind === "rab" ? "rabs" : "receipts")
      .update(patch).eq("id", id).is("signed_at", null);
    if (error) {
      if (/sign_pin|signed_at|column|schema cache|PGRST204|42703/i.test(error.message)) {
        return { ok: false, error: kind === "receipt" ? receiptTableError(error.message) : "Kolom PIN tanda tangan belum ada di database. Jalankan SQL supabase/tanda-tangan-pin.sql di Supabase SQL Editor, lalu coba lagi." };
      }
      return { ok: false, error: error.message };
    }
    await reload();
    return { ok: true, pin };
  };

  const saveService: Store["saveService"] = async (s) => {
    if (s.id) { const own = guardDocument("service", s.id); if (own) return own; }
    const existing = s.id ? dbRef.current.services.find((x) => x.id === s.id) : undefined;
    const row: Service = {
      id: s.id || uid(), created_by: existing?.created_by || user?.id || null, name: s.name.trim(), price: s.price ?? existing?.price ?? 0,
      description: s.description !== undefined ? s.description : existing?.description ?? null,
      warranty: s.warranty !== undefined ? s.warranty : existing?.warranty ?? null,
      category: (s.category ?? existing?.category ?? "Jasa").trim() || "Jasa",
      unit: (s.unit ?? existing?.unit ?? "paket").trim() || "paket",
      is_active: s.is_active ?? existing?.is_active ?? true,
      sort_order: s.sort_order ?? existing?.sort_order ?? dbRef.current.services.length + 1,
    };
    if (!row.name) return { ok: false, error: "Nama jasa wajib diisi." };
    if (row.price < 0) return { ok: false, error: "Harga jasa tidak boleh negatif." };
    const res = await upsertRow("services", row, (d) => ({ ...d, services: replaceById(d.services, row).sort((a, b) => a.sort_order - b.sort_order) }));
    if (!res.ok && !isDemo && /description|category|unit|warranty|column|schema cache/i.test(res.error || "")) {
      return {
        ok: false,
        error: "Kolom baru jasa belum ada di database. Jalankan SQL supabase/garansi-per-item.sql (dan ALTER TABLE services di supabase/schema.sql bila belum) di Supabase SQL Editor, lalu coba simpan lagi.",
      };
    }
    return { ...res, id: row.id };
  };

  /** Jadwal baru yang terhubung kartu = tahap terjadwal/survey/
   *  antar kembali tercatat otomatis. Edit/jadwalkan ulang tidak
   *  mencatat tahap baru (rencana berubah, tahapnya sama). */
  const recordScheduleStage = (row: Schedule, isNew: boolean) => {
    if (!isNew || !row.work_record_id || row.status !== "terjadwal" || row.backfilled_at) return;
    const stage: WorkStageKey = row.kind === "survey" ? "survey"
      : row.kind === "antar_kembali" ? "antar_kembali"
      : row.kind === "kunjungan_lagi" ? "kunjungan_lagi"
      : "terjadwal";
    recordStage(row.work_record_id, stage, { source: "jadwal" });
  };

  const saveSchedule: Store["saveSchedule"] = async (s) => {
    if (s.id) { const own = guardDocument("schedule", s.id); if (own) return own; }
    if (s.work_record_id) { const own = guardDocument("work", s.work_record_id); if (own) return own; }
    const existing = s.id ? dbRef.current.schedules.find((x) => x.id === s.id) : undefined;
    const clientGuard = guardClientChoice(
      s.client_id !== undefined ? s.client_id : existing?.client_id ?? null, existing?.client_id);
    if (clientGuard) return clientGuard;
    const row: Schedule = {
      id: s.id || uid(),
      client_id: s.client_id !== undefined ? s.client_id : existing?.client_id ?? null,
      title: s.title.trim(),
      description: s.description !== undefined ? s.description : existing?.description ?? null,
      scheduled_date: s.scheduled_date,
      start_time: s.start_time !== undefined ? (s.start_time ? s.start_time.slice(0, 5) : null) : existing?.start_time ?? null,
      duration_minutes: s.duration_minutes !== undefined ? s.duration_minutes : existing?.duration_minutes ?? null,
      location: s.location !== undefined ? s.location : existing?.location ?? null,
      status: s.status || existing?.status || "terjadwal",
      work_record_id: s.work_record_id !== undefined ? s.work_record_id : existing?.work_record_id ?? null,
      kind: s.kind !== undefined ? s.kind : existing?.kind ?? null,
      guest_name: s.guest_name !== undefined ? (s.guest_name?.trim() || null) : existing?.guest_name ?? null,
      guest_whatsapp: s.guest_whatsapp !== undefined ? (s.guest_whatsapp?.trim() || null) : existing?.guest_whatsapp ?? null,
      backfilled_at: s.backfilled_at !== undefined ? s.backfilled_at : existing?.backfilled_at ?? null,
      created_by: existing?.created_by || user?.id || null,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    // Satu kartu satu jadwal aktif per jenis (keluar/antar kembali/
    // survey/kunjungan lagi boleh beda jenis). Jadwal selesai/batal
    // tidak menghalangi jadwal berikutnya.
    if (row.work_record_id && row.status === "terjadwal") {
      const kind = row.kind || "keluar";
      const linked = linkedScheduleForWork(dbRef.current.schedules, row.work_record_id, kind, row.id);
      if (linked) {
        return {
          ok: false, id: linked.id,
          error: `Kartu pekerjaan ini sudah punya jadwal aktif jenis yang sama (${linked.title}, ${linked.scheduled_date}). Jadwal baru tidak dibuat supaya tidak dobel; ubah jadwal yang sudah ada atau batalkan dulu bila memang diganti.`,
        };
      }
    }
    if (!row.title) return { ok: false, error: "Judul/jenis pekerjaan wajib diisi." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.scheduled_date)) return { ok: false, error: "Tanggal jadwal wajib diisi." };
    if (row.duration_minutes != null && row.duration_minutes < 0) return { ok: false, error: "Durasi tidak boleh negatif." };
    const { created_at: _c, updated_at: _u, ...payload } = row;
    const sortSchedules = (list: Schedule[]) => [...list].sort((a, b) =>
      a.scheduled_date.localeCompare(b.scheduled_date) || (a.start_time || "").localeCompare(b.start_time || ""));
    const applyRow = (r: Schedule) => (d: DB) => ({ ...d, schedules: sortSchedules(replaceById(d.schedules, r)) });
    const res = await upsertRow("schedules", isDemo ? row : (payload as Schedule), applyRow(row));
    if (!res.ok && !isDemo && /guest_name|guest_whatsapp/i.test(res.error || "")) {
      // Kolom resmi pelanggan umum belum ada (SQL pelanggan-umum-jadwal
      // belum dijalankan): simpan ulang tanpa kolom itu, data pelanggan
      // umum berlabel di catatan seperti cara lama supaya TIDAK hilang.
      // SQL itu nanti memindahkan label ke kolom resmi dan membersihkan
      // catatan. Pemanggil menampilkan warning ini di dekat tombol simpan.
      const guest = row.guest_name ? { name: row.guest_name, whatsapp: row.guest_whatsapp || "" } : null;
      const cleanNotes = parseScheduleGuest(row.description).notes;
      const fallbackRow: Schedule = { ...row, description: buildScheduleDescription(guest, cleanNotes) };
      const { created_at: _fc, updated_at: _fu, guest_name: _fg, guest_whatsapp: _fw, ...fallbackPayload } = fallbackRow;
      const retry = await upsertRow("schedules", fallbackPayload as Schedule, applyRow(fallbackRow));
      if (!retry.ok) return { ok: false, error: scheduleTableError(retry.error || "Gagal menyimpan jadwal.") };
      recordScheduleStage(row, !existing);
      return {
        ok: true,
        id: row.id,
        warning: guest
          ? "Jadwal tersimpan. Kolom resmi Pelanggan Umum belum ada di database, jadi nama/WA sementara disimpan berlabel di catatan jadwal (tidak hilang). Jalankan SQL supabase/pelanggan-umum-jadwal.sql sekali di Supabase SQL Editor project gtg; SQL itu memindahkan data berlabel ke kolom resmi dan membersihkan catatan."
          : undefined,
      };
    }
    if (!res.ok && !isDemo) return { ok: false, error: scheduleTableError(res.error || "Gagal menyimpan jadwal.") };
    if (res.ok) recordScheduleStage(row, !existing);
    return { ...res, id: row.id };
  };

  const setScheduleStatus: Store["setScheduleStatus"] = async (id, status, workRecordId) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("schedule", id); if (own) return own;
    if (status === "terjadwal") {
      const sched = dbRef.current.schedules.find((x) => x.id === id);
      const workId = workRecordId !== undefined ? workRecordId : sched?.work_record_id;
      if (sched && workId) {
        const linked = linkedScheduleForWork(
          dbRef.current.schedules, workId, sched.kind || "keluar", id);
        if (linked) {
          return { ok: false, error: `Kartu pekerjaan ini sudah punya jadwal aktif jenis yang sama (${linked.title}, ${linked.scheduled_date}). Jadwal ini tidak diaktifkan supaya tidak dobel.` };
        }
      }
    }
    if (isDemo) {
      const d = dbRef.current;
      if (!d.schedules.some((x) => x.id === id)) return { ok: false, error: "Jadwal tidak ditemukan." };
      const schedDemo = d.schedules.find((x) => x.id === id);
      persistDemo({
        ...d,
        schedules: d.schedules.map((x) => x.id === id
          ? { ...x, status, work_record_id: workRecordId !== undefined ? workRecordId : x.work_record_id }
          : x),
      });
      if (schedDemo && schedDemo.status !== status) {
        logAudit("jadwal", id, "status", `Status jadwal ${schedDemo.title}: ${schedDemo.status} -> ${status}`);
      }
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const patch: Partial<Schedule> = { status };
    if (workRecordId !== undefined) patch.work_record_id = workRecordId;
    const schedBefore = dbRef.current.schedules.find((x) => x.id === id);
    const { error } = await sb.from("schedules").update(patch).eq("id", id);
    if (error) return { ok: false, error: scheduleTableError(error.message) };
    if (schedBefore && schedBefore.status !== status) {
      logAudit("jadwal", id, "status", `Status jadwal ${schedBefore.title}: ${schedBefore.status} -> ${status}`);
    }
    await reload();
    return { ok: true };
  };

  const completeSchedule: Store["completeSchedule"] = async (id, workRecordId) =>
    setScheduleStatus(id, "selesai", workRecordId);

  /**
   * Lengkapi Riwayat dari Invoice (Tahap G). Invoice tanpa kartu/
   * jadwal sah; ini hanya pilihan untuk melengkapinya belakangan.
   * Hanya bagian yang belum ada yang dibuat (kartu saja, jadwal saja,
   * atau keduanya), hasil ditandai dicatat belakangan, dan kegagalan
   * di tengah dilaporkan apa adanya: menekan lagi melanjutkan bagian
   * yang belum ada, tidak membuat dobel (penanda berlabel nomor
   * invoice dikenali invoiceHistoryState).
   */
  const completeInvoiceHistory: Store["completeInvoiceHistory"] = async (invoiceId, input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("invoice", invoiceId); if (own) return own;
    const inv = dbRef.current.invoices.find((i) => i.id === invoiceId);
    if (!inv) return { ok: false, error: "Invoice tidak ditemukan. Muat ulang halaman lalu coba lagi." };
    if (inv.status === "batal") {
      return { ok: false, error: "Invoice ini berstatus batal, jadi riwayatnya tidak dilengkapi. Aktifkan lagi invoice dulu bila memang masih berlaku." };
    }
    const date = input.date.trim();
    const title = input.title.trim();
    const description = input.description.trim();
    const location = input.location.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Tanggal pekerjaan wajib diisi." };
    if (date > todayISO()) return { ok: false, error: "Tanggal pekerjaan tidak boleh di masa depan. Riwayat yang dilengkapi adalah pekerjaan yang sudah selesai; pilih tanggal hari ini atau sebelumnya." };
    if (!title) return { ok: false, error: "Judul/jenis pekerjaan wajib diisi." };
    if (!description) return { ok: false, error: "Uraian pekerjaan wajib diisi." };

    const state = invoiceHistoryState(inv, dbRef.current.work, dbRef.current.schedules);
    if (state.complete && state.work && state.schedule) {
      return { ok: true, workId: state.work.id, scheduleId: state.schedule.id, createdCard: false, createdSchedule: false };
    }
    const warnings: string[] = [];
    const note = backfillNote(inv.no);
    const now = new Date().toISOString();
    // Tengah hari UTC = malam WITA tanggal yang sama; jam persisnya
    // memang tidak diketahui, penanda belakangan yang menjaga analisa.
    const completedAt = `${date}T12:00:00.000Z`;
    let createdCard = false;
    let createdSchedule = false;

    // 1) Kartu pekerjaan: buat baru, atau rapikan yang sudah ada.
    let workId = state.work?.id || "";
    if (!state.work) {
      const res = await saveWork({
        work_date: date, client_id: inv.client_id, job_type: title,
        description, status: "selesai", flow_status: "invoice_dibuat",
        notes: note, started_at: null, completed_at: completedAt,
        backfilled_at: now,
      });
      if (!res.ok || !res.id) {
        return { ok: false, error: `Kartu pekerjaan belum dibuat: ${res.error || "sebab tidak diketahui"}. Invoice tidak berubah; perbaiki sebabnya lalu coba lagi.` };
      }
      workId = res.id;
      createdCard = true;
      if (res.warning) warnings.push(res.warning);
    } else if (state.work.status !== "selesai" || effectiveFlow(state.work) !== "invoice_dibuat") {
      const notes = (state.work.notes || "").includes(note)
        ? state.work.notes
        : [state.work.notes, note].filter(Boolean).join("\n");
      const res = await saveWork({
        ...state.work, status: "selesai", flow_status: "invoice_dibuat",
        notes, completed_at: state.work.completed_at || completedAt,
        backfilled_at: state.work.backfilled_at || now,
      });
      if (!res.ok) {
        return { ok: false, error: `Kartu pekerjaan sudah ada, tetapi belum bisa dirapikan menjadi Invoice Dibuat: ${res.error || "sebab tidak diketahui"}. Jadwal belum dibuat; coba lagi sesudah sebabnya beres.`, workId };
      }
      if (res.warning) warnings.push(res.warning);
    }

    // 2) Tautkan invoice ke kartu bila belum.
    if (inv.work_record_id !== workId) {
      if (isDemo) {
        persistDemo({
          ...dbRef.current,
          invoices: dbRef.current.invoices.map((i) => i.id === invoiceId ? { ...i, work_record_id: workId } : i),
        });
      } else {
        const sb = getSupabase();
        if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi.", workId, createdCard };
        const { error } = await sb.from("invoices").update({ work_record_id: workId }).eq("id", invoiceId);
        if (error) {
          return {
            ok: false, workId, createdCard,
            error: `Kartu pekerjaan ${createdCard ? "sudah dibuat" : "sudah ada"}, tetapi invoice belum tertaut ke kartu itu: ${error.message}. Tekan Lengkapi Riwayat lagi untuk melanjutkan; kartu yang sama akan dipakai, tidak dibuat dobel.`,
          };
        }
        await reload();
      }
    }

    // 3) Jadwal selesai: buat baru, atau tautkan jadwal yatim.
    let scheduleId = state.schedule?.id || "";
    if (!state.schedule) {
      const res = await saveSchedule({
        client_id: inv.client_id, title,
        description: `${description}\n${note}`,
        scheduled_date: date, location: location || null,
        status: "selesai", work_record_id: workId, kind: "keluar",
        backfilled_at: now,
      });
      if (!res.ok || !res.id) {
        return {
          ok: false, workId, createdCard,
          error: `Kartu pekerjaan dan tautan invoice sudah tersimpan, tetapi jadwal selesai belum dibuat: ${res.error || "sebab tidak diketahui"}. Tekan Lengkapi Riwayat lagi; hanya jadwalnya yang akan dibuat, kartu tidak dobel.`,
        };
      }
      scheduleId = res.id;
      createdSchedule = true;
      if (res.warning) warnings.push(res.warning);
    } else if (state.scheduleNeedsLink || state.schedule.status !== "selesai") {
      const desc = (state.schedule.description || "").includes(note)
        ? state.schedule.description
        : [state.schedule.description, note].filter(Boolean).join("\n");
      const res = await saveSchedule({
        ...state.schedule, work_record_id: workId, status: "selesai",
        description: desc, location: state.schedule.location || location || null,
        backfilled_at: state.schedule.backfilled_at || now,
      });
      if (!res.ok) {
        return {
          ok: false, workId, scheduleId, createdCard,
          error: `Jadwal sudah ada, tetapi belum bisa ditautkan ke kartu pekerjaan: ${res.error || "sebab tidak diketahui"}. Tekan Lengkapi Riwayat lagi untuk melanjutkan; tidak ada yang dibuat dobel.`,
        };
      }
      if (res.warning) warnings.push(res.warning);
    }

    recordPaymentStages(
      { ...inv, work_record_id: workId },
      dbRef.current.payments, dbRef.current.items,
      "dicatat_belakangan", true);
    logAudit("invoice", invoiceId, "lengkapi-riwayat",
      `Melengkapi riwayat invoice INV/${String(inv.no).padStart(5, "0")} dicatat belakangan tanggal ${date}: ${createdCard ? "kartu pekerjaan dibuat" : "kartu pekerjaan yang sudah ada dipakai"}, ${createdSchedule ? "jadwal selesai dibuat" : "jadwal yang sudah ada dipakai"}`);
    const warning = [...new Set(warnings)].join(" ");
    return { ok: true, workId, scheduleId, createdCard, createdSchedule, ...(warning ? { warning } : {}) };
  };


  // --- RAB (Rencana Anggaran Biaya / penawaran) ---
  /** Tahap RAB pada kartu terhubung dicatat otomatis. */
  const recordRabStage = (
    workId: string | null | undefined,
    status: RabStatus,
    isNew: boolean,
    prevStatus?: RabStatus,
  ) => {
    if (!workId) return;
    if (isNew) recordStage(workId, "rab_dibuat", { source: "rab" });
    if (status !== prevStatus && status === "terkirim") {
      recordStage(workId, "menunggu_persetujuan_rab", { source: "rab" });
    }
    if (status !== prevStatus && status === "disetujui") {
      recordStage(workId, "rab_disetujui", { source: "rab" });
    }
  };

  const deleteSchedule: Store["deleteSchedule"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("schedule", id); if (own) return own;
    const schedule = dbRef.current.schedules.find((x) => x.id === id);
    if (!schedule) return { ok: false, error: "Jadwal tidak ditemukan." };
    // Jadwal tes/tanpa dokumen terhubung boleh dihapus. Jadwal yang
    // menjadi riwayat nyata (kartu berjalan/selesai, atau kartunya
    // punya RAB/Invoice/Tanda Terima aktif) tidak dihapus diam-diam:
    // sebabnya disebut, pilihannya Batalkan Jadwal.
    const work = schedule.work_record_id
      ? dbRef.current.work.find((x) => x.id === schedule.work_record_id) : undefined;
    if (work) {
      const rab = linkedRabForWork(dbRef.current.rabs, work);
      const invoice = linkedInvoiceForWork(dbRef.current.invoices, work.id);
      const receipt = linkedReceiptForWork(dbRef.current.receipts, work.id);
      const flow = effectiveFlow(work);
      const progressed = !["booking_masuk", "terjadwal_keluar", "ditunda"].includes(flow)
        || work.status === "selesai" || schedule.status === "selesai";
      // Jadwal hasil Lengkapi Riwayat (dicatat belakangan) boleh
      // dihapus; invoice-nya tidak ikut terhapus dan tidak berubah.
      const backfilledHistory = (isBackfilledWork(work) || isBackfilledSchedule(schedule))
        && !rab && !receipt;
      if (!backfilledHistory && (rab || invoice || receipt || progressed)) {
        const sebab = [
          rab ? `RAB ${rabNoLabel(rab.no)}` : "",
          invoice ? `Invoice ${invoiceStockLabel(invoice.no)}` : "",
          receipt ? `Tanda Terima ${receiptNoLabel(receipt.no)}` : "",
          progressed ? `pekerjaan sudah berjalan (${WORK_FLOW_LABEL[flow] || flow})` : "",
        ].filter(Boolean).join(", ");
        return { ok: false, error: `Jadwal ini tidak dihapus karena terhubung riwayat nyata: ${sebab}. Pakai Batalkan Jadwal bila tidak jadi berangkat, atau hapus dari kartu Pekerjaan bila kartunya memang tes tanpa dokumen.` };
      }
    }
    const res = await deleteRow("schedules", id, (d) => ({
      ...d, schedules: d.schedules.filter((x) => x.id !== id),
    }));
    if (res.ok) logAudit("jadwal", id, "hapus", `Menghapus jadwal ${schedule.title} ${schedule.scheduled_date}`);
    return res;
  };

  const saveRab: Store["saveRab"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (!input.title.trim()) return { ok: false, error: "Perihal/judul RAB wajib diisi." };
    // Baris kosong sama sekali (awal form / tambahan yang tidak diisi) diabaikan;
    // yang sebagian terisi tapi tanpa uraian tetap ditolak dengan menyebut itemnya.
    const items = input.items.filter((i) =>
      i.description.trim() || (i.detail || "").trim() || (i.warranty || "").trim() || i.product_id || i.unit_price !== 0);
    if (items.length === 0) return { ok: false, error: "RAB harus punya minimal satu item. Isi uraian item perangkat atau jasa dulu." };
    const groupLabel: Record<string, string> = { perangkat: "Perangkat", jasa: "Jasa", lain: "Lain-lain" };
    const partialIdx = items.findIndex((i) => !i.description.trim());
    if (partialIdx !== -1) {
      return { ok: false, error: `Item ${groupLabel[items[partialIdx].group_name] || items[partialIdx].group_name} ke-${partialIdx + 1} belum punya uraian. Isi uraiannya atau hapus item itu.` };
    }
    const existing = input.id ? dbRef.current.rabs.find((r) => r.id === input.id) : undefined;
    if (input.id && !existing) return { ok: false, error: "RAB tidak ditemukan." };
    // Satu kartu satu RAB aktif. RAB batal tidak menghalangi pengganti.
    {
      const workId = input.work_record_id !== undefined
        ? input.work_record_id : existing?.work_record_id ?? null;
      if (workId && input.status !== "batal") {
        const work = dbRef.current.work.find((w) => w.id === workId);
        const linked = linkedRabForWork(dbRef.current.rabs, work || { id: workId, rab_id: null });
        if (linked && linked.id !== input.id) {
          return {
            ok: false, id: linked.id,
            error: `Kartu pekerjaan ini sudah punya RAB aktif ${rabNoLabel(linked.no)}. RAB baru tidak dibuat supaya tidak dobel; buka RAB yang sudah terhubung.`,
          };
        }
      }
    }
    if (existing) { const own = guardOwn(existing.created_by, "RAB"); if (own) return own; }
    const clientGuard = guardClientChoice(input.client_id, existing?.client_id); if (clientGuard) return clientGuard;
    const catalog = guardCatalogItems(items); if (catalog) return catalog;
    // Snapshot Catatan Masalah saat RAB DIBUAT (masalah + part
    // dibutuhkan) ke catatan RAB; edit RAB tidak menimpa snapshot.
    let rabNotes = input.notes;
    if (!existing && input.work_record_id) {
      const snap = rabSnapshotText(problemsForWork(dbRef.current.workProblems, input.work_record_id));
      if (snap && !(rabNotes || "").includes("Masalah ditemukan:")) {
        rabNotes = [rabNotes?.trim(), snap].filter(Boolean).join("\n");
      }
    }
    const header = {
      client_id: input.client_id, title: input.title.trim(), issue_date: input.issue_date,
      valid_until: input.valid_until, discount: input.discount, tax_percent: input.tax_percent,
      dp_amount: input.dp_amount, status: input.status, notes: rabNotes,
      ...(input.work_record_id !== undefined ? { work_record_id: input.work_record_id } : {}),
    };
    if (isDemo) {
      const d = dbRef.current;
      const rab: RabDocument = existing
        ? { ...existing, ...header, updated_at: new Date().toISOString() }
        : {
            id: uid(), no: Math.max(0, ...d.rabs.map((r) => r.no)) + 1, ...header,
            share_token: randomToken(), share_enabled: true, sign_pin: randomPin(), invoice_id: null,
            created_by: user?.id || null, created_at: new Date().toISOString(),
          };
      const rabItems: RabItem[] = items.map((i, idx) => ({
        id: uid(), rab_id: rab.id, ...i, sort_order: (idx + 1) * 10, subtotal: Math.round(i.volume * i.unit_price),
      }));
      persistDemo({
        ...d,
        rabs: existing ? d.rabs.map((r) => (r.id === rab.id ? rab : r)) : [rab, ...d.rabs],
        rabItems: [...rabItems, ...d.rabItems.filter((i) => i.rab_id !== rab.id)],
      });
      recordRabStage(rab.work_record_id, input.status, !existing, existing?.status);
      return { ok: true, id: rab.id };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    let rabId = input.id;
    if (existing) {
      const { error } = await sb.from("rabs").update(header).eq("id", existing.id);
      if (error) return { ok: false, error: /work_record_id/i.test(error.message) ? "Kolom penghubung RAB-pekerjaan belum ada. Jalankan SQL supabase/workflow-jadwal-pekerjaan.sql di Supabase SQL Editor project gtg, lalu coba lagi." : rabTableError(error.message) };
    } else {
      const { data, error } = await sb.from("rabs")
        .insert({ ...header, created_by: user?.id || null }).select().single();
      if (error || !data) return { ok: false, error: error && /work_record_id/i.test(error.message) ? "Kolom penghubung RAB-pekerjaan belum ada. Jalankan SQL supabase/workflow-jadwal-pekerjaan.sql di Supabase SQL Editor project gtg, lalu coba lagi." : rabTableError(error?.message || "Gagal membuat RAB.") };
      rabId = data.id as string;
    }
    const oldItems = dbRef.current.rabItems.filter((i) => i.rab_id === rabId);
    const { error: delError } = await sb.from("rab_items").delete().eq("rab_id", rabId);
    if (delError) return { ok: false, error: rabTableError(delError.message) };
    const insRes = await insertItems("rab_items",
      items.map((i, idx) => ({ rab_id: rabId, ...i, warranty: i.warranty || null, sort_order: (idx + 1) * 10 }))
    );
    if (insRes.error) {
      // Pulihkan item lama agar RAB tidak kosong.
      if (oldItems.length) {
        await insertItems("rab_items", oldItems.map((i) => ({
          id: i.id, rab_id: rabId, product_id: i.product_id, group_name: i.group_name,
          description: i.description, detail: i.detail, warranty: i.warranty || null, volume: i.volume, unit: i.unit,
          unit_price: i.unit_price, ...(i.sort_order != null ? { sort_order: i.sort_order } : {}),
          ...(i.created_at ? { created_at: i.created_at } : {}),
        })));
      }
      await reload();
      return { ok: false, error: rabTableError(insRes.error) };
    }
    recordRabStage(
      input.work_record_id !== undefined ? input.work_record_id : existing?.work_record_id,
      input.status, !existing, existing?.status);
    await reload();
    if (existing) notifyTelegram("rab", existing.share_token);
    const warning = itemWarnings(insRes);
    return { ok: true, id: rabId, ...(warning ? { warning } : {}) };
  };

  const deleteRab: Store["deleteRab"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("rab", id); if (own) return own;
    const res = await deleteRow("rabs", id, (d) => ({
      ...d, rabs: d.rabs.filter((r) => r.id !== id), rabItems: d.rabItems.filter((i) => i.rab_id !== id),
    }));
    if (!res.ok && !isDemo) return { ok: false, error: rabTableError(res.error || "Gagal menghapus RAB.") };
    return res;
  };

  const setRabStatus: Store["setRabStatus"] = async (id, status) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("rab", id); if (own) return own;
    const rabBefore = dbRef.current.rabs.find((r) => r.id === id);
    if (status !== "batal" && rabBefore?.status === "batal" && rabBefore.work_record_id) {
      const work = dbRef.current.work.find((w) => w.id === rabBefore.work_record_id);
      const linked = linkedRabForWork(dbRef.current.rabs, work || { id: rabBefore.work_record_id, rab_id: null });
      if (linked && linked.id !== id) {
        return { ok: false, error: `Kartu pekerjaan RAB ini sudah punya RAB aktif ${rabNoLabel(linked.no)}, jadi RAB batal ini tidak diaktifkan lagi supaya tidak dobel.` };
      }
    }
    if (isDemo) {
      persistDemo({ ...dbRef.current, rabs: dbRef.current.rabs.map((r) => (r.id === id ? { ...r, status } : r)) });
      recordRabStage(rabBefore?.work_record_id, status, false, rabBefore?.status);
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("rabs").update({ status }).eq("id", id);
    if (error) return { ok: false, error: rabTableError(error.message) };
    recordRabStage(rabBefore?.work_record_id, status, false, rabBefore?.status);
    await reload();
    notifyTelegram("rab", dbRef.current.rabs.find((r) => r.id === id)?.share_token);
    return { ok: true };
  };

  const setRabShare: Store["setRabShare"] = async (id, enabled, regenerate) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("rab", id); if (own) return own;
    const patch: Partial<RabDocument> = { share_enabled: enabled };
    if (regenerate) patch.share_token = randomToken();
    if (isDemo) {
      persistDemo({ ...dbRef.current, rabs: dbRef.current.rabs.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("rabs").update(patch).eq("id", id);
    if (error) return { ok: false, error: rabTableError(error.message) };
    await reload();
    return { ok: true };
  };

  const convertRabToInvoice: Store["convertRabToInvoice"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("rab", id); if (own) return own;
    const d = dbRef.current;
    const rab = d.rabs.find((r) => r.id === id);
    if (!rab) return { ok: false, error: "RAB tidak ditemukan." };
    if (rab.invoice_id) return { ok: false, error: "RAB ini sudah dijadikan invoice.", id: rab.invoice_id };
    // Ikuti urutan tampil RAB: kelompok Perangkat -> Jasa -> Lain-lain,
    // lalu urutan item di dalam kelompok.
    const groupOrder = { perangkat: 0, jasa: 1, lain: 2 } as const;
    const items = sortDocumentItems(d.rabItems.filter((i) => i.rab_id === id))
      .sort((a, b) => groupOrder[a.group_name] - groupOrder[b.group_name]);
    if (items.length === 0) return { ok: false, error: "RAB belum punya item." };
    const issueDate = todayISO();
    const linkedWork = rab.work_record_id
      ? d.work.find((w) => w.id === rab.work_record_id) : undefined;
    const canLinkWork = Boolean(linkedWork
      && (user?.role === "admin" || linkedWork.created_by === user?.id));
    const res = await createInvoice({
      client_id: rab.client_id,
      work_record_id: canLinkWork ? rab.work_record_id! : null,
      issue_date: issueDate,
      // Sama seperti invoice manual: jatuh tempo bawaan 7 hari dari
      // tanggal terbit, tetap bisa diubah manual di editor invoice.
      due_date: addDaysISO(issueDate, 7), discount: rab.discount,
      notes: `Dari RAB ${rab.title}`,
      items: items.map((i) => ({
        product_id: i.product_id, description: i.description,
        detail: i.detail,
        warranty: i.warranty || null,
        qty: i.volume, unit: (i.unit || "").trim() || "unit", unit_price: i.unit_price,
      })),
      initialPayment: 0, paymentMethod: "Tunai",
    });
    if (!res.ok || !res.id) return res;
    recordRabStage(rab.work_record_id, "disetujui", false, rab.status);
    if (isDemo) {
      const fresh = dbRef.current;
      persistDemo({
        ...fresh,
        rabs: fresh.rabs.map((r) => (r.id === id ? { ...r, invoice_id: res.id!, status: "disetujui" } : r)),
      });
    } else {
      const sb = getSupabase();
      if (sb) {
        await sb.from("rabs").update({ invoice_id: res.id, status: "disetujui" }).eq("id", id);
        await reload();
        notifyTelegram("rab", rab.share_token);
      }
    }
    return { ok: true, id: res.id, ...(res.warning ? { warning: res.warning } : {}) };
  };

  // --- Tanda terima barang titipan ---
  const saveReceipt: Store["saveReceipt"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    if (!input.item_name.trim()) return { ok: false, error: "Nama barang wajib diisi." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.received_date)) return { ok: false, error: "Tanggal terima wajib diisi." };
    if (input.photo_data && input.photo_data.length > 900000) return { ok: false, error: "Foto barang terlalu besar. Pakai foto yang lebih kecil." };
    const existing = input.id ? dbRef.current.receipts.find((r) => r.id === input.id) : undefined;
    if (input.id && !existing) return { ok: false, error: "Tanda terima tidak ditemukan." };
    if (existing) { const own = guardOwn(existing.created_by, "Tanda terima"); if (own) return own; }
    const clientGuard = guardClientChoice(input.client_id, existing?.client_id); if (clientGuard) return clientGuard;
    // Estimasi hanya boleh berubah lewat Update Estimasi & Berita
    // (wajib alasan + tercatat), tidak lewat edit biasa.
    if (existing && (input.estimated_done || null) !== (existing.estimated_done || null)) {
      return { ok: false, error: "Estimasi selesai tidak diubah dari edit biasa. Pakai menu Update Estimasi & Berita di detail tanda terima supaya alasan dan riwayatnya tercatat." };
    }
    // Satu kartu satu tanda terima aktif. Yang sudah diambil
    // (arsip) tidak menghalangi tanda terima berikutnya.
    {
      const workId = input.work_record_id !== undefined
        ? input.work_record_id : existing?.work_record_id ?? null;
      if (workId && input.status !== "sudah_diambil") {
        const linked = linkedReceiptForWork(dbRef.current.receipts, workId);
        if (linked && linked.id !== input.id) {
          return {
            ok: false, id: linked.id,
            error: `Kartu pekerjaan ini sudah punya tanda terima aktif ${receiptNoLabel(linked.no)}. Tanda terima baru tidak dibuat supaya tidak dobel; buka tanda terima yang sudah terhubung.`,
          };
        }
      }
    }
    const linkedWorkId = input.work_record_id !== undefined ? input.work_record_id : existing?.work_record_id ?? null;
    const linkedWork = linkedWorkId ? dbRef.current.work.find((w) => w.id === linkedWorkId) : undefined;
    const syncedStatus = linkedWork ? receiptStatusForWorkFlow(effectiveFlow(linkedWork)) : null;
    // Tanda terima baru terhubung kartu: keluhan/kondisi/tujuan yang
    // kosong diisi snapshot dari case; yang sudah diisi tidak ditimpa.
    const casePrefill = !existing && linkedWork
      ? receiptPrefillFromCase(linkedWork, problemsForWork(dbRef.current.workProblems, linkedWork.id))
      : null;
    const header = {
      client_id: input.client_id, item_name: input.item_name.trim(),
      accessories: input.accessories,
      condition: input.condition?.trim() ? input.condition : casePrefill?.condition || input.condition,
      complaint: input.complaint?.trim() ? input.complaint : casePrefill?.complaint || input.complaint,
      purpose: input.purpose?.trim() && input.purpose.trim() !== "Pemeriksaan / perbaikan"
        ? input.purpose : casePrefill?.purpose || input.purpose,
      received_date: input.received_date, estimated_done: input.estimated_done,
      photo_data: input.photo_data, status: syncedStatus || input.status, notes: input.notes,
      work_record_id: linkedWorkId,
    };
    const status_history = existing
      ? appendStatusHistory(existing, header.status)
      : [{ status: header.status, at: new Date().toISOString() }];
    if (isDemo) {
      const d = dbRef.current;
      const receipt: Receipt = existing
        ? { ...existing, ...header, status_history, updated_at: new Date().toISOString() }
        : {
            id: uid(), no: Math.max(0, ...d.receipts.map((r) => r.no)) + 1, ...header, status_history,
            share_token: randomToken(), share_enabled: true, sign_pin: randomPin(),
            created_by: user?.id || null, created_at: new Date().toISOString(),
          };
      persistDemo({
        ...d,
        receipts: existing ? d.receipts.map((r) => (r.id === receipt.id ? receipt : r)) : [receipt, ...d.receipts],
      });
      return { ok: true, id: receipt.id };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    if (existing) {
      let { error } = await sb.from("receipts").update({ ...header, status_history }).eq("id", existing.id);
      // Database sebelum SQL alur tanda terima: kolom riwayat belum ada,
      // simpan tanpa riwayat supaya aplikasi tetap jalan.
      if (error && /work_record_id/.test(error.message)) {
        if (header.work_record_id) return { ok: false, error: "Kolom penghubung tanda terima ke kartu pekerjaan belum ada di database. Jalankan SQL supabase/alur-sparepart-tanda-terima.sql di Supabase SQL Editor project gtg, lalu coba lagi. Data belum disimpan agar hubungan kartu tidak hilang diam-diam." };
        const { work_record_id: _wr, ...rest } = header;
        ({ error } = await sb.from("receipts").update(rest).eq("id", existing.id));
      }
      if (error && /status_history/.test(error.message)) {
        const { work_record_id: _wr2, ...rest } = header;
        ({ error } = await sb.from("receipts").update(header.work_record_id ? header : rest).eq("id", existing.id));
      }
      if (error) return { ok: false, error: receiptTableError(error.message) };
      await reload();
      notifyTelegram("receipt", existing.share_token);
      return { ok: true, id: existing.id };
    }
    let { data, error } = await sb.from("receipts")
      .insert({ ...header, status_history, created_by: user?.id || null }).select().single();
    if (error && /work_record_id/.test(error.message)) {
      if (header.work_record_id) return { ok: false, error: "Kolom penghubung tanda terima ke kartu pekerjaan belum ada di database. Jalankan SQL supabase/alur-sparepart-tanda-terima.sql di Supabase SQL Editor project gtg, lalu coba lagi. Data belum disimpan agar hubungan kartu tidak hilang diam-diam." };
      const { work_record_id: _wr, ...rest } = header;
      ({ data, error } = await sb.from("receipts")
        .insert({ ...rest, created_by: user?.id || null }).select().single());
    }
    if (error && /status_history/.test(error.message)) {
      ({ data, error } = await sb.from("receipts")
        .insert({ ...header, created_by: user?.id || null }).select().single());
    }
    if (error || !data) return { ok: false, error: receiptTableError(error?.message || "Gagal membuat tanda terima.") };
    await reload();
    return { ok: true, id: data.id as string };
  };

  const deleteReceipt: Store["deleteReceipt"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("receipt", id); if (own) return own;
    const res = await deleteRow("receipts", id, (d) => ({
      ...d, receipts: d.receipts.filter((r) => r.id !== id),
    }));
    if (!res.ok && !isDemo) return { ok: false, error: receiptTableError(res.error || "Gagal menghapus tanda terima.") };
    return res;
  };

  /** Status tanda terima diubah -> kartu terhubung ikut jalur nyata:
   * datang ditinggal = Siap/Diambil, dibawa workshop = Siap Diantar/Selesai. */
  async function syncWorkForReceipt(receipt: { work_record_id?: string | null } | undefined, status: ReceiptStatus): Promise<Result> {
    const workId = receipt?.work_record_id;
    if (!workId) return { ok: true };
    const work = dbRef.current.work.find((w) => w.id === workId);
    if (!work) return { ok: true };
    const flow = effectiveFlow(work);
    const datang = dbRef.current.schedules.some((x) => x.work_record_id === workId && x.kind === "datang_workshop")
      || (dbRef.current.workStageEvents || []).some((e) => e.work_record_id === workId
        && ["pelanggan_datang", "siap_diambil", "diambil_pelanggan"].includes(e.stage))
      || ["pelanggan_datang", "dikerjakan_workshop", "siap_diambil", "diambil_pelanggan"].includes(flow);
    const target: WorkFlowStatus | null = status === "siap_diambil" ? (datang ? "siap_diambil" : "siap_diantar")
      : status === "sudah_diambil" ? (datang ? "diambil_pelanggan" : "selesai")
      : status === "proses" && flow !== "menunggu_sparepart" ? (datang ? "dikerjakan_workshop" : "barang_workshop")
      : status === "diterima" ? (datang ? "pelanggan_datang" : "barang_workshop") : null;
    if (!target || target === flow) return { ok: true };
    return saveWork({ ...work, flow_status: target, status: boardStatusFromFlow(target) });
  }

  const setReceiptStatus: Store["setReceiptStatus"] = async (id, status) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("receipt", id); if (own) return own;
    if (status !== "sudah_diambil") {
      const current0 = dbRef.current.receipts.find((r) => r.id === id);
      if (current0?.status === "sudah_diambil" && current0.work_record_id) {
        const linked = linkedReceiptForWork(dbRef.current.receipts, current0.work_record_id);
        if (linked && linked.id !== id) {
          return { ok: false, error: `Kartu pekerjaan tanda terima ini sudah punya tanda terima aktif ${receiptNoLabel(linked.no)}, jadi yang sudah diambil ini tidak diaktifkan lagi supaya tidak dobel.` };
        }
      }
    }
    const current = dbRef.current.receipts.find((r) => r.id === id);
    const status_history = current ? appendStatusHistory(current, status) : undefined;
    if (isDemo) {
      persistDemo({ ...dbRef.current, receipts: dbRef.current.receipts.map((r) => (r.id === id ? { ...r, status, status_history } : r)) });
      return syncWorkForReceipt(current, status);
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    let { data, error } = await sb.from("receipts").update({ status, status_history }).eq("id", id).select("id,status");
    // Database sebelum SQL alur tanda terima: ubah status saja.
    if (error && /status_history/.test(error.message)) {
      ({ data, error } = await sb.from("receipts").update({ status }).eq("id", id).select("id,status"));
    }
    if (error) return { ok: false, error: receiptTableError(error.message) };
    if (!data?.length || data[0].status !== status) {
      return { ok: false, error: "Status tanda terima belum tersimpan di database. Muat ulang lalu coba lagi." };
    }
    const next = { ...dbRef.current, receipts: dbRef.current.receipts.map((r) => r.id === id ? { ...r, status, status_history } : r) };
    dbRef.current = next; setDb(next); saveDataCache(userIdRef.current || user?.id || "", next);
    notifyTelegram("receipt", current?.share_token);
    const sync = await syncWorkForReceipt(current, status);
    await reload();
    return sync;
  };

  const updateReceiptEstimate: Store["updateReceiptEstimate"] = async (id, input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const current = dbRef.current.receipts.find((r) => r.id === id);
    if (!current) return { ok: false, error: "Tanda terima tidak ditemukan." };
    const own = guardOwn(current.created_by, "Tanda terima"); if (own) return own;
    const reason = input.reason.trim();
    if (!reason) return { ok: false, error: "Alasan wajib diisi, contoh: menunggu sparepart. Perubahan estimasi harus ada alasannya." };
    if (input.estimated_done && !/^\d{4}-\d{2}-\d{2}$/.test(input.estimated_done)) {
      return { ok: false, error: "Tanggal estimasi baru tidak valid." };
    }
    const from = current.estimated_done || null;
    const to = input.estimated_done || null;
    const note = input.note?.trim() || null;
    const estimate_history = [
      ...normalizeEstimateHistory(current.estimate_history),
      { from, to, reason, note, at: new Date().toISOString() },
    ];
    if (isDemo) {
      persistDemo({ ...dbRef.current, receipts: dbRef.current.receipts.map((r) => (r.id === id ? { ...r, estimated_done: to, estimate_history } : r)) });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("receipts").update({ estimated_done: to, estimate_history }).eq("id", id);
    if (error) {
      // Tanpa kolom riwayat, perubahan TIDAK disimpan: jejak itu wajib,
      // bukan asal ubah. Minta SQL dijalankan dulu.
      if (/estimate_history/.test(error.message)) {
        return { ok: false, error: "Kolom riwayat estimasi belum ada di database, perubahan belum disimpan. Jalankan SQL supabase/tanda-terima-estimasi.sql di Supabase SQL Editor, lalu coba lagi." };
      }
      return { ok: false, error: receiptTableError(error.message) };
    }
    await reload();
    notifyTelegram("receipt", current.share_token);
    return { ok: true };
  };

  const setReceiptShare: Store["setReceiptShare"] = async (id, enabled, regenerate) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("receipt", id); if (own) return own;
    const patch: Partial<Receipt> = { share_enabled: enabled };
    if (regenerate) patch.share_token = randomToken();
    if (isDemo) {
      persistDemo({ ...dbRef.current, receipts: dbRef.current.receipts.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("receipts").update(patch).eq("id", id);
    if (error) return { ok: false, error: receiptTableError(error.message) };
    await reload();
    return { ok: true };
  };

  const saveSettings: Store["saveSettings"] = async (patch) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const adminOnly = guardAdmin("Pengaturan"); if (adminOnly) return adminOnly;
    const next = { ...dbRef.current.settings, ...patch };
    if (isDemo) { persistDemo({ ...dbRef.current, settings: next }); return { ok: true }; }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const rows = Object.entries(patch).map(([key, value]) => ({ key, value }));
    const { error } = await sb.from("app_settings").upsert(rows, { onConflict: "key" });
    if (error) return { ok: false, error: error.message };
    await reload();
    return { ok: true };
  };

  /**
   * Pengaturan akun sendiri — hanya akun sendiri. Nama disimpan lewat RPC
   * update_own_profile_name (security definer, hanya baris
   * auth.uid() dan hanya kolom nama) agar teknisi tidak bisa
   * mengubah peran/status/email dirinya atau profil orang lain.
   * Kata sandi: kata sandi lama diverifikasi dengan login ulang,
   * baru diganti lewat Supabase Auth (akun sendiri).
   */
  const updateOwnProfile: Store["updateOwnProfile"] = async (name) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const me = userRef.current;
    if (!me) return { ok: false, error: "Sesi berakhir. Masuk lagi." };
    const clean = name.trim();
    if (!clean) return { ok: false, error: "Nama wajib diisi." };
    if (isDemo) {
      const users = loadDemoUsers().map((u) => (u.id === me.id ? { ...u, name: clean } : u));
      try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch { /* abaikan */ }
      persistDemo({ ...dbRef.current, profiles: users.map(({ password: _p, ...p }) => p) });
      setUser({ ...me, name: clean });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.rpc("update_own_profile_name", { p_name: clean });
    if (error) {
      if (/update_own_profile_name|function|schema cache|PGRST202|42883/i.test(error.message)) {
        return { ok: false, error: "Fitur ganti nama user belum aktif di database. Minta admin menjalankan SQL supabase/teknisi-pelanggan-profil.sql di Supabase SQL Editor, lalu coba lagi." };
      }
      return { ok: false, error: error.message };
    }
    setUser({ ...me, name: clean });
    await reload();
    return { ok: true };
  };

  const changeOwnPassword: Store["changeOwnPassword"] = async (oldPassword, newPassword) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const me = userRef.current;
    if (!me) return { ok: false, error: "Sesi berakhir. Masuk lagi." };
    if (!oldPassword) return { ok: false, error: "Kata sandi lama wajib diisi." };
    if (newPassword.length < 6) return { ok: false, error: "Kata sandi baru minimal 6 karakter." };
    if (newPassword === oldPassword) return { ok: false, error: "Kata sandi baru harus berbeda dari kata sandi lama." };
    if (isDemo) {
      const users = loadDemoUsers();
      const found = users.find((u) => u.id === me.id);
      if (!found || found.password !== oldPassword) return { ok: false, error: "Kata sandi lama salah." };
      const next = users.map((u) => (u.id === me.id ? { ...u, password: newPassword } : u));
      try { localStorage.setItem(USERS_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    // Verifikasi kata sandi lama akun sendiri dulu.
    const { data, error: verifyError } = await sb.auth.signInWithPassword({ email: me.email, password: oldPassword });
    if (verifyError || !data.user || data.user.id !== me.id) {
      return { ok: false, error: "Kata sandi lama salah." };
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };


  // --- Catatan Masalah & Hasil + Laporan Hasil (2 Jan 2027) ---
  const WORK_PHOTO_BUCKET = "work-photos";
  const catatanTableError = (message: string): string =>
    /work_problems|work_problem_photos|work_reports|relation|schema cache|PGRST205|42P01|does not exist|not find the table/i.test(message)
      ? CATATAN_SQL_MESSAGE
      : message;

  const saveWorkProblem: Store["saveWorkProblem"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("work", input.work_record_id); if (own) return own;
    const existing = input.id
      ? (dbRef.current.workProblems || []).find((x) => x.id === input.id) : undefined;
    if (input.id && !existing) return { ok: false, error: "Case masalah tidak ditemukan. Muat ulang halaman lalu coba lagi." };
    const status = input.status || existing?.status || "terbuka";
    const invalid = validateProblem({
      problem_found: input.problem_found,
      action_taken: input.action_taken !== undefined ? input.action_taken : existing?.action_taken,
      result: input.result !== undefined ? input.result : existing?.result,
      status,
    });
    if (invalid) return { ok: false, error: invalid };
    const siblings = problemsForWork(dbRef.current.workProblems, input.work_record_id);
    const row: WorkProblem = {
      id: existing?.id || uid(),
      work_record_id: input.work_record_id,
      complaint: input.complaint !== undefined ? (input.complaint?.trim() || null) : existing?.complaint ?? null,
      problem_found: input.problem_found.trim(),
      cause: input.cause !== undefined ? (input.cause?.trim() || null) : existing?.cause ?? null,
      action_taken: input.action_taken !== undefined ? (input.action_taken?.trim() || null) : existing?.action_taken ?? null,
      parts: input.parts !== undefined ? (input.parts?.trim() || null) : existing?.parts ?? null,
      result: input.result !== undefined ? (input.result?.trim() || null) : existing?.result ?? null,
      recommendation: input.recommendation !== undefined ? (input.recommendation?.trim() || null) : existing?.recommendation ?? null,
      status,
      internal_note: input.internal_note !== undefined ? (input.internal_note?.trim() || null) : existing?.internal_note ?? null,
      sort_order: existing?.sort_order ?? (siblings.length ? Math.max(...siblings.map((x) => x.sort_order)) + 10 : 10),
      created_by: existing?.created_by || user?.id || null,
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (isDemo) {
      persistDemo({ ...dbRef.current, workProblems: replaceById(dbRef.current.workProblems || [], row) });
    } else {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
      const { error } = await sb.from("work_problems").upsert(row);
      if (error) return { ok: false, error: catatanTableError(error.message) };
      await reload();
    }
    logAudit("catatan-masalah", row.id, existing ? "ubah" : "buat",
      `${existing ? "Mengubah" : "Menambah"} case masalah (${status}): ${row.problem_found}`);
    return { ok: true, id: row.id };
  };

  const deleteWorkProblem: Store["deleteWorkProblem"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const existing = (dbRef.current.workProblems || []).find((x) => x.id === id);
    if (!existing) return { ok: false, error: "Case masalah tidak ditemukan." };
    const own = guardDocument("work", existing.work_record_id); if (own) return own;
    const photos = (dbRef.current.workProblemPhotos || []).filter((x) => x.problem_id === id);
    if (isDemo) {
      persistDemo({
        ...dbRef.current,
        workProblems: (dbRef.current.workProblems || []).filter((x) => x.id !== id),
        workProblemPhotos: (dbRef.current.workProblemPhotos || []).filter((x) => x.problem_id !== id),
      });
    } else {
      const sb = getSupabase();
      if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
      if (photos.length) {
        await sb.storage.from(WORK_PHOTO_BUCKET).remove(photos.map((x) => x.storage_path));
      }
      const { data, error } = await sb.from("work_problems").delete().eq("id", id).select("id");
      if (error) return { ok: false, error: catatanTableError(error.message) };
      if (!data?.length) return { ok: false, error: "Case tidak bisa dihapus (bukan buatanmu). Muat ulang halaman lalu coba lagi." };
      await reload();
    }
    logAudit("catatan-masalah", id, "hapus", `Menghapus case masalah: ${existing.problem_found}`);
    return { ok: true };
  };

  const addWorkProblemPhoto: Store["addWorkProblemPhoto"] = async (input) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("work", input.work_record_id); if (own) return own;
    if (!input.file.type.startsWith("image/")) {
      return { ok: false, error: "Berkas harus gambar (JPG/PNG/WebP). Pilih foto lain lalu coba lagi." };
    }
    if (input.file.size > 20 * 1024 * 1024) {
      return { ok: false, error: "Foto terlalu besar (maks 20 MB sebelum kompres). Perkecil foto lalu unggah lagi." };
    }
    let compressed: File;
    try {
      compressed = await compressImageFile(input.file, IMAGE_PRESETS.workPhoto, input.file.name || "foto-masalah");
    } catch {
      return { ok: false, error: "Foto gagal dikompres di browser. Coba foto JPG/PNG lain." };
    }
    const photoId = uid();
    const ext = compressed.type === "image/png" ? "png" : "jpg";
    const storagePath = `${input.work_record_id}/${input.problem_id}/${photoId}.${ext}`;
    const row: WorkProblemPhoto = {
      id: photoId, problem_id: input.problem_id, work_record_id: input.work_record_id,
      kind: input.kind, caption: input.caption.trim() || null, visibility: input.visibility,
      storage_path: storagePath, file_name: input.file.name || null,
      created_by: user?.id || null, created_at: new Date().toISOString(),
    };
    if (isDemo) {
      const dataUrl = await readFileAsDataUrl(compressed);
      persistDemo({
        ...dbRef.current,
        workProblemPhotos: [...(dbRef.current.workProblemPhotos || []), { ...row, storage_path: dataUrl }],
      });
      return { ok: true, id: photoId };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const up = await sb.storage.from(WORK_PHOTO_BUCKET)
      .upload(storagePath, compressed, { contentType: compressed.type, upsert: false });
    if (up.error) {
      return { ok: false, error: /bucket|not found/i.test(up.error.message) ? CATATAN_SQL_MESSAGE : `Foto gagal diunggah ke storage privat: ${up.error.message}` };
    }
    const { error } = await sb.from("work_problem_photos").insert(row);
    if (error) {
      await sb.storage.from(WORK_PHOTO_BUCKET).remove([storagePath]);
      return { ok: false, error: catatanTableError(error.message) };
    }
    await reload();
    logAudit("catatan-masalah", input.problem_id, "foto-tambah",
      `Menambah foto ${input.kind} (${input.visibility === "report" ? "Tampil Report" : "Internal"})`);
    return { ok: true, id: photoId };
  };

  const updateWorkProblemPhoto: Store["updateWorkProblemPhoto"] = async (id, patch) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const existing = (dbRef.current.workProblemPhotos || []).find((x) => x.id === id);
    if (!existing) return { ok: false, error: "Foto tidak ditemukan." };
    const own = guardDocument("work", existing.work_record_id); if (own) return own;
    const clean = {
      ...(patch.kind ? { kind: patch.kind } : {}),
      ...(patch.visibility ? { visibility: patch.visibility } : {}),
      ...(patch.caption !== undefined ? { caption: patch.caption?.trim() || null } : {}),
    };
    if (isDemo) {
      persistDemo({
        ...dbRef.current,
        workProblemPhotos: (dbRef.current.workProblemPhotos || []).map((x) => x.id === id ? { ...x, ...clean } : x),
      });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("work_problem_photos").update(clean).eq("id", id);
    if (error) return { ok: false, error: catatanTableError(error.message) };
    await reload();
    logAudit("catatan-masalah", existing.problem_id, "foto-ubah",
      `Mengubah foto ${existing.kind}: ${JSON.stringify(clean)}`);
    return { ok: true };
  };

  const deleteWorkProblemPhoto: Store["deleteWorkProblemPhoto"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const existing = (dbRef.current.workProblemPhotos || []).find((x) => x.id === id);
    if (!existing) return { ok: false, error: "Foto tidak ditemukan." };
    const own = guardDocument("work", existing.work_record_id); if (own) return own;
    if (isDemo) {
      persistDemo({
        ...dbRef.current,
        workProblemPhotos: (dbRef.current.workProblemPhotos || []).filter((x) => x.id !== id),
      });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.from("work_problem_photos").delete().eq("id", id).select("id");
    if (error) return { ok: false, error: catatanTableError(error.message) };
    if (!data?.length) return { ok: false, error: "Foto tidak bisa dihapus (bukan buatanmu). Muat ulang halaman lalu coba lagi." };
    await sb.storage.from(WORK_PHOTO_BUCKET).remove([existing.storage_path]);
    await reload();
    logAudit("catatan-masalah", existing.problem_id, "foto-hapus", `Menghapus foto ${existing.kind}`);
    return { ok: true };
  };

  const getWorkPhotoUrl: Store["getWorkPhotoUrl"] = async (photo) => {
    if (photo.storage_path?.startsWith("data:")) return { ok: true, url: photo.storage_path };
    if (!photo.storage_path) return { ok: false, error: "Foto belum tersedia (cache lama). Muat ulang halaman." };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.storage.from(WORK_PHOTO_BUCKET)
      .createSignedUrl(photo.storage_path, 3600);
    if (error || !data?.signedUrl) {
      return { ok: false, error: `Tautan foto privat gagal dibuat: ${error?.message || "kesalahan storage"}. ${CATATAN_SQL_MESSAGE}` };
    }
    return { ok: true, url: data.signedUrl };
  };

  const createWorkReport: Store["createWorkReport"] = async (workId) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const own = guardDocument("work", workId); if (own) return own;
    const work = dbRef.current.work.find((w) => w.id === workId);
    if (!work) return { ok: false, error: "Kartu pekerjaan tidak ditemukan." };
    const flow = effectiveFlow(work);
    if (work.status !== "selesai" && flow !== "selesai" && flow !== "invoice_dibuat") {
      return { ok: false, error: "Laporan Hasil dibuat sesudah pekerjaan Selesai. Selesaikan kartu dulu, lalu buat laporan." };
    }
    const problems = problemsForWork(dbRef.current.workProblems, workId);
    if (!problems.length) {
      return { ok: false, error: "Belum ada Catatan Masalah & Hasil di kartu ini. Isi minimal satu case (masalah, tindakan, hasil) dulu, lalu buat laporan." };
    }
    const open = problems.filter((x) => x.status !== "selesai");
    if (open.length) {
      return { ok: false, error: `Masih ada ${open.length} masalah Terbuka/Menunggu (${open[0].problem_found}). Selesaikan semua case dulu agar laporan final tidak berubah-ubah.` };
    }
    const client = dbRef.current.clients.find((c) => c.id === work.client_id) || null;
    const schedule = dbRef.current.schedules
      .filter((x) => x.work_record_id === workId && x.location)
      .sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date))[0];
    const snapshot = buildReportSnapshot({
      work, client, problems,
      photos: dbRef.current.workProblemPhotos || [],
      technicianName: user?.name || "Teknisi GTG COMPUTER",
      location: schedule?.location || null,
    });
    if (isDemo) {
      const report: WorkReport = {
        id: uid(), no: Math.max(0, ...(dbRef.current.workReports || []).map((r) => r.no)) + 1,
        work_record_id: workId, client_id: work.client_id, issue_date: todayISO(),
        snapshot, share_token: randomToken(), share_enabled: true, sign_pin: randomPin(),
        pin_attempts: 0, pin_locked_until: null,
        created_by: user?.id || null, created_at: new Date().toISOString(),
      };
      persistDemo({ ...dbRef.current, workReports: [report, ...(dbRef.current.workReports || [])] });
      logAudit("laporan-hasil", report.id, "buat", `Membuat Laporan Hasil untuk kartu ${work.description}`);
      return { ok: true, id: report.id };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.from("work_reports").insert({
      work_record_id: workId, client_id: work.client_id, issue_date: todayISO(),
      snapshot, share_token: randomToken(), share_enabled: true, sign_pin: randomPin(),
      created_by: user?.id || null,
    }).select().single();
    if (error || !data) return { ok: false, error: catatanTableError(error?.message || "Gagal membuat laporan hasil.") };
    await reload();
    logAudit("laporan-hasil", data.id as string, "buat", `Membuat Laporan Hasil untuk kartu ${work.description}`);
    return { ok: true, id: data.id as string };
  };

  const setWorkReportShare: Store["setWorkReportShare"] = async (id, enabled, regenerate) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const existing = (dbRef.current.workReports || []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Laporan hasil tidak ditemukan." };
    if (existing.work_record_id) { const own = guardDocument("work", existing.work_record_id); if (own) return own; }
    const patch: Partial<WorkReport> = { share_enabled: enabled };
    if (regenerate) patch.share_token = randomToken();
    if (isDemo) {
      persistDemo({
        ...dbRef.current,
        workReports: (dbRef.current.workReports || []).map((r) => r.id === id ? { ...r, ...patch } : r),
      });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("work_reports").update(patch).eq("id", id);
    if (error) return { ok: false, error: catatanTableError(error.message) };
    await reload();
    logAudit("laporan-hasil", id, regenerate ? "tautan-baru" : enabled ? "tautan-aktif" : "tautan-nonaktif",
      `Tautan Laporan Hasil ${regenerate ? "diganti baru" : enabled ? "diaktifkan" : "dinonaktifkan"}`);
    return { ok: true };
  };

  const resetWorkReportPin: Store["resetWorkReportPin"] = async (id) => {
    const blocked = guardWrite(); if (blocked) return blocked;
    const existing = (dbRef.current.workReports || []).find((r) => r.id === id);
    if (!existing) return { ok: false, error: "Laporan hasil tidak ditemukan." };
    if (existing.work_record_id) { const own = guardDocument("work", existing.work_record_id); if (own) return own; }
    const pin = randomPin();
    const patch = { sign_pin: pin, pin_attempts: 0, pin_locked_until: null };
    if (isDemo) {
      persistDemo({
        ...dbRef.current,
        workReports: (dbRef.current.workReports || []).map((r) => r.id === id ? { ...r, ...patch } : r),
      });
      return { ok: true, pin };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("work_reports").update(patch).eq("id", id);
    if (error) return { ok: false, error: catatanTableError(error.message) };
    await reload();
    logAudit("laporan-hasil", id, "pin-baru", "PIN Laporan Hasil diganti baru");
    return { ok: true, pin };
  };

  const demoCreateUser: Store["demoCreateUser"] = async (name, email, password, role) => {
    const adminOnly = guardAdmin("Pengguna"); if (adminOnly) return adminOnly;
    const users = loadDemoUsers();
    const clean = email.trim().toLowerCase();
    if (users.some((u) => u.email === clean)) return { ok: false, error: "Email sudah terdaftar." };
    if (password.length < 6) return { ok: false, error: "Kata sandi minimal 6 karakter." };
    const created: DemoUser = { id: uid(), name: name.trim(), email: clean, role, is_active: true, approval_status: "aktif", created_at: new Date().toISOString(), password };
    const next = [...users, created];
    try { localStorage.setItem(USERS_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
    persistDemo({ ...dbRef.current, profiles: next.map(({ password: _p, ...p }) => p) });
    return { ok: true };
  };

  const demoUpdateUser: Store["demoUpdateUser"] = async (id, patch) => {
    const adminOnly = guardAdmin("Pengguna"); if (adminOnly) return adminOnly;
    const users = loadDemoUsers().map((u) => {
      if (u.id !== id) return u;
      const merged = { ...u, ...patch, password: patch.password || u.password };
      // approval_status dan is_active selalu sinkron.
      if (patch.approval_status) merged.is_active = patch.approval_status === "aktif";
      else if (typeof patch.is_active === "boolean") merged.approval_status = patch.is_active ? "aktif" : "nonaktif";
      return merged;
    });
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch { /* abaikan */ }
    persistDemo({ ...dbRef.current, profiles: users.map(({ password: _p, ...p }) => p) });
    if (user?.id === id) {
      const me = users.find((u) => u.id === id);
      if (me) { const { password: _p, ...profile } = me; setUser(profile); }
    }
    return { ok: true };
  };

  const demoDeleteUser: Store["demoDeleteUser"] = async (id) => {
    const adminOnly = guardAdmin("Pengguna"); if (adminOnly) return adminOnly;
    if (user?.id === id) return { ok: false, error: "Tidak bisa menghapus akun sendiri." };
    const next = loadDemoUsers().filter((u) => u.id !== id);
    try { localStorage.setItem(USERS_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
    persistDemo({ ...dbRef.current, profiles: next.map(({ password: _p, ...p }) => p) });
    return { ok: true };
  };

  const refreshProfiles = useCallback(async () => { await reload(); }, [reload]);

  const value = useMemo<Store>(() => ({
    ready, isDemo, user, pendingUser, recheckApproval,
    // Mode demo: db internal utuh (agar data contoh tidak hilang
    // saat teknisi menyimpan), yang tampil tetap tersaring miliknya.
    db: isDemo ? scopeOwnData(db, user) : db, schedulesError, auditError, kasSqlMissing, stageError, catatanError, productMasterError, serviceMasterError, salutationMasterError, rabsError, receiptsError, modalSqlMissing, stockError, adjustStock, login, register, logout, reload,
    saveClient, deleteClient, bulkSetClientSharing, saveClientSalutationMaster, deleteClientSalutationMaster, moveClientSalutationMaster, saveProduct, deleteProduct, saveProductMaster, deleteProductMaster, moveProductMaster, reorderProductMaster, saveServiceMaster, deleteServiceMaster, moveServiceMaster, reorderServiceMaster, saveWork, deleteWork, deleteWorkPermanent, setWorkStatus, setWorkFlow, editWorkStageHistory, editWorkStageEvent, createInvoice, updateInvoice, addPayment, setPaymentProof, getPaymentProofUrl, updatePayment, voidPayment, addUnallocatedPayment, allocatePayment, verifyPayment, refundPayment,
    setInvoiceStatus, completeInvoiceHistory, deleteInvoice, setShare, resetSignPin, saveService, deleteService, saveSchedule, setScheduleStatus, deleteSchedule, completeSchedule, saveSettings, saveRab, deleteRab, setRabStatus, setRabShare, convertRabToInvoice, saveReceipt, deleteReceipt, setReceiptStatus, updateReceiptEstimate, setReceiptShare,
    saveWorkProblem, deleteWorkProblem, addWorkProblemPhoto, updateWorkProblemPhoto, deleteWorkProblemPhoto, getWorkPhotoUrl, createWorkReport, setWorkReportShare, resetWorkReportPin,
    updateOwnProfile, changeOwnPassword,
    demoCreateUser, demoUpdateUser, demoDeleteUser, refreshProfiles,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ready, isDemo, user, pendingUser, db, schedulesError, productMasterError, serviceMasterError, salutationMasterError, rabsError, receiptsError, modalSqlMissing, stockError, kasSqlMissing, stageError, catatanError]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore harus dipakai di dalam <StoreProvider>.");
  return ctx;
}

export function invoiceSummary(db: DB, inv: Invoice) {
  const items = sortDocumentItems(db.items.filter((i) => i.invoice_id === inv.id));
  const payments = db.payments.filter((p) => p.invoice_id === inv.id);
  const total = invoiceTotal(inv, items);
  const paid = paidTotal(payments);
  return { items, payments, total, paid, remaining: Math.max(total - paid, 0), status: deriveStatus(inv, items, payments) };
}

export function rabSummary(db: DB, rab: RabDocument) {
  const items = sortDocumentItems(db.rabItems.filter((i) => i.rab_id === rab.id));
  const subtotal = items.reduce((sum, i) => sum + Math.round(i.volume * i.unit_price), 0);
  const afterDiscount = Math.max(subtotal - rab.discount, 0);
  const tax = Math.round((afterDiscount * rab.tax_percent) / 100);
  const total = afterDiscount + tax;
  const dp = Math.min(Math.max(rab.dp_amount, 0), total);
  return { items, subtotal, tax, total, dp, remaining: total - dp };
}
