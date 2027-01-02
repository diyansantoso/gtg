export type Role = "admin" | "teknisi";
export type WorkStatus = "menunggu" | "proses" | "selesai" | "batal";
export const WORK_STATUS_OPTIONS: Array<{ value: WorkStatus; label: string }> = [
  { value: "menunggu", label: "Menunggu" },
  { value: "proses", label: "Proses" },
  { value: "selesai", label: "Selesai" },
  { value: "batal", label: "Batal" },
];
/** Urutan tampil: yang masih harus dikerjakan di atas. */
export const WORK_STATUS_ORDER: Record<WorkStatus, number> = { proses: 0, menunggu: 1, selesai: 2, batal: 3 };
/**
 * Status alur workflow jadwal-pekerjaan (satu kartu pekerjaan):
 * booking -> survey/RAB -> menunggu persetujuan RAB -> RAB disetujui
 * -> terjadwal keluar -> berangkat -> dikerjakan di lokasi ->
 * selesai di lokasi ATAU barang dibawa workshop -> siap diantar ->
 * jadwal antar kembali -> selesai -> invoice dibuat.
 * Selama menunggu_persetujuan_rab, pekerjaan BELUM dijadwalkan keluar.
 * Kolom flow_status opsional sebelum SQL workflow-jadwal-pekerjaan;
 * undefined/null = data lama, diturunkan dari status papan.
 */
export type WorkFlowStatus =
  | "booking" | "survey" | "rab_dibuat" | "menunggu_persetujuan_rab"
  | "rab_disetujui" | "terjadwal" | "berangkat" | "dikerjakan_lokasi"
  | "barang_workshop" | "menunggu_sparepart" | "siap_diantar" | "kunjungan_lagi" | "ditunda"
  | "pelanggan_datang" | "dikerjakan_workshop" | "siap_diambil" | "diambil_pelanggan"
  | "selesai" | "invoice_dibuat";
export const WORK_FLOW_OPTIONS: Array<{ value: WorkFlowStatus; label: string }> = [
  { value: "booking", label: "Booking Masuk" },
  { value: "survey", label: "Survey" },
  { value: "rab_dibuat", label: "RAB Dibuat" },
  { value: "menunggu_persetujuan_rab", label: "Menunggu Persetujuan RAB" },
  { value: "rab_disetujui", label: "RAB Disetujui" },
  { value: "terjadwal", label: "Terjadwal Keluar" },
  { value: "berangkat", label: "Berangkat" },
  { value: "dikerjakan_lokasi", label: "Dikerjakan di Lokasi" },
  { value: "barang_workshop", label: "Barang di Workshop" },
  { value: "menunggu_sparepart", label: "Menunggu Sparepart" },
  { value: "siap_diantar", label: "Siap Diantar" },
  { value: "pelanggan_datang", label: "Pelanggan Datang" },
  { value: "dikerjakan_workshop", label: "Dikerjakan di Workshop" },
  { value: "siap_diambil", label: "Siap Diambil" },
  { value: "diambil_pelanggan", label: "Diambil Pelanggan" },
  { value: "kunjungan_lagi", label: "Kunjungan Lagi" },
  { value: "ditunda", label: "Ditunda" },
  { value: "selesai", label: "Selesai" },
  { value: "invoice_dibuat", label: "Invoice Dibuat" },
];
export const WORK_FLOW_LABEL: Record<string, string> = Object.fromEntries(
  WORK_FLOW_OPTIONS.map((o) => [o.value, o.label]));
/**
 * Tahap yang waktunya dicatat otomatis untuk analisa durasi
 * (Tahap I). Sebagian sama dengan status alur kartu, sebagian
 * kejadian di dokumen terhubung (RAB, jadwal antar, invoice,
 * pembayaran). Diyan tidak mengisi apa pun: store mencatatnya
 * sendiri setiap transisi terjadi.
 */
export type WorkStageKey =
  | "booking" | "survey" | "rab_dibuat" | "menunggu_persetujuan_rab"
  | "rab_disetujui" | "terjadwal" | "berangkat" | "dikerjakan_lokasi"
  | "selesai_lokasi" | "barang_workshop" | "menunggu_sparepart"
  | "sparepart_datang" | "siap_diantar" | "antar_kembali"
  | "pelanggan_datang" | "dikerjakan_workshop" | "siap_diambil" | "diambil_pelanggan"
  | "kunjungan_lagi" | "ditunda" | "selesai" | "invoice_dibuat"
  | "pembayaran_pertama" | "belum_lunas" | "lunas";
/** Satu catatan waktu tahap pekerjaan (tabel work_stage_events). */
export interface WorkStageEvent {
  id: string;
  work_record_id: string;
  stage: WorkStageKey;
  /** Kapan tahap itu terjadi (bukan kapan barisnya ditulis). */
  occurred_at: string;
  /** Jalur pencatatnya: otomatis/jadwal/rab/invoice/pembayaran/kas/
   * tanda_terima/edit/dicatat_belakangan. */
  source: string;
  /** True = riwayat dilengkapi belakangan (Lengkapi Riwayat);
   * bawaan tidak ikut rata-rata analisa durasi. */
  is_backfilled: boolean;
  /** Keterangan tahap dari edit per tahap admin; undefined sebelum SQL 16. */
  note?: string | null;
  created_by: string | null;
  created_at: string;
}
/**
 * Jenis Menunggu generik (workflow simple 2 Jan 2027). Status utama
 * kartu cukup "Menunggu", jenis ini menjadi substatusnya. Disimpan di
 * kolom waiting_*; flow kartu memakai ditunda (generik),
 * menunggu_sparepart, atau menunggu_persetujuan_rab yang sudah ada.
 */
export type WaitingKind =
  | "konfirmasi_owner" | "persetujuan_rab" | "sparepart"
  | "alat_tidak_dibawa" | "jadwal_ulang" | "pembayaran";
export const WAITING_KIND_OPTIONS: Array<{ value: WaitingKind; label: string }> = [
  { value: "konfirmasi_owner", label: "Konfirmasi Owner" },
  { value: "persetujuan_rab", label: "Persetujuan RAB" },
  { value: "sparepart", label: "Sparepart" },
  { value: "alat_tidak_dibawa", label: "Alat Tidak Dibawa" },
  { value: "jadwal_ulang", label: "Jadwal Ulang" },
  { value: "pembayaran", label: "Pembayaran" },
];
export const WAITING_KIND_LABEL: Record<string, string> = Object.fromEntries(
  WAITING_KIND_OPTIONS.map((o) => [o.value, o.label]));
export type SparepartOrderStatus = "belum_dipesan" | "sudah_dipesan" | "dalam_pengiriman";
export const SPAREPART_STATUS_OPTIONS: Array<{ value: SparepartOrderStatus; label: string }> = [
  { value: "belum_dipesan", label: "Belum Dipesan" },
  { value: "sudah_dipesan", label: "Sudah Dipesan" },
  { value: "dalam_pengiriman", label: "Dalam Pengiriman" },
];
export const SPAREPART_STATUS_LABEL: Record<string, string> = Object.fromEntries(
  SPAREPART_STATUS_OPTIONS.map((o) => [o.value, o.label]));
/** Status papan diturunkan dari status alur (satu kartu, dua tampilan). */
export function boardStatusFromFlow(flow: WorkFlowStatus): WorkStatus {
  if (flow === "selesai" || flow === "invoice_dibuat") return "selesai";
  if (flow === "booking" || flow === "survey" || flow === "rab_dibuat"
    || flow === "menunggu_persetujuan_rab" || flow === "rab_disetujui" || flow === "ditunda") return "menunggu";
  return "proses";
}
/** Status alur efektif kartu: kolom baru bila ada, else dari status papan lama. */
export function effectiveFlow(w: Pick<WorkRecord, "status" | "flow_status">): WorkFlowStatus {
  if (w.flow_status && WORK_FLOW_LABEL[w.flow_status]) return w.flow_status;
  return w.status === "selesai" ? "selesai" : w.status === "proses" ? "dikerjakan_lokasi" : "booking";
}
/** Jenis jadwal pada kartu pekerjaan yang sama. */
export type ScheduleKind = "keluar" | "antar_kembali" | "survey" | "kunjungan_lagi" | "datang_workshop";
export const SCHEDULE_KIND_OPTIONS: Array<{ value: ScheduleKind; label: string }> = [
  { value: "keluar", label: "Jadwal Keluar" },
  { value: "antar_kembali", label: "Antar Kembali" },
  { value: "survey", label: "Survey" },
  { value: "kunjungan_lagi", label: "Kunjungan Lagi" },
  { value: "datang_workshop", label: "Datang ke Workshop" },
];
export const SCHEDULE_KIND_LABEL: Record<string, string> = Object.fromEntries(
  SCHEDULE_KIND_OPTIONS.map((o) => [o.value, o.label]));
export type InvoiceStatus = "belum_lunas" | "dp" | "lunas" | "batal";
export type Paper = "A4" | "A5";
export type ScheduleStatus = "terjadwal" | "selesai" | "batal";
export type RabStatus = "draft" | "terkirim" | "disetujui" | "batal";
export type RabGroup = "perangkat" | "jasa" | "lain";
export type ReceiptStatus = "diterima" | "proses" | "siap_diambil" | "sudah_diambil";
export const RECEIPT_STATUS_OPTIONS: Array<{ value: ReceiptStatus; label: string }> = [
  { value: "diterima", label: "Diterima" },
  { value: "proses", label: "Proses" },
  { value: "siap_diambil", label: "Siap Diambil/Diantar" },
  { value: "sudah_diambil", label: "Sudah Diambil" },
];
/** Urutan alur perjalanan barang tanda terima. */
export const RECEIPT_STATUS_FLOW: ReceiptStatus[] = ["diterima", "proses", "siap_diambil", "sudah_diambil"];
/** Satu catatan waktu perubahan status tanda terima. */
export interface ReceiptStatusEvent { status: ReceiptStatus; at: string; }
/**
 * Satu catatan Update Estimasi & Berita tanda terima: estimasi lama
 * -> baru, alasan wajib, berita untuk pelanggan, dan waktunya.
 * from === to berarti berita saja tanpa mengubah estimasi.
 */
export interface ReceiptEstimateEvent {
  from: string | null; to: string | null;
  reason: string; note: string | null; at: string;
}
/** Pilihan alasan perubahan estimasi (teks bebas juga diperbolehkan). */
export const ESTIMATE_REASON_OPTIONS = [
  "Menunggu sparepart",
  "Sparepart dalam pengiriman",
  "Pemeriksaan lanjutan",
  "Menunggu persetujuan pelanggan",
  "Antrean pengerjaan",
  "Selesai lebih cepat",
  "Lainnya",
];
export const RAB_GROUP_OPTIONS: Array<{ value: RabGroup; label: string }> = [
  { value: "perangkat", label: "Perangkat" },
  { value: "jasa", label: "Jasa" },
  { value: "lain", label: "Lain-lain" },
];
export const RAB_GROUP_LABEL: Record<RabGroup, string> = {
  perangkat: "A. Perangkat", jasa: "B. Jasa", lain: "C. Lain-lain",
};

/**
 * Status persetujuan akun:
 * - "menunggu": baru daftar, BELUM boleh mengakses data usaha apa pun
 *   sampai admin mengaktifkan (ditegakkan RLS di database).
 * - "aktif": disetujui admin, boleh masuk dan memakai aplikasi.
 * - "nonaktif": dinonaktifkan admin, tidak boleh masuk.
 * Kolom ini ada setelah SQL keamanan dijalankan. FAIL-CLOSED:
 * bila kolom/status belum ada, akun dianggap MENUNGGU (bukan aktif),
 * supaya pendaftar baru tidak bisa masuk sebelum SQL dijalankan.
 * Admin menjalankan SQL sekali di Supabase untuk membuka gerbang.
 */
export type ApprovalStatus = "menunggu" | "aktif" | "nonaktif";
export interface Profile {
  id: string; name: string; email: string; role: Role; is_active: boolean; created_at: string;
  approval_status?: ApprovalStatus | string | null;
}
/** Status persetujuan efektif. Tanpa status eksplisit = menunggu. */
export function profileApprovalStatus(p: Pick<Profile, "approval_status" | "is_active">): ApprovalStatus {
  if (p.approval_status === "menunggu" || p.approval_status === "aktif" || p.approval_status === "nonaktif") {
    return p.approval_status;
  }
  return p.is_active === false ? "nonaktif" : "menunggu";
}
/** Hanya akun aktif EKSPLISIT yang boleh mengakses data usaha. */
export function isProfileApproved(p: Pick<Profile, "approval_status" | "is_active">): boolean {
  return p.approval_status === "aktif" && p.is_active === true;
}
/** Sapaan pelanggan: teks bebas dari master sapaan yang dikelola admin. */
export type ClientSalutation = string;
/** Master sapaan pelanggan yang dikelola admin. */
export interface ClientSalutationMaster { id: string; name: string; sort_order: number; is_active: boolean; created_by?: string | null; created_at: string; updated_at?: string; }
export interface Client { id: string; created_by?: string | null; /** Dibagikan ke semua teknisi (bawaan true). undefined = kolom belum ada (SQL berbagi belum dijalankan) -> dianggap dibagikan. */ shared_with_technicians?: boolean; /** Nama orang yang menandatangani (wajib). */ name: string; /** Nama perusahaan / tempat, opsional. undefined = kolom belum ada sebelum SQL dijalankan. */ company_name?: string | null; /** Sapaan WhatsApp/email/dokumen. undefined/null = kolom belum ada/data lama -> Bapak/Ibu. */ salutation?: ClientSalutation | string | null; whatsapp: string | null; /** Email pelanggan untuk kirim dokumen. undefined = kolom belum ada sebelum SQL pelanggan-email. */ email?: string | null; address: string | null; /** Catatan lama plaintext, hanya untuk ditampilkan + dimigrasikan ke Catatan Umum terenkripsi; jangan ditulis lagi. */ notes: string | null; is_active: boolean; created_at: string; }
/** Master kategori/satuan katalog (produk & jasa) yang dikelola admin. */
export interface CatalogMaster { id: string; name: string; sort_order: number; is_active: boolean; created_by?: string | null; created_at: string; updated_at?: string; }
export type ProductCategory = CatalogMaster;
export type ProductUnit = CatalogMaster;
export type ServiceCategory = CatalogMaster;
export type ServiceUnit = CatalogMaster;
export type CatalogMasterKind = "category" | "unit";
export type ProductMasterKind = CatalogMasterKind;
export type ServiceMasterKind = CatalogMasterKind;
export interface Product { id: string; created_by?: string | null; name: string; sku: string | null; category: string; sell_price: number; cost_price: number | null; unit: string; track_stock: boolean; stock: number; min_stock: number; description: string | null; warranty?: string | null; is_active: boolean; created_at: string; updated_at?: string; }
/** Satu riwayat pergerakan stok menu Persediaan (khusus admin). */
/** Satu baris audit log internal (khusus admin, tidak tampil pelanggan). */
export interface AuditLog {
  id: string; actor_id: string | null; actor_name: string; actor_role: string;
  entity: string; entity_id: string | null; action: string; summary: string;
  created_at: string;
}
export interface StockMovement {
  id: string; product_id: string | null; product_name: string;
  /** Positif = stok masuk, negatif = stok keluar. */
  delta: number; balance_after: number;
  reason: string; note: string | null;
  /** Modal terakhir per unit saat penyesuaian (opsional, internal). */
  cost_price: number | null;
  created_by: string | null; created_at: string;
}
export interface WorkRecord { id: string; work_date: string; client_id: string | null; job_type: string; description: string; device: string | null; status: WorkStatus; service_fee: number; parts_cost: number; total: number; payment_method: string | null; notes: string | null; created_by: string | null; created_at: string; updated_at?: string;
  /** Waktu mulai/selesai proses (kolom opsional sebelum SQL proses-kerja). */
  started_at?: string | null; completed_at?: string | null;
  /** Status alur workflow (kolom opsional sebelum SQL workflow-jadwal-pekerjaan). */
  flow_status?: WorkFlowStatus | null;
  /** RAB yang terhubung ke kartu pekerjaan ini (opsional sebelum SQL). */
  rab_id?: string | null;
  /** Kartu asal bila kartu ini komplain garansi (opsional sebelum SQL komplain-garansi). Riwayat asal tidak diubah. */
  origin_work_id?: string | null;
  /** Keluhan pelanggan pada komplain garansi. */
  complaint?: string | null;
  /** berlaku = invoice Rp0 garansi; luar_garansi = ada tambahan; perlu_cek = belum diputuskan. */
  warranty_status?: WarrantyClaimStatus | null;
  /** Garansi berlaku sampai tanggal ini (bila diketahui). */
  warranty_until?: string | null;
  /** Menunggu sparepart (opsional sebelum SQL alur-sparepart-tanda-terima). */
  sparepart_name?: string | null;
  sparepart_status?: SparepartOrderStatus | null;
  sparepart_eta?: string | null;
  estimated_done?: string | null;
  /** Menunggu generik (opsional sebelum SQL menunggu-generik):
   * jenis, pihak yang ditunggu, keterangan, alat/part, estimasi
   * follow-up, langkah berikutnya, sejak kapan menunggu. */
  waiting_kind?: WaitingKind | null;
  waiting_party?: string | null;
  waiting_note?: string | null;
  waiting_tool?: string | null;
  waiting_follow_up?: string | null;
  waiting_next_step?: string | null;
  waiting_since?: string | null;
  /** Terisi = kartu dibuat belakangan dari invoice (Lengkapi Riwayat,
   * opsional sebelum SQL lengkapi-riwayat-invoice; sebelum itu penanda
   * berlabel di notes). Analisa durasi tahap tidak menghitungnya
   * sebagai riwayat realtime. */
  backfilled_at?: string | null; }

/** Catatan Masalah & Hasil per case di kartu pekerjaan (2 Jan 2027).
 * Satu kartu boleh banyak case; tiap case statusnya sendiri.
 * internal_note TIDAK pernah tampil ke pelanggan/dokumen publik. */
export type WorkProblemStatus = "terbuka" | "menunggu" | "selesai";
export const WORK_PROBLEM_STATUS_OPTIONS: Array<{ value: WorkProblemStatus; label: string }> = [
  { value: "terbuka", label: "Terbuka" },
  { value: "menunggu", label: "Menunggu" },
  { value: "selesai", label: "Selesai" },
];
export const WORK_PROBLEM_STATUS_LABEL: Record<string, string> = Object.fromEntries(
  WORK_PROBLEM_STATUS_OPTIONS.map((o) => [o.value, o.label]));
export interface WorkProblem {
  id: string;
  work_record_id: string;
  /** Keluhan awal pelanggan. */
  complaint: string | null;
  /** Masalah yang benar-benar ditemukan teknisi (wajib). */
  problem_found: string;
  /** Penyebab bila diketahui. */
  cause: string | null;
  /** Tindakan dilakukan (wajib saat Menunggu/Selesai). */
  action_taken: string | null;
  /** Alat/part dibutuhkan atau diganti (harga tetap dari katalog). */
  parts: string | null;
  /** Hasil akhir terverifikasi (wajib saat Selesai). */
  result: string | null;
  recommendation: string | null;
  status: WorkProblemStatus;
  /** Catatan internal teknisi: tidak pernah ke pelanggan. */
  internal_note: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at?: string;
}
export type WorkProblemPhotoKind = "sebelum" | "proses" | "sesudah";
export const WORK_PHOTO_KIND_OPTIONS: Array<{ value: WorkProblemPhotoKind; label: string }> = [
  { value: "sebelum", label: "Foto Sebelum" },
  { value: "proses", label: "Foto Proses Kerja" },
  { value: "sesudah", label: "Foto Sesudah" },
];
export const WORK_PHOTO_KIND_LABEL: Record<string, string> = Object.fromEntries(
  WORK_PHOTO_KIND_OPTIONS.map((o) => [o.value, o.label]));
export type WorkPhotoVisibility = "report" | "internal";
export interface WorkProblemPhoto {
  id: string;
  problem_id: string;
  work_record_id: string;
  kind: WorkProblemPhotoKind;
  caption: string | null;
  /** report = boleh tampil laporan pelanggan; internal = tidak pernah. */
  visibility: WorkPhotoVisibility;
  /** Path di bucket privat work-photos (demo: data URL hasil kompres). */
  storage_path: string;
  file_name: string | null;
  created_by: string | null;
  created_at: string;
}
/** Isi laporan hasil yang dibekukan saat laporan dibuat (snapshot).
 * Dokumen terkirim tidak berubah diam-diam walau case diubah lagi.
 * Tanpa catatan internal, modal, dan catatan rahasia. */
export interface WorkReportSnapshot {
  client_name: string;
  client_company: string | null;
  client_address: string | null;
  client_whatsapp: string | null;
  location: string | null;
  work_description: string;
  device: string | null;
  job_type: string;
  work_date: string;
  technician_name: string;
  summary: string;
  process_steps: string[];
  cases: Array<{
    complaint: string | null; problem_found: string; cause: string | null;
    action_taken: string | null; parts: string | null; result: string | null;
    recommendation: string | null; status: WorkProblemStatus;
  }>;
  photos: Array<{ photo_id: string; kind: WorkProblemPhotoKind; caption: string | null; storage_path: string }>;
}
export interface WorkReport {
  id: string;
  no: number;
  work_record_id: string | null;
  client_id: string | null;
  issue_date: string;
  snapshot: WorkReportSnapshot;
  share_token: string;
  share_enabled: boolean;
  sign_pin?: string | null;
  pin_attempts?: number;
  pin_locked_until?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at?: string;
}

export type WarrantyClaimStatus = "berlaku" | "luar_garansi" | "perlu_cek";
export const WARRANTY_CLAIM_OPTIONS: Array<{ value: WarrantyClaimStatus; label: string }> = [
  { value: "berlaku", label: "Garansi Berlaku (Rp0)" },
  { value: "luar_garansi", label: "Luar Garansi (Ada Tambahan)" },
  { value: "perlu_cek", label: "Perlu Cek Dulu" },
];
export const WARRANTY_CLAIM_LABEL: Record<string, string> = Object.fromEntries(
  WARRANTY_CLAIM_OPTIONS.map((o) => [o.value, o.label]));
export interface Invoice { id: string; no: number; client_id: string | null; work_record_id: string | null; issue_date: string; due_date: string | null; discount: number; status: InvoiceStatus; share_token: string; share_enabled: boolean; notes: string | null; created_by: string | null; created_at: string; updated_at?: string;
  /** Tanda tangan elektronik pelanggan + PIN (kolom opsional: database
   * lama sebelum SQL tanda-tangan-pin dijalankan belum punya kolom ini). */
  sign_pin?: string | null; signed_name?: string | null; /** Perusahaan/tempat dibekukan saat tanda tangan. */ signed_company_name?: string | null; signed_at?: string | null;
  signature_data?: string | null; sign_ip?: string | null;
  sign_attempts?: number; sign_locked_until?: string | null; }
export interface InvoiceItem { id: string; invoice_id: string; product_id: string | null; description: string; detail: string | null; warranty?: string | null; qty: number; /** Satuan item (pcs/paket/titik/dll) mengikuti katalog Produk/Jasa. undefined/null/kosong = data lama sebelum SQL invoice-item-satuan -> tampil "unit". */ unit?: string | null; unit_price: number; subtotal: number; /** Modal/harga beli per unit transaksi ini (INTERNAL admin, tidak tampil ke pelanggan). null = belum diisi. undefined = sebelum SQL modal-item-invoice. */ cost_price?: number | null; /** Jenis item untuk laporan keuntungan. undefined/null = data lama, diturunkan dari product_id. */ item_kind?: "produk" | "jasa" | null; /** Urutan item dokumen (10,20,30,...). undefined/null = data lama sebelum SQL urutan item. */ sort_order?: number | null; created_at?: string; }
/** Jenis baris kas: uang masuk biasa, atau pengembalian (refund)
 * yang mengurangi kas dan membuka lagi sisa invoice. */
export type PaymentKind = "pembayaran" | "refund";
export interface Payment {
  id: string;
  /** Invoice tujuan. null = DP belum teralokasi (kolom baru Tahap C;
   * sebelum SQL kas-pembayaran invoice_id selalu terisi). */
  invoice_id: string | null;
  amount: number; method: string; paid_at: string; note: string | null;
  /** undefined = data lama sebelum SQL kas-pembayaran = pembayaran. */
  kind?: PaymentKind | null;
  /** Pelanggan pembayar (terutama DP tanpa invoice). */
  client_id?: string | null;
  /** Nama pembayar bebas bila pelanggan belum tercatat. */
  payer_name?: string | null;
  /** Baris pembayaran asal yang dikembalikan (khusus refund). */
  refund_of?: string | null;
  /** Alasan pengembalian (wajib, audit; khusus refund). */
  refund_reason?: string | null;
  /** Verifikasi admin: terisi = sudah diverifikasi. */
  verified_at?: string | null; verified_by?: string | null;
  /** Kapan DP ditempel ke invoice (audit alokasi). */
  allocated_at?: string | null; allocated_by?: string | null;
  /** Path berkas bukti di bucket privat "payment-proofs" (mode demo: data URL). Opsional. */
  proof_path?: string | null;
  /** Nama berkas bukti asli saat diunggah. */
  proof_name?: string | null;
  /** Pembayaran dibatalkan admin (void): baris tetap ada untuk audit,
   * tidak dihitung sebagai uang masuk/sisa/status. undefined = sebelum
   * SQL pembayaran-nyata dijalankan. */
  voided_at?: string | null; void_reason?: string | null; voided_by?: string | null;
  /** Koreksi terakhir admin beserta alasannya (audit). */
  corrected_at?: string | null; correction_reason?: string | null; corrected_by?: string | null;
  created_by: string | null; created_at: string;
}
export interface Service { id: string; created_by?: string | null; name: string; price: number; description: string | null; warranty?: string | null; category: string; unit: string; is_active: boolean; sort_order: number; }
export interface Schedule {
  id: string; client_id: string | null; title: string; description: string | null;
  scheduled_date: string; start_time: string | null; duration_minutes: number | null;
  location: string | null; status: ScheduleStatus; work_record_id: string | null;
  /** Jenis jadwal (kolom opsional sebelum SQL workflow-jadwal-pekerjaan). */
  kind?: ScheduleKind | null;
  /** Pelanggan umum: nama panggilan (kolom resmi, opsional sebelum
   *  SQL pelanggan-umum-jadwal; sebelum itu data berlabel di catatan). */
  guest_name?: string | null;
  /** Pelanggan umum: nomor WA (mengikuti konvensi clients.whatsapp). */
  guest_whatsapp?: string | null;
  /** Terisi = jadwal dibuat belakangan dari invoice (Lengkapi
   * Riwayat, opsional sebelum SQL lengkapi-riwayat-invoice; sebelum
   * itu penanda berlabel di description). */
  backfilled_at?: string | null;
  created_by: string | null; created_at: string; updated_at?: string;
}
/** Dokumen Rencana Anggaran Biaya (penawaran, bukan tagihan). */
export interface RabDocument {
  id: string; no: number; client_id: string | null; title: string;
  issue_date: string; valid_until: string | null;
  discount: number; tax_percent: number; dp_amount: number; status: RabStatus;
  share_token: string; share_enabled: boolean; notes: string | null;
  invoice_id: string | null; created_by: string | null;
  /** Kartu pekerjaan asal RAB ini (kolom opsional sebelum SQL workflow). */
  work_record_id?: string | null;
  created_at: string; updated_at?: string;
  /** Tanda tangan elektronik pelanggan + PIN (lihat Invoice). */
  sign_pin?: string | null; signed_name?: string | null; /** Perusahaan/tempat dibekukan saat tanda tangan. */ signed_company_name?: string | null; signed_at?: string | null;
  signature_data?: string | null; sign_ip?: string | null;
  sign_attempts?: number; sign_locked_until?: string | null;
}
/** Tanda terima barang titipan pelanggan (laptop/printer/dll). */
export interface Receipt {
  id: string; no: number; client_id: string | null;
  item_name: string; accessories: string | null; condition: string | null;
  complaint: string | null; purpose: string | null;
  received_date: string; estimated_done: string | null;
  /** Foto barang opsional (data URL hasil kompres di browser). */
  photo_data?: string | null;
  status: ReceiptStatus;
  /** Riwayat waktu tiap perubahan status (kolom opsional sebelum SQL alur). */
  status_history?: ReceiptStatusEvent[] | null;
  /** Riwayat Update Estimasi & Berita (kolom opsional sebelum SQL estimasi). */
  estimate_history?: ReceiptEstimateEvent[] | null;
  share_token: string; share_enabled: boolean; notes: string | null;
  /** Kartu pekerjaan terhubung (opsional sebelum SQL alur-sparepart-tanda-terima). */
  work_record_id?: string | null;
  created_by: string | null; created_at: string; updated_at?: string;
  /** Tanda tangan elektronik penyerah + PIN (lihat Invoice). */
  sign_pin?: string | null; signed_name?: string | null; /** Perusahaan/tempat dibekukan saat tanda tangan. */ signed_company_name?: string | null; signed_at?: string | null;
  signature_data?: string | null; sign_ip?: string | null;
  sign_attempts?: number; sign_locked_until?: string | null;
}
/** Tanda tangan elektronik pelanggan yang tampil di dokumen. */
export interface DocumentSignature { name: string; companyName?: string | null; at: string; data: string; }
export interface RabItem {
  id: string; rab_id: string; product_id: string | null;
  group_name: RabGroup;
  description: string; detail: string | null; warranty?: string | null;
  volume: number; unit: string; unit_price: number; subtotal: number;
  /** Urutan item dokumen (10,20,30,...). undefined/null = data lama sebelum SQL urutan item. */
  sort_order?: number | null;
  created_at?: string;
}
export const RAB_UNITS = ["paket", "unit", "pcs", "titik", "meter", "set", "hari", "jam", "kunjungan", "lot"];
export const RAB_STATUS_OPTIONS: Array<{ value: RabStatus; label: string }> = [
  { value: "draft", label: "Draft" },
  { value: "terkirim", label: "Terkirim" },
  { value: "disetujui", label: "Disetujui" },
  { value: "batal", label: "Batal" },
];
export type Settings = Record<string, string>;

export type StampStyle = "klasik" | "modern" | "segel";
export const STAMP_STYLE_OPTIONS: Array<{ value: StampStyle; label: string; hint: string }> = [
  { value: "klasik", label: "Klasik", hint: "Lingkaran ganda, bintang pemisah" },
  { value: "modern", label: "Modern", hint: "Lingkaran tebal gradasi, ikon petir" },
  { value: "segel", label: "Segel", hint: "Tepi bergerigi, bintang di tengah" },
];
export const STAMP_COLOR_PRESETS = [
  { name: "Biru Royal", value: "#2563EB" },
  { name: "Navy", value: "#142B4A" },
  { name: "Merah", value: "#DC2626" },
  { name: "Hijau", value: "#059669" },
  { name: "Ungu", value: "#7C3AED" },
  { name: "Hitam", value: "#111827" },
];
export type StampPosition = "kiri" | "tengah" | "kanan";
export const STAMP_POSITION_OPTIONS: Array<{ value: StampPosition; label: string }> = [
  { value: "kiri", label: "Kiri" },
  { value: "tengah", label: "Tengah" },
  { value: "kanan", label: "Kanan" },
];
export type StampLayer = "depan" | "belakang";
export const STAMP_LAYER_OPTIONS: Array<{ value: StampLayer; label: string; hint: string }> = [
  { value: "depan", label: "Di Atas Teks (Cap Asli)", hint: "Cap menimpa invoice seperti stempel fisik" },
  { value: "belakang", label: "Di Belakang Teks (Watermark)", hint: "Cap transparan di belakang, teks tetap terbaca penuh" },
];
/** Nilai bawaan cap stempel invoice; dipakai bila kunci stamp_* belum ada. */
export const STAMP_DEFAULTS: Settings = {
  stamp_enabled: "true",
  stamp_style: "klasik",
  stamp_color: "#2563EB",
  stamp_top: "GTG COMPUTER",
  stamp_bottom: "Canggu, Bali",
  stamp_center: "G",
  stamp_position: "kiri",
  stamp_offset_x: "0",
  stamp_offset_y: "0",
  stamp_size: "112",
  stamp_layer: "depan",
  stamp_opacity: "0.85",
};

/** Pilihan judul dokumen pada invoice; teks bebas juga diperbolehkan. */
export const DOCUMENT_TITLE_OPTIONS = ["NOTA", "INVOICE", "KWITANSI"];
export const DOCUMENT_TITLE_DEFAULT = "INVOICE";

/** Template tampilan invoice yang bisa dipilih pemilik di Pengaturan. */
export type InvoiceTemplate = "klasik" | "modern" | "minimalis" | "premium";
export const INVOICE_TEMPLATE_OPTIONS: Array<{ value: InvoiceTemplate; label: string; hint: string }> = [
  { value: "klasik", label: "Klasik", hint: "Tampilan bawaan, kepala navy tegas" },
  { value: "modern", label: "Modern", hint: "Pita kepala gradasi, kartu total gradasi" },
  { value: "minimalis", label: "Minimalis", hint: "Putih bersih, garis tipis, ruang lega" },
  { value: "premium", label: "Premium", hint: "Panel sisi navy, aksen emas tipis" },
];
export const INVOICE_TEMPLATE_DEFAULT: InvoiceTemplate = "klasik";

/** Baca template dari settings; fallback Klasik bila kunci belum ada
 * (database lama / invoice publik sebelum SQL dijalankan). */
export function invoiceTemplateFromSettings(settings: Settings): InvoiceTemplate {
  const t = settings.invoice_template;
  return t === "modern" || t === "minimalis" || t === "premium" ? t : INVOICE_TEMPLATE_DEFAULT;
}

export const JOB_TYPES = ["Instal Ulang", "Servis Laptop/PC", "Servis Printer", "CCTV", "Jaringan", "Home Service", "Lainnya"];
export const PAYMENT_METHODS = ["Tunai", "Transfer", "QRIS", "Lainnya"];
/** Daftar bawaan lama: dipakai sebelum SQL master kategori/satuan dijalankan. */
export const PRODUCT_CATEGORIES = ["Sparepart", "Aksesori", "Laptop", "Printer", "CCTV", "Jaringan", "Tinta & Toner", "Lainnya"];
/** Seed master kategori produk (SQL produk-kategori-satuan.sql). */
export const DEFAULT_PRODUCT_CATEGORIES = ["Komputer", "Laptop", "Sparepart", "Aksesori", "Printer", "CCTV", "Jaringan", "Penyimpanan", "Monitor", "Keyboard & Mouse", "Kabel & Adaptor", "Tinta & Toner", "Software", "Lainnya"];
/** Seed master satuan produk (SQL produk-kategori-satuan.sql). */
export const DEFAULT_PRODUCT_UNITS = ["pcs", "unit", "set", "paket", "box", "roll", "meter", "liter", "botol", "lembar", "pasang", "titik", "lot"];
/** Daftar bawaan lama jasa: dipakai sebelum SQL master jasa dijalankan. */
export const SERVICE_CATEGORIES = ["Instalasi", "Service", "CCTV", "Jaringan", "Lainnya"];
export const SERVICE_UNITS = ["paket", "kunjungan", "unit", "titik", "jam"];
/** Seed master kategori jasa (SQL jasa-kategori-satuan.sql). */
export const DEFAULT_SERVICE_CATEGORIES = ["Instalasi", "Service", "Perbaikan", "CCTV", "Jaringan", "Komputer", "Laptop", "Printer", "Software", "Konsultasi", "Lainnya"];
/** Seed master satuan jasa (SQL jasa-kategori-satuan.sql). */
export const DEFAULT_SERVICE_UNITS = ["paket", "kunjungan", "unit", "titik", "jam", "hari", "perangkat", "lokasi", "lot"];
export const SCHEDULE_TITLE_SUGGESTIONS = [
  "Instal Ulang Windows", "Service Laptop", "Service Printer", "Service CCTV",
  "Instalasi CCTV", "Pengecekan CCTV", "Setting Jaringan", "Home Service",
];
