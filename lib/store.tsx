"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase, isSupabaseConfigured } from "./supabase";
import { DEMO_USERS, DEFAULT_SETTINGS, seedDB, type DB, type DemoUser } from "./demo";
import type { Client, Invoice, InvoiceItem, Payment, Product, Profile, Service, Settings, WorkRecord } from "./types";
import { deriveStatus, invoiceTotal, paidTotal, randomToken, todayISO, uid } from "./utils";

const DB_KEY = "gtg-kerja-demo-db-v1";
const USERS_KEY = "gtg-kerja-demo-users-v1";
const SESSION_KEY = "gtg-kerja-demo-session-v1";

type Result = { ok: boolean; error?: string };
type WithId<T> = T & { id: string };

interface Store {
  ready: boolean;
  isDemo: boolean;
  user: Profile | null;
  db: DB;
  login: (email: string, password: string) => Promise<Result>;
  register: (name: string, email: string, password: string) => Promise<Result>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  saveClient: (c: Partial<Client> & { name: string }) => Promise<Result & { id?: string }>;
  saveProduct: (p: Partial<Product> & { name: string }) => Promise<Result>;
  saveWork: (w: Partial<WorkRecord>) => Promise<Result & { id?: string }>;
  deleteWork: (id: string) => Promise<Result>;
  createInvoice: (input: {
    client_id: string | null; work_record_id: string | null; issue_date: string; due_date: string | null;
    discount: number; notes: string | null;
    items: Array<{ product_id: string | null; description: string; detail: string | null; qty: number; unit_price: number }>;
    initialPayment: number; paymentMethod: string;
  }) => Promise<Result & { id?: string }>;
  addPayment: (invoiceId: string, amount: number, method: string, paidAt: string, note: string) => Promise<Result>;
  deletePayment: (paymentId: string) => Promise<Result>;
  setInvoiceStatus: (invoiceId: string, status: "batal" | "belum_lunas") => Promise<Result>;
  deleteInvoice: (invoiceId: string) => Promise<Result>;
  setShare: (invoiceId: string, enabled: boolean, regenerate?: boolean) => Promise<Result>;
  saveService: (s: Partial<Service> & { name: string }) => Promise<Result & { id?: string }>;
  saveSettings: (patch: Settings) => Promise<Result>;
  // Pengguna (demo: lokal; Supabase: API route server)
  demoCreateUser: (name: string, email: string, password: string, role: Profile["role"]) => Promise<Result>;
  demoUpdateUser: (id: string, patch: Partial<Profile> & { password?: string }) => Promise<Result>;
  refreshProfiles: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

function loadDemoDB(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const merged = { ...seedDB(), ...(JSON.parse(raw) as DB) };
      // Data demo lama mungkin belum punya kolom jasa baru.
      merged.services = (merged.services || []).map(normalizeService);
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
    category: s.category || "Jasa",
    unit: s.unit || "paket",
    is_active: s.is_active !== false,
    sort_order: num(s.sort_order),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const isDemo = !isSupabaseConfigured;
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [db, setDb] = useState<DB>(() => seedDB());
  const dbRef = useRef(db);
  dbRef.current = db;

  const persistDemo = useCallback((next: DB) => {
    setDb(next);
    try { localStorage.setItem(DB_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
  }, []);

  const loadSupabase = useCallback(async (): Promise<DB | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const [profiles, clients, products, work, invoices, items, payments, services, settings] = await Promise.all([
      sb.from("profiles").select("*").order("created_at"),
      sb.from("clients").select("*").order("name"),
      sb.from("products").select("*").order("name"),
      sb.from("work_records").select("*").order("work_date", { ascending: false }),
      sb.from("invoices").select("*").order("no", { ascending: false }),
      sb.from("invoice_items").select("*").order("created_at"),
      sb.from("payments").select("*").order("paid_at", { ascending: false }),
      sb.from("services").select("*").order("sort_order"),
      sb.from("app_settings").select("*"),
    ]);
    const firstError = [profiles, clients, products, work, invoices, items, payments, services, settings].find((r) => r.error);
    if (firstError?.error) throw new Error(firstError.error.message);
    const settingsObj: Settings = { ...DEFAULT_SETTINGS };
    (settings.data || []).forEach((r: { key: string; value: string }) => { settingsObj[r.key] = r.value; });
    return {
      profiles: (profiles.data || []) as Profile[],
      clients: ((clients.data || []) as Client[]).map((c) => ({ ...c, is_active: c.is_active !== false })),
      products: ((products.data || []) as Product[]).map((p) => ({ ...p, sell_price: num(p.sell_price), cost_price: p.cost_price == null ? null : num(p.cost_price) })),
      work: ((work.data || []) as WorkRecord[]).map((w) => ({ ...w, service_fee: num(w.service_fee), parts_cost: num(w.parts_cost), total: num(w.total) })),
      invoices: ((invoices.data || []) as Invoice[]).map((i) => ({ ...i, discount: num(i.discount) })),
      items: ((items.data || []) as InvoiceItem[]).map((i) => ({ ...i, qty: num(i.qty), unit_price: num(i.unit_price), subtotal: num(i.subtotal) })),
      payments: ((payments.data || []) as Payment[]).map((p) => ({ ...p, amount: num(p.amount) })),
      services: ((services.data || []) as Service[]).map(normalizeService),
      settings: settingsObj,
    };
  }, []);

  const reload = useCallback(async () => {
    if (isDemo) { setDb(loadDemoDB()); return; }
    const fresh = await loadSupabase();
    if (fresh) setDb(fresh);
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
        try {
          const fresh = await loadSupabase();
          if (fresh && !cancelled) {
            setDb(fresh);
            const profile = fresh.profiles.find((p) => p.id === data.session!.user.id);
            if (profile?.is_active) setUser(profile);
            else await sb.auth.signOut();
          }
        } catch { /* data belum termuat; halaman login menampilkan sesi */ }
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, [isDemo, loadSupabase]);

  async function login(email: string, password: string): Promise<Result> {
    const clean = email.trim().toLowerCase();
    if (isDemo) {
      const found = loadDemoUsers().find((u) => u.email === clean);
      if (!found || found.password !== password) return { ok: false, error: "Email atau kata sandi salah. (Mode demo: admin@gtgcomputer.my.id / admin123)" };
      if (!found.is_active) return { ok: false, error: "Akun ini nonaktif. Hubungi admin." };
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
      const fresh = await loadSupabase();
      if (!fresh) return { ok: false, error: "Gagal memuat data." };
      const profile = fresh.profiles.find((p) => p.id === data.user!.id);
      if (!profile) { await sb.auth.signOut(); return { ok: false, error: "Profil pengguna belum ada. Jalankan SQL skema GTG COMPUTER, lalu coba lagi." }; }
      if (!profile.is_active) { await sb.auth.signOut(); return { ok: false, error: "Akun ini nonaktif. Hubungi admin." }; }
      setDb(fresh);
      setUser(profile);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: `Gagal memuat data: ${e instanceof Error ? e.message : "kesalahan tidak dikenal"}. Pastikan SQL skema sudah dijalankan.` };
    }
  }

  async function register(name: string, email: string, password: string): Promise<Result> {
    if (name.trim().length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
    if (password.length < 6) return { ok: false, error: "Kata sandi minimal 6 karakter." };
    if (isDemo) return { ok: false, error: "Mode demo: pakai akun contoh admin@gtgcomputer.my.id / admin123." };
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data, error } = await sb.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name: name.trim() } } });
    if (error) {
      if (/rate limit/i.test(error.message)) return { ok: false, error: "Batas kirim email tercapai. Tunggu sekitar 1 jam, atau minta admin membuatkan akun." };
      if (/already registered/i.test(error.message)) return { ok: false, error: "Email sudah terdaftar. Silakan masuk." };
      return { ok: false, error: error.message };
    }
    if (data.session) return login(email, password);
    return { ok: true, error: "Pendaftaran diterima. Periksa email untuk konfirmasi, lalu masuk. Akun baru berperan Teknisi; admin mengubahnya bila perlu." };
  }

  async function logout(): Promise<void> {
    if (isDemo) { try { localStorage.removeItem(SESSION_KEY); } catch { /* abaikan */ } }
    else { const sb = getSupabase(); if (sb) await sb.auth.signOut(); }
    setUser(null);
  }

  // --- Helper mutasi generik ---
  async function upsertRow<T extends { id: string }>(table: string, row: T, demoApply: (db: DB) => DB): Promise<Result> {
    if (isDemo) { persistDemo(demoApply(dbRef.current)); return { ok: true }; }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from(table).upsert(row as Record<string, unknown>);
    if (error) return { ok: false, error: error.message };
    await reload();
    return { ok: true };
  }
  async function deleteRow(table: string, id: string, demoApply: (db: DB) => DB): Promise<Result> {
    if (isDemo) { persistDemo(demoApply(dbRef.current)); return { ok: true }; }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from(table).delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    await reload();
    return { ok: true };
  }
  const replaceById = <T extends { id: string }>(list: T[], row: T): T[] =>
    list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [row, ...list];

  const saveClient: Store["saveClient"] = async (c) => {
    const existing = c.id ? dbRef.current.clients.find((x) => x.id === c.id) : undefined;
    const row: Client = {
      id: c.id || uid(), name: c.name.trim(), whatsapp: c.whatsapp ?? existing?.whatsapp ?? null,
      address: c.address ?? existing?.address ?? null, notes: c.notes ?? existing?.notes ?? null,
      is_active: c.is_active ?? existing?.is_active ?? true, created_at: existing?.created_at || new Date().toISOString(),
    };
    if (!row.name) return { ok: false, error: "Nama pelanggan wajib diisi." };
    const { created_at: _c, ...payload } = row;
    const res = await upsertRow("clients", isDemo ? row : (payload as Client), (d) => ({ ...d, clients: replaceById(d.clients, row) }));
    return { ...res, id: row.id };
  };

  const saveProduct: Store["saveProduct"] = async (p) => {
    const existing = p.id ? dbRef.current.products.find((x) => x.id === p.id) : undefined;
    const row: Product = {
      id: p.id || uid(), name: p.name.trim(), sku: p.sku ?? existing?.sku ?? null,
      category: p.category ?? existing?.category ?? "Sparepart",
      sell_price: p.sell_price ?? existing?.sell_price ?? 0,
      cost_price: p.cost_price !== undefined ? p.cost_price : existing?.cost_price ?? null,
      unit: p.unit ?? existing?.unit ?? "pcs",
      track_stock: p.track_stock ?? existing?.track_stock ?? false,
      stock: p.stock ?? existing?.stock ?? 0, min_stock: p.min_stock ?? existing?.min_stock ?? 0,
      description: p.description ?? existing?.description ?? null,
      is_active: p.is_active ?? existing?.is_active ?? true,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    if (!row.name) return { ok: false, error: "Nama produk wajib diisi." };
    const { created_at: _c, updated_at: _u, ...payload } = row;
    return upsertRow("products", isDemo ? row : (payload as Product), (d) => ({ ...d, products: replaceById(d.products, row) }));
  };

  const saveWork: Store["saveWork"] = async (w) => {
    const existing = w.id ? dbRef.current.work.find((x) => x.id === w.id) : undefined;
    const service = w.service_fee ?? existing?.service_fee ?? 0;
    const parts = w.parts_cost ?? existing?.parts_cost ?? 0;
    const row: WorkRecord = {
      id: w.id || uid(), work_date: w.work_date || existing?.work_date || todayISO(),
      client_id: w.client_id !== undefined ? w.client_id : existing?.client_id ?? null,
      job_type: w.job_type || existing?.job_type || "Lainnya",
      description: (w.description ?? existing?.description ?? "").trim(),
      device: w.device !== undefined ? w.device : existing?.device ?? null,
      status: w.status || existing?.status || "selesai",
      service_fee: service, parts_cost: parts, total: service + parts,
      payment_method: w.payment_method !== undefined ? w.payment_method : existing?.payment_method ?? null,
      notes: w.notes !== undefined ? w.notes : existing?.notes ?? null,
      created_by: existing?.created_by || user?.id || null,
      created_at: existing?.created_at || new Date().toISOString(),
    };
    if (!row.description) return { ok: false, error: "Deskripsi pekerjaan wajib diisi." };
    const { total: _t, created_at: _c, updated_at: _u, ...payload } = row;
    const res = await upsertRow("work_records", isDemo ? row : (payload as WorkRecord), (d) => ({ ...d, work: replaceById(d.work, row) }));
    return { ...res, id: row.id };
  };

  const deleteWork: Store["deleteWork"] = async (id) =>
    deleteRow("work_records", id, (d) => ({ ...d, work: d.work.filter((x) => x.id !== id) }));

  const createInvoice: Store["createInvoice"] = async (input) => {
    if (input.items.length === 0) return { ok: false, error: "Nota harus punya minimal satu item." };
    const total = Math.max(input.items.reduce((s, i) => s + Math.round(i.qty * i.unit_price), 0) - input.discount, 0);
    const paid = Math.min(input.initialPayment || 0, total);
    const status = total > 0 && paid >= total ? "lunas" : paid > 0 ? "dp" : "belum_lunas";
    if (isDemo) {
      const d = dbRef.current;
      const no = Math.max(90, ...d.invoices.map((i) => i.no)) + 1;
      const inv: Invoice = {
        id: uid(), no, client_id: input.client_id, work_record_id: input.work_record_id,
        issue_date: input.issue_date, due_date: input.due_date, discount: input.discount,
        status, share_token: randomToken(), share_enabled: true, notes: input.notes,
        created_by: user?.id || null, created_at: new Date().toISOString(),
      };
      const items: InvoiceItem[] = input.items.map((i) => ({ id: uid(), invoice_id: inv.id, ...i, subtotal: Math.round(i.qty * i.unit_price) }));
      const payments: Payment[] = paid > 0 ? [{ id: uid(), invoice_id: inv.id, amount: paid, method: input.paymentMethod, paid_at: input.issue_date, note: paid >= total ? "Lunas" : "DP", created_by: user?.id || null, created_at: new Date().toISOString() }] : [];
      const products = d.products.map((p) => {
        if (!p.track_stock) return p;
        const used = items.filter((i) => i.product_id === p.id).reduce((s, i) => s + Math.round(i.qty), 0);
        return used ? { ...p, stock: p.stock - used } : p;
      });
      persistDemo({ ...d, invoices: [inv, ...d.invoices], items: [...items, ...d.items], payments: [...payments, ...d.payments], products });
      return { ok: true, id: inv.id };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { data: inv, error } = await sb.from("invoices").insert({
      client_id: input.client_id, work_record_id: input.work_record_id, issue_date: input.issue_date,
      due_date: input.due_date, discount: input.discount, status, notes: input.notes, created_by: user?.id || null,
    }).select().single();
    if (error || !inv) return { ok: false, error: error?.message || "Gagal membuat nota." };
    const { error: itemError } = await sb.from("invoice_items").insert(
      input.items.map((i) => ({ invoice_id: inv.id, product_id: i.product_id, description: i.description, detail: i.detail, qty: i.qty, unit_price: i.unit_price }))
    );
    if (itemError) {
      await sb.from("invoices").delete().eq("id", inv.id);
      return { ok: false, error: itemError.message };
    }
    if (paid > 0) {
      const { error: payError } = await sb.from("payments").insert({
        invoice_id: inv.id, amount: paid, method: input.paymentMethod, paid_at: input.issue_date,
        note: paid >= total ? "Lunas" : "DP", created_by: user?.id || null,
      });
      if (payError) return { ok: false, error: `Nota terbuat, tetapi pembayaran awal gagal: ${payError.message}` };
    }
    await reload();
    return { ok: true, id: inv.id as string };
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

  const addPayment: Store["addPayment"] = async (invoiceId, amount, method, paidAt, note) => {
    if (amount <= 0) return { ok: false, error: "Jumlah pembayaran harus lebih dari 0." };
    const row: Payment = { id: uid(), invoice_id: invoiceId, amount, method, paid_at: paidAt, note: note || null, created_by: user?.id || null, created_at: new Date().toISOString() };
    if (isDemo) {
      const d = dbRef.current;
      const payments = [row, ...d.payments];
      const invoices = d.invoices.map((inv) => inv.id === invoiceId
        ? { ...inv, status: deriveStatus(inv, d.items.filter((i) => i.invoice_id === invoiceId), payments.filter((p) => p.invoice_id === invoiceId)) }
        : inv);
      persistDemo({ ...d, payments, invoices });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { created_at: _c, ...payload } = row;
    const { error } = await sb.from("payments").insert(payload);
    if (error) return { ok: false, error: error.message };
    const fresh = await loadSupabase();
    if (fresh) { await syncInvoiceStatus(invoiceId, fresh); await reload(); }
    return { ok: true };
  };

  const deletePayment: Store["deletePayment"] = async (paymentId) => {
    const payment = dbRef.current.payments.find((p) => p.id === paymentId);
    if (isDemo) {
      const d = dbRef.current;
      const payments = d.payments.filter((p) => p.id !== paymentId);
      const invoices = payment ? d.invoices.map((inv) => inv.id === payment.invoice_id
        ? { ...inv, status: deriveStatus(inv, d.items.filter((i) => i.invoice_id === inv.id), payments.filter((p) => p.invoice_id === inv.id)) } : inv) : d.invoices;
      persistDemo({ ...d, payments, invoices });
      return { ok: true };
    }
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase belum dikonfigurasi." };
    const { error } = await sb.from("payments").delete().eq("id", paymentId);
    if (error) return { ok: false, error: error.message };
    const fresh = await loadSupabase();
    if (fresh && payment) { await syncInvoiceStatus(payment.invoice_id, fresh); await reload(); }
    return { ok: true };
  };

  const setInvoiceStatus: Store["setInvoiceStatus"] = async (invoiceId, status) => {
    if (isDemo) {
      const d = dbRef.current;
      const inv = d.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: "Nota tidak ditemukan." };
      const wasBatal = inv.status === "batal";
      const willBatal = status === "batal";
      let products = d.products;
      if (wasBatal !== willBatal) {
        const sign = willBatal ? 1 : -1;
        products = d.products.map((p) => {
          if (!p.track_stock) return p;
          const used = d.items.filter((i) => i.invoice_id === invoiceId && i.product_id === p.id).reduce((s, i) => s + Math.round(i.qty), 0);
          return used ? { ...p, stock: p.stock + sign * used } : p;
        });
      }
      const nextStatus = willBatal ? "batal" : deriveStatus({ ...inv, status: "belum_lunas" }, d.items.filter((i) => i.invoice_id === invoiceId), d.payments.filter((p) => p.invoice_id === invoiceId));
      persistDemo({ ...d, products, invoices: d.invoices.map((i) => (i.id === invoiceId ? { ...i, status: nextStatus } : i)) });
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
    await reload();
    return { ok: true };
  };

  const deleteInvoice: Store["deleteInvoice"] = async (invoiceId) => {
    if (isDemo) {
      const d = dbRef.current;
      const inv = d.invoices.find((i) => i.id === invoiceId);
      let products = d.products;
      if (inv && inv.status !== "batal") {
        products = d.products.map((p) => {
          if (!p.track_stock) return p;
          const used = d.items.filter((i) => i.invoice_id === invoiceId && i.product_id === p.id).reduce((s, i) => s + Math.round(i.qty), 0);
          return used ? { ...p, stock: p.stock + used } : p;
        });
      }
      persistDemo({ ...d, products, invoices: d.invoices.filter((i) => i.id !== invoiceId), items: d.items.filter((i) => i.invoice_id !== invoiceId), payments: d.payments.filter((p) => p.invoice_id !== invoiceId) });
      return { ok: true };
    }
    return deleteRow("invoices", invoiceId, (d) => d);
  };

  const setShare: Store["setShare"] = async (invoiceId, enabled, regenerate) => {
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

  const saveService: Store["saveService"] = async (s) => {
    const existing = s.id ? dbRef.current.services.find((x) => x.id === s.id) : undefined;
    const row: Service = {
      id: s.id || uid(), name: s.name.trim(), price: s.price ?? existing?.price ?? 0,
      description: s.description !== undefined ? s.description : existing?.description ?? null,
      category: (s.category ?? existing?.category ?? "Jasa").trim() || "Jasa",
      unit: (s.unit ?? existing?.unit ?? "paket").trim() || "paket",
      is_active: s.is_active ?? existing?.is_active ?? true,
      sort_order: s.sort_order ?? existing?.sort_order ?? dbRef.current.services.length + 1,
    };
    if (!row.name) return { ok: false, error: "Nama jasa wajib diisi." };
    if (row.price < 0) return { ok: false, error: "Harga jasa tidak boleh negatif." };
    const res = await upsertRow("services", row, (d) => ({ ...d, services: replaceById(d.services, row).sort((a, b) => a.sort_order - b.sort_order) }));
    if (!res.ok && !isDemo && /description|category|unit|column|schema cache/i.test(res.error || "")) {
      return {
        ok: false,
        error: "Kolom baru jasa (description/category/unit) belum ada di database. Jalankan SQL ALTER TABLE services di Supabase SQL Editor (lihat supabase/schema.sql), lalu coba simpan lagi.",
      };
    }
    return { ...res, id: row.id };
  };

  const saveSettings: Store["saveSettings"] = async (patch) => {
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

  const demoCreateUser: Store["demoCreateUser"] = async (name, email, password, role) => {
    const users = loadDemoUsers();
    const clean = email.trim().toLowerCase();
    if (users.some((u) => u.email === clean)) return { ok: false, error: "Email sudah terdaftar." };
    if (password.length < 6) return { ok: false, error: "Kata sandi minimal 6 karakter." };
    const created: DemoUser = { id: uid(), name: name.trim(), email: clean, role, is_active: true, created_at: new Date().toISOString(), password };
    const next = [...users, created];
    try { localStorage.setItem(USERS_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
    persistDemo({ ...dbRef.current, profiles: next.map(({ password: _p, ...p }) => p) });
    return { ok: true };
  };

  const demoUpdateUser: Store["demoUpdateUser"] = async (id, patch) => {
    const users = loadDemoUsers().map((u) => (u.id === id ? { ...u, ...patch, password: patch.password || u.password } : u));
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch { /* abaikan */ }
    persistDemo({ ...dbRef.current, profiles: users.map(({ password: _p, ...p }) => p) });
    if (user?.id === id) {
      const me = users.find((u) => u.id === id);
      if (me) { const { password: _p, ...profile } = me; setUser(profile); }
    }
    return { ok: true };
  };

  const refreshProfiles = useCallback(async () => { await reload(); }, [reload]);

  const value = useMemo<Store>(() => ({
    ready, isDemo, user, db, login, register, logout, reload,
    saveClient, saveProduct, saveWork, deleteWork, createInvoice, addPayment, deletePayment,
    setInvoiceStatus, deleteInvoice, setShare, saveService, saveSettings,
    demoCreateUser, demoUpdateUser, refreshProfiles,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ready, isDemo, user, db]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore harus dipakai di dalam <StoreProvider>.");
  return ctx;
}

export function invoiceSummary(db: DB, inv: Invoice) {
  const items = db.items.filter((i) => i.invoice_id === inv.id);
  const payments = db.payments.filter((p) => p.invoice_id === inv.id);
  const total = invoiceTotal(inv, items);
  const paid = paidTotal(payments);
  return { items, payments, total, paid, remaining: Math.max(total - paid, 0), status: deriveStatus(inv, items, payments) };
}
