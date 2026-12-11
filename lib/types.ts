export type Role = "admin" | "teknisi";
export type WorkStatus = "selesai" | "proses" | "menunggu";
export type InvoiceStatus = "belum_lunas" | "dp" | "lunas" | "batal";
export type Paper = "A4" | "A5";
export type ScheduleStatus = "terjadwal" | "selesai" | "batal";

export interface Profile { id: string; name: string; email: string; role: Role; is_active: boolean; created_at: string; }
export interface Client { id: string; name: string; whatsapp: string | null; address: string | null; notes: string | null; is_active: boolean; created_at: string; }
export interface Product { id: string; name: string; sku: string | null; category: string; sell_price: number; cost_price: number | null; unit: string; track_stock: boolean; stock: number; min_stock: number; description: string | null; is_active: boolean; created_at: string; updated_at?: string; }
export interface WorkRecord { id: string; work_date: string; client_id: string | null; job_type: string; description: string; device: string | null; status: WorkStatus; service_fee: number; parts_cost: number; total: number; payment_method: string | null; notes: string | null; created_by: string | null; created_at: string; updated_at?: string; }
export interface Invoice { id: string; no: number; client_id: string | null; work_record_id: string | null; issue_date: string; due_date: string | null; discount: number; status: InvoiceStatus; share_token: string; share_enabled: boolean; notes: string | null; created_by: string | null; created_at: string; updated_at?: string; }
export interface InvoiceItem { id: string; invoice_id: string; product_id: string | null; description: string; detail: string | null; qty: number; unit_price: number; subtotal: number; created_at?: string; }
export interface Payment { id: string; invoice_id: string; amount: number; method: string; paid_at: string; note: string | null; created_by: string | null; created_at: string; }
export interface Service { id: string; name: string; price: number; description: string | null; category: string; unit: string; is_active: boolean; sort_order: number; }
export interface Schedule {
  id: string; client_id: string | null; title: string; description: string | null;
  scheduled_date: string; start_time: string | null; duration_minutes: number | null;
  location: string | null; status: ScheduleStatus; work_record_id: string | null;
  created_by: string | null; created_at: string; updated_at?: string;
}
export type Settings = Record<string, string>;

export const JOB_TYPES = ["Instal Ulang", "Servis Laptop/PC", "Servis Printer", "CCTV", "Jaringan", "Home Service", "Lainnya"];
export const PAYMENT_METHODS = ["Tunai", "Transfer", "QRIS", "Tempo"];
export const PRODUCT_CATEGORIES = ["Sparepart", "Aksesori", "Laptop", "Printer", "CCTV", "Jaringan", "Tinta & Toner", "Lainnya"];
export const SERVICE_CATEGORIES = ["Instalasi", "Service", "CCTV", "Jaringan", "Lainnya"];
export const SERVICE_UNITS = ["paket", "kunjungan", "unit", "titik", "jam"];
export const SCHEDULE_TITLE_SUGGESTIONS = [
  "Instal Ulang Windows", "Service Laptop", "Service Printer", "Service CCTV",
  "Instalasi CCTV", "Pengecekan CCTV", "Setting Jaringan", "Home Service",
];
