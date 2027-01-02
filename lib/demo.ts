import { DEFAULT_PRODUCT_CATEGORIES, DEFAULT_PRODUCT_UNITS, DEFAULT_SERVICE_CATEGORIES, DEFAULT_SERVICE_UNITS, STAMP_DEFAULTS, type Client, type ClientSalutationMaster, type Invoice, type InvoiceItem, type Payment, type Product, type ProductCategory, type ProductUnit, type Profile, type RabDocument, type RabItem, type Receipt, type Schedule, type Service, type StockMovement, type AuditLog, type WorkStageEvent, type WorkProblem, type WorkProblemPhoto, type WorkReport, type ServiceCategory, type ServiceUnit, type Settings, type WorkRecord } from "./types";
import { addDaysISO, todayISO } from "./utils";

export interface DemoUser extends Profile { password: string; }
export interface DB {
  profiles: Profile[]; clients: Client[]; clientSalutations: ClientSalutationMaster[]; products: Product[]; productCategories: ProductCategory[]; productUnits: ProductUnit[]; serviceCategories: ServiceCategory[]; serviceUnits: ServiceUnit[]; work: WorkRecord[];
  invoices: Invoice[]; items: InvoiceItem[]; payments: Payment[]; services: Service[]; schedules: Schedule[]; rabs: RabDocument[]; rabItems: RabItem[]; receipts: Receipt[]; stockMovements: StockMovement[]; auditLogs: AuditLog[]; workStageEvents: WorkStageEvent[]; workProblems: WorkProblem[]; workProblemPhotos: WorkProblemPhoto[]; workReports: WorkReport[]; settings: Settings;
}

export const DEMO_USERS: DemoUser[] = [
  { id: "demo-admin", name: "Diyan Santoso", email: "admin@gtgcomputer.my.id", role: "admin", is_active: true, approval_status: "aktif", created_at: "2026-12-01T00:00:00Z", password: "admin123" },
  { id: "demo-teknisi", name: "Teknisi Contoh", email: "teknisi@gtgcomputer.my.id", role: "teknisi", is_active: true, approval_status: "aktif", created_at: "2026-12-01T00:00:00Z", password: "teknisi123" },
];

export const DEFAULT_SETTINGS: Settings = {
  business_name: "GTG COMPUTER",
  tagline: "IT Support Canggu, Bali",
  address: "Jl. Bima Sena, Badung, Bali",
  whatsapp: "0856-1630-990",
  phone: "085738127969",
  email: "admin@gtgcomputer.my.id",
  invoice_footer: "Terima kasih atas kepercayaan Anda.",
  bank_info: "",
  bank_name: "",
  bank_account: "",
  bank_holder: "",
  stamp_image: "",
  logo_image: "",
  kop_design: "d",
  kop_show_logo: "true",
  kop_show_tagline: "true",
  kop_show_address: "false",
  kop_show_whatsapp: "true",
  kop_show_phone: "false",
  kop_show_email: "false",
  // Saklar pendaftaran publik: bawaan terbuka (keadaan semula);
  // admin menutupnya dari Pengaturan bila ingin.
  registration_open: "true",
  default_paper: "A4",
  document_title: "INVOICE",
  invoice_template: "klasik",
  ...STAMP_DEFAULTS,
};

export function seedDB(): DB {
  const t = todayISO();
  const now = new Date().toISOString();
  const clients: Client[] = [
    { id: "c-oxo", created_by: "demo-admin", shared_with_technicians: true, name: "Pengelola Contoh", company_name: "Office & Facility OXO (contoh)", whatsapp: "081200000001", address: "Beraban, Kediri, Tabanan, Bali 82121", notes: "Pelanggan kantor (data contoh)", is_active: true, created_at: now },
    { id: "c-budi", created_by: "demo-admin", shared_with_technicians: true, name: "Budi Santoso (contoh)", company_name: null, salutation: "Bapak", whatsapp: "081200000002", address: "Denpasar", notes: null, is_active: true, created_at: now },
    { id: "c-villa", created_by: "demo-admin", shared_with_technicians: true, name: "Pengelola Villa Contoh", company_name: "Villa Contoh Canggu", whatsapp: "081200000003", address: "Canggu, Badung", notes: "Pengecekan CCTV berkala", is_active: true, created_at: now },
    { id: "c-ayu", created_by: "demo-admin", shared_with_technicians: false, name: "Ayu Lestari (contoh)", company_name: null, salutation: "Ibu", whatsapp: "081200000004", address: "Kerobokan, Badung", notes: null, is_active: true, created_at: now },
  ];
  const prod = (id: string, name: string, sku: string, category: string, sell: number, cost: number, unit: string, track: boolean, stock: number, min: number, desc: string, warranty: string | null = null): Product =>
    ({ id, created_by: "demo-admin", name, sku, category, sell_price: sell, cost_price: cost, unit, track_stock: track, stock, min_stock: min, description: desc, warranty, is_active: true, created_at: now });
  const products: Product[] = [
    prod("p-ram", "RAM Kingston 8GB DDR3L SODIMM", "RAM-K8-D3L", "Sparepart", 350000, 260000, "pcs", true, 4, 2, "SODIMM DDR3L 1600MHz untuk laptop.", "Garansi toko 30 hari"),
    prod("p-ssd256", "SSD 256GB SATA", "SSD-256", "Sparepart", 450000, 340000, "pcs", true, 6, 2, "SSD SATA 2.5 inci 256GB.", "Garansi distributor 1 tahun"),
    prod("p-ssd128", "SSD 128GB SATA", "SSD-128", "Sparepart", 300000, 220000, "pcs", true, 1, 2, "SSD SATA 2.5 inci 128GB.", "Garansi distributor 1 tahun"),
    prod("p-mouse", "Mouse Wireless", "ACC-MOUSE", "Aksesori", 120000, 75000, "pcs", true, 10, 3, "Mouse wireless 2.4GHz, baterai AA."),
    prod("p-kb", "Keyboard USB", "ACC-KB", "Aksesori", 150000, 95000, "pcs", true, 5, 2, "Keyboard USB kabel, layout US."),
    prod("p-adaptor", "Adaptor Laptop Universal", "ACC-ADP", "Sparepart", 185000, 120000, "pcs", true, 3, 2, "Adaptor universal multi-connector 65W."),
    prod("p-tinta", "Tinta Epson 003", "TNT-E003", "Tinta & Toner", 95000, 68000, "pcs", true, 8, 3, "Tinta original Epson 003, pilih warna saat transaksi."),
    prod("p-cat6", "Kabel UTP CAT6", "KBL-CAT6", "Jaringan", 8000, 4500, "meter", true, 120, 20, "Kabel jaringan CAT6 per meter, belum termasuk konektor RJ45."),
    prod("p-fd", "Flashdisk 32GB", "ACC-FD32", "Penyimpanan", 85000, 55000, "pcs", true, 0, 3, "Flashdisk USB 3.0 32GB."),
  ];
  const services: Service[] = [
    { id: "s1", name: "Jasa Instal Ulang Windows 10/11 — Paket Basic", price: 50000, description: "Unit: [merek dan tipe unit]\nRuang lingkup pekerjaan:\n• Instalasi ulang Windows secara bersih (clean installation)\n• Instalasi driver perangkat: chipset, grafis, audio, jaringan, dan touchpad\n• Konfigurasi dasar sistem dan koneksi internet\n• Pengujian fungsi perangkat setelah instalasi\nTidak termasuk pencadangan data, Microsoft Office, dan aplikasi tambahan.", warranty: "Garansi jasa instalasi berlaku sesuai ketentuan GTG Computer.", category: "Instalasi", unit: "paket", is_active: true, sort_order: 1, created_by: "demo-admin" },
    { id: "s2", name: "Jasa Instal Ulang Windows 10/11 — Paket Standar", price: 100000, description: "Unit: [merek dan tipe unit]\nRuang lingkup pekerjaan:\n• Instalasi ulang Windows secara bersih (clean installation)\n• Instalasi driver perangkat secara lengkap\n• Instalasi Microsoft Office, browser, pembaca PDF, dan antivirus\n• Konfigurasi sistem, koneksi internet, dan printer (apabila tersedia)\n• Pengujian fungsi perangkat dan aplikasi setelah instalasi\nTidak termasuk pencadangan data dan pembersihan virus pada data lama.", warranty: "Garansi jasa instalasi berlaku sesuai ketentuan GTG Computer.", category: "Instalasi", unit: "paket", is_active: true, sort_order: 2, created_by: "demo-admin" },
    { id: "s3", name: "Jasa Instal Ulang Windows 10/11 — Paket Lengkap", price: 150000, description: "Unit: [merek dan tipe unit]\nRuang lingkup pekerjaan:\n• Pencadangan data pelanggan dan pengembalian data setelah instalasi\n• Instalasi ulang Windows secara bersih (clean installation)\n• Instalasi driver perangkat secara lengkap\n• Instalasi Microsoft Office, browser, pembaca PDF, dan antivirus\n• Pembersihan virus/malware dan optimasi kinerja sistem\n• Konfigurasi sistem, koneksi internet, dan printer (apabila tersedia)\n• Pengujian fungsi perangkat dan aplikasi secara menyeluruh", warranty: "Garansi jasa instalasi berlaku sesuai ketentuan GTG Computer.", category: "Instalasi", unit: "paket", is_active: true, sort_order: 3, created_by: "demo-admin" },
    { id: "s4", name: "Add-on Software Design", price: 50000, description: "Tambahan instalasi software desain.", category: "Instalasi", unit: "paket", is_active: true, sort_order: 4, created_by: "demo-admin" },
    { id: "s5", name: "Home Service (> 6 km)", price: 25000, description: "Biaya kunjungan home service di atas 6 km.", category: "Service", unit: "kunjungan", is_active: true, sort_order: 5, created_by: "demo-admin" },
    { id: "s6", name: "Service CCTV", price: 250000, description: "Pengecekan DVR/NVR, kamera, kabel, dan hasil rekaman.", warranty: "Garansi servis 7 hari", category: "CCTV", unit: "kunjungan", is_active: true, sort_order: 6, created_by: "demo-admin" },
    { id: "s7", name: "Instalasi CCTV", price: 150000, description: "Pemasangan dan setting kamera CCTV per titik, belum termasuk perangkat & kabel.", category: "CCTV", unit: "titik", is_active: true, sort_order: 7, created_by: "demo-admin" },
  ];
  const work: WorkRecord[] = [
    { id: "w1", work_date: t, client_id: "c-budi", job_type: "Instal Ulang", description: "Instal ulang Windows 11 paket Standar + Office", device: "Laptop ASUS (contoh)", status: "selesai", service_fee: 100000, parts_cost: 0, total: 100000, payment_method: "Tunai", notes: null, created_by: "demo-admin", created_at: now },
    { id: "w2", work_date: t, client_id: "c-villa", job_type: "CCTV", description: "Pengecekan CCTV berkala 8 kamera", device: "DVR 8 channel", status: "proses", service_fee: 250000, parts_cost: 0, total: 250000, payment_method: null, notes: "1 kamera perlu ganti kabel", created_by: "demo-admin", created_at: now },
    { id: "w3", work_date: addDaysISO(t, -1), client_id: "c-ayu", job_type: "Servis Laptop/PC", description: "Ganti SSD 256GB + migrasi data", device: "Laptop Lenovo (contoh)", status: "selesai", service_fee: 100000, parts_cost: 450000, total: 550000, payment_method: "Transfer", notes: null, created_by: "demo-admin", created_at: now },
    { id: "w5", work_date: t, client_id: "c-budi", job_type: "Servis Laptop/PC", description: "Cek laptop lambat dan kondisi SSD (contoh menunggu)", device: "Laptop (contoh)", status: "menunggu", service_fee: 0, parts_cost: 0, total: 0, payment_method: null, notes: null, created_by: "demo-admin", created_at: now },
    { id: "w4", work_date: addDaysISO(t, -4), client_id: "c-oxo", job_type: "Servis Printer", description: "Service printhead Epson L14150", device: "Epson L14150", status: "selesai", service_fee: 512820, parts_cost: 0, total: 512820, payment_method: "Transfer", notes: null, created_by: "demo-admin", created_at: now },
  ];
  const invoices: Invoice[] = [
    { id: "inv-90", no: 90, client_id: "c-oxo", work_record_id: "w4", issue_date: addDaysISO(t, -4), due_date: addDaysISO(t, -3), discount: 0, status: "lunas", share_token: "contoh-token", share_enabled: true, sign_pin: "123456", notes: null, created_by: "demo-admin", created_at: now },
    { id: "inv-91", no: 91, client_id: "c-ayu", work_record_id: "w3", issue_date: addDaysISO(t, -1), due_date: addDaysISO(t, 6), discount: 0, status: "dp", share_token: "demo91token000000000000000000000000", share_enabled: true, sign_pin: "654321", notes: null, created_by: "demo-admin", created_at: now },
    { id: "inv-92", no: 92, client_id: "c-budi", work_record_id: "w1", issue_date: t, due_date: addDaysISO(t, 7), discount: 0, status: "belum_lunas", share_token: "demo92token000000000000000000000000", share_enabled: true, sign_pin: "111222", notes: null, created_by: "demo-admin", created_at: now },
  ];
  const items: InvoiceItem[] = [
    { id: "i1", invoice_id: "inv-90", product_id: null, description: "Service printhead Epson L14150", detail: "Deep cleaning + kalibrasi hasil cetak", qty: 1, unit: "paket", unit_price: 512820, subtotal: 512820 },
    { id: "i2", invoice_id: "inv-91", product_id: "p-ssd256", description: "SSD 256GB SATA", detail: "SSD SATA 2.5 inci 256GB.", warranty: "Garansi distributor 1 tahun", qty: 1, unit: "pcs", unit_price: 450000, subtotal: 450000 },
    { id: "i3", invoice_id: "inv-91", product_id: null, description: "Jasa pasang SSD + migrasi data", detail: null, qty: 1, unit: "paket", unit_price: 100000, subtotal: 100000 },
    { id: "i4", invoice_id: "inv-92", product_id: null, description: "Instal Ulang Standar", detail: "Windows + Office + aplikasi harian", qty: 1, unit: "paket", unit_price: 100000, subtotal: 100000 },
  ];
  const payments: Payment[] = [
    { id: "pay1", invoice_id: "inv-90", amount: 512820, method: "Transfer", paid_at: addDaysISO(t, -3), note: null, proof_path: null, proof_name: null, created_by: "demo-admin", created_at: now },
    { id: "pay2", invoice_id: "inv-91", amount: 300000, method: "Tunai", paid_at: addDaysISO(t, -1), note: "DP", proof_path: null, proof_name: null, created_by: "demo-admin", created_at: now },
  ];
  const schedules: Schedule[] = [
    { id: "sch-terlewat", client_id: "c-oxo", title: "Service Printer", description: "Cek hasil cetak bergaris dan lakukan cleaning.", scheduled_date: addDaysISO(t, -1), start_time: "10:00", duration_minutes: 60, location: "Beraban, Kediri, Tabanan, Bali 82121", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-hari-ini", client_id: "c-villa", title: "Pengecekan CCTV", description: "Pengecekan berkala 8 kamera dan hasil rekaman DVR.", scheduled_date: t, start_time: "13:00", duration_minutes: 120, location: "Canggu, Badung", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-besok-1", client_id: "c-budi", title: "Instal Ulang Windows", description: "Paket Standar, backup dokumen sebelum instalasi.", scheduled_date: addDaysISO(t, 1), start_time: "09:00", duration_minutes: 120, location: "Denpasar", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-besok-2", client_id: "c-villa", title: "Service CCTV", description: "Satu kamera offline, periksa adaptor dan kabel.", scheduled_date: addDaysISO(t, 1), start_time: "13:30", duration_minutes: 90, location: "Canggu, Badung", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-plus3", client_id: "c-ayu", title: "Instalasi CCTV", description: "Pasang 2 titik kamera area depan.", scheduled_date: addDaysISO(t, 3), start_time: "10:00", duration_minutes: 180, location: "Kerobokan, Badung", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-plus5", client_id: "c-oxo", title: "Setting Jaringan", description: "Rapikan router dan access point ruang kantor.", scheduled_date: addDaysISO(t, 5), start_time: null, duration_minutes: 240, location: "Beraban, Kediri, Tabanan, Bali 82121", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-plus10", client_id: "c-budi", title: "Home Service", description: "Cek laptop lambat dan kondisi SSD.", scheduled_date: addDaysISO(t, 10), start_time: "11:00", duration_minutes: 60, location: "Denpasar", status: "terjadwal", work_record_id: null, created_by: "demo-admin", created_at: now },
    { id: "sch-selesai", client_id: "c-ayu", title: "Service Laptop", description: "Sudah dikerjakan dan dicatat.", scheduled_date: addDaysISO(t, -1), start_time: "15:00", duration_minutes: 60, location: "Kerobokan, Badung", status: "selesai", work_record_id: "w3", created_by: "demo-admin", created_at: now },
    { id: "sch-batal", client_id: "c-budi", title: "Home Service", description: "Dibatalkan pelanggan (contoh).", scheduled_date: addDaysISO(t, 2), start_time: "16:00", duration_minutes: 60, location: "Denpasar", status: "batal", work_record_id: null, created_by: "demo-admin", created_at: now },
  ];
  const rabs: RabDocument[] = [
    { id: "rab-1", no: 1, client_id: "c-villa", title: "Instalasi CCTV 4 Titik Villa Contoh", issue_date: t, valid_until: addDaysISO(t, 14), discount: 0, tax_percent: 0, dp_amount: 1000000, status: "terkirim", share_token: "contoh-rab-token", share_enabled: true, sign_pin: "246810", notes: "Harga belum termasuk pekerjaan sipil tambahan.", invoice_id: null, created_by: "demo-admin", created_at: now },
  ];
  const rabItems: RabItem[] = [
    { id: "ri1", rab_id: "rab-1", product_id: null, group_name: "perangkat", description: "Kamera CCTV outdoor 2MP", detail: null, warranty: "Garansi distributor 1 tahun", volume: 4, unit: "unit", unit_price: 450000, subtotal: 1800000 },
    { id: "ri2", rab_id: "rab-1", product_id: null, group_name: "jasa", description: "Jasa instalasi & setting CCTV", detail: "Per titik, termasuk setting aplikasi HP", volume: 4, unit: "titik", unit_price: 150000, subtotal: 600000 },
    { id: "ri3", rab_id: "rab-1", product_id: "p-cat6", group_name: "lain", description: "Kabel UTP CAT6", detail: null, volume: 80, unit: "meter", unit_price: 8000, subtotal: 640000 },
  ];
  const receipts: Receipt[] = [
    { id: "tt-1", no: 1, client_id: "c-budi", item_name: "Laptop ASUS A409 (contoh)", accessories: "Charger, tas laptop", condition: "Layar bergaris, baterai lemah", complaint: "Tidak bisa masuk Windows", purpose: "Pemeriksaan / perbaikan", received_date: t, estimated_done: addDaysISO(t, 2), photo_data: null, status: "diterima", share_token: "contoh-tt-token", share_enabled: true, sign_pin: "135790", notes: null, created_by: "demo-admin", created_at: now },
  ];
  const clientSalutations: ClientSalutationMaster[] = ["Bapak", "Ibu", "Kak", "Bapak/Ibu", "Tanpa Sapaan"].map((name, i) => ({
    id: `salutation-${i + 1}`, name, sort_order: (i + 1) * 10, is_active: true, created_by: "demo-admin", created_at: now,
  }));
  const productCategories: ProductCategory[] = DEFAULT_PRODUCT_CATEGORIES.map((name, i) => ({
    id: `pc-${i + 1}`, name, sort_order: (i + 1) * 10, is_active: true, created_by: "demo-admin", created_at: now,
  }));
  const productUnits: ProductUnit[] = DEFAULT_PRODUCT_UNITS.map((name, i) => ({
    id: `pu-${i + 1}`, name, sort_order: (i + 1) * 10, is_active: true, created_by: "demo-admin", created_at: now,
  }));
  const serviceCategories: ServiceCategory[] = DEFAULT_SERVICE_CATEGORIES.map((name, i) => ({
    id: `sc-${i + 1}`, name, sort_order: (i + 1) * 10, is_active: true, created_by: "demo-admin", created_at: now,
  }));
  const serviceUnits: ServiceUnit[] = DEFAULT_SERVICE_UNITS.map((name, i) => ({
    id: `su-${i + 1}`, name, sort_order: (i + 1) * 10, is_active: true, created_by: "demo-admin", created_at: now,
  }));
  const stockMovements: StockMovement[] = [
    { id: "sm-1", product_id: "p-ssd256", product_name: "SSD 256GB SATA", delta: 6, balance_after: 6, reason: "Stok awal (contoh)", note: null, cost_price: 340000, created_by: "demo-admin", created_at: now },
    { id: "sm-2", product_id: "p-fd", product_name: "Flashdisk 32GB", delta: -2, balance_after: 0, reason: "Terjual di toko (contoh)", note: null, cost_price: null, created_by: "demo-admin", created_at: now },
  ];
  const workProblems: WorkProblem[] = [
    { id: "wp-contoh-1", work_record_id: "w2", complaint: "Kamera 3 mati, kamera 4 berkedip (contoh)", problem_found: "Adaptor 12V kamera 3 rusak, konektor BNC kamera 4 longgar (contoh)", cause: "Adaptor lama, konektor longgar", action_taken: "Konektor BNC kamera 4 dikencangkan, kamera 4 normal kembali", parts: "Adaptor 12V 2A (dibutuhkan)", result: null, recommendation: null, status: "menunggu", internal_note: "Contoh catatan internal, tidak tampil ke pelanggan.", sort_order: 10, created_by: "demo-admin", created_at: now, updated_at: now },
  ];
  return {
    profiles: DEMO_USERS.map(({ password: _p, ...p }) => p),
    clients, clientSalutations, products, productCategories, productUnits, serviceCategories, serviceUnits, work, invoices, items, payments, services, schedules, rabs, rabItems, receipts, stockMovements, auditLogs: [], workStageEvents: [], workProblems, workProblemPhotos: [], workReports: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
