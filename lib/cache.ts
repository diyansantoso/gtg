"use client";

/**
 * Cache data terakhir (stale-while-revalidate):
 * data dari server terakhir disimpan di localStorage agar aplikasi
 * langsung tampil saat dibuka, lalu disegarkan dari server di latar.
 *
 * Keamanan:
 * - Cache terikat userId pemiliknya; user lain tidak pernah melihatnya.
 * - PIN tanda tangan, gambar tanda tangan, dan IP penanda tangan
 *   TIDAK pernah disimpan ke cache — status tanda tangan dan
 *   pembayaran selalu diambil segar dari server saat penyegaran.
 * - Cache dihapus saat keluar akun dan lewat tombol
 *   "Bersihkan Cache" di Pengaturan.
 */
import type { DB } from "./demo";

const DATA_CACHE_KEY = "gtg-data-cache-v1";
/** Cache lebih tua dari ini tidak dipakai (tetap menunggu server). */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface CachedData {
  userId: string;
  savedAt: number;
  db: DB;
}

/** Buang field sensitif tanda tangan sebelum disimpan ke cache. */
function sanitize(db: DB): DB {
  const strip = <T extends Record<string, unknown>>(row: T): T => ({
    ...row,
    sign_pin: null,
    signed_name: null,
    signed_company_name: null,
    signed_at: null,
    signature_data: null,
    sign_ip: null,
    sign_attempts: 0,
    sign_locked_until: null,
  });
  return {
    ...db,
    invoices: db.invoices.map((i) => strip(i as unknown as Record<string, unknown>) as unknown as typeof i),
    rabs: db.rabs.map((r) => strip(r as unknown as Record<string, unknown>) as unknown as typeof r),
    // Foto barang tidak ikut cache (besar); tampil lagi setelah segar.
    receipts: (db.receipts || []).map((r) => ({ ...strip(r as unknown as Record<string, unknown>), photo_data: null }) as unknown as typeof r),
    // PIN laporan hasil tidak masuk cache; foto demo (data URL) juga tidak.
    workReports: (db.workReports || []).map((r) => ({ ...r, sign_pin: null, pin_attempts: 0, pin_locked_until: null })),
    workProblemPhotos: (db.workProblemPhotos || []).map((ph) => ({
      ...ph, storage_path: ph.storage_path?.startsWith("data:") ? "" : ph.storage_path,
    })),
  };
}

export function saveDataCache(userId: string, db: DB): void {
  try {
    const payload: CachedData = { userId, savedAt: Date.now(), db: sanitize(db) };
    localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Kuota penuh / mode privat: cache hanya bonus, abaikan.
    try { localStorage.removeItem(DATA_CACHE_KEY); } catch { /* abaikan */ }
  }
}

export function loadDataCache(userId: string): DB | null {
  try {
    const raw = localStorage.getItem(DATA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedData;
    if (parsed.userId !== userId) return null;
    if (!parsed.savedAt || Date.now() - parsed.savedAt > MAX_AGE_MS) return null;
    if (!parsed.db || !Array.isArray(parsed.db.invoices)) return null;
    return parsed.db;
  } catch {
    return null;
  }
}

export function clearDataCache(): void {
  try { localStorage.removeItem(DATA_CACHE_KEY); } catch { /* abaikan */ }
}

/**
 * Bersihkan semua cache aplikasi: data terakhir + Cache Storage
 * service worker. Sesi login TIDAK disentuh. Service worker tetap
 * terdaftar dan akan mengisi ulang cache versi terbaru.
 */
export async function clearAllCaches(): Promise<void> {
  clearDataCache();
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("gtg-")).map((k) => caches.delete(k)));
    }
  } catch { /* abaikan */ }
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg) await reg.update();
    }
  } catch { /* abaikan */ }
}
