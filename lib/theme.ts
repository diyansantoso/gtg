/**
 * Preferensi tampilan personal (tahap visual Prototype 02,
 * sinkron per akun Tahap F).
 *
 * Font (Inter bawaan / Plus Jakarta Sans / IBM Plex Sans), mode
 * Light/Dark/Ikuti Sistem + palet warna dipilih per akun di
 * Profil akun (Pengaturan). Salinan cepat di localStorage browser
 * dengan kunci terpisah per pengguna (anti-kedip + tetap jalan
 * offline), dan salinan resmi per akun di tabel user_preferences
 * Supabase (RLS hanya baris sendiri) agar mengikuti akun saat
 * ganti HP/browser. Sebelum SQL supabase/preferensi-per-akun.sql
 * dijalankan, aplikasi aman memakai localStorage saja dan
 * Pengaturan menampilkan notice sinkron belum aktif.
 * Tema ini HANYA mengubah chrome aplikasi (sidebar/header/kartu/
 * tombol aksen lewat CSS variables --gtg-* di globals.css); kop
 * dokumen, tautan publik, email, logo, dan izin tidak berubah.
 */
import { getSupabase } from "./supabase";
export type ThemeMode = "light" | "dark" | "system";
export type PaletteId = "navy-royal" | "slate-teal" | "indigo-violet" | "graphite-orange";
export type FontId = "inter" | "jakarta" | "plex";

export interface ThemePreference { mode: ThemeMode; palette: PaletteId; font: FontId; }

export const DEFAULT_THEME: ThemePreference = { mode: "system", palette: "navy-royal", font: "inter" };

export const FONTS: Array<{ id: FontId; label: string; hint: string; sampleClass: string }> = [
  { id: "inter", label: "Inter", hint: "Direkomendasikan — bersih, profesional, angka tabular rapi", sampleClass: "gtg-font-sample-inter" },
  { id: "jakarta", label: "Plus Jakarta Sans", hint: "Alternatif Indonesia — lebih ramah dan berkarakter lokal", sampleClass: "gtg-font-sample-jakarta" },
  { id: "plex", label: "IBM Plex Sans", hint: "Teknis — kesan engineering kuat, mudah dibaca", sampleClass: "gtg-font-sample-plex" },
];

export const PALETTES: Array<{
  id: PaletteId; label: string; hint: string;
  sidebar: string; accent: string; accent2: string; soft: string;
}> = [
  { id: "navy-royal", label: "Navy & Royal Blue", hint: "Bawaan GTG", sidebar: "#0a1829", accent: "#2563eb", accent2: "#14b8a6", soft: "#dbeafe" },
  { id: "slate-teal", label: "Slate & Teal", hint: "Preset", sidebar: "#1e293b", accent: "#0f766e", accent2: "#2dd4bf", soft: "#ccfbf1" },
  { id: "indigo-violet", label: "Indigo & Violet", hint: "Preset", sidebar: "#312e81", accent: "#7c3aed", accent2: "#a78bfa", soft: "#ede9fe" },
  { id: "graphite-orange", label: "Graphite & Orange", hint: "Preset", sidebar: "#27272a", accent: "#ea580c", accent2: "#fb923c", soft: "#ffedd5" },
];

const MODES: ThemeMode[] = ["light", "dark", "system"];

function prefKey(userId: string): string {
  return `gtg-theme-pref:${userId}`;
}

/** Nilai tidak dikenal (data lama/rusak) kembali ke bawaan GTG. */
export function normalizeThemePreference(
  value: Partial<ThemePreference> | null | undefined,
): ThemePreference {
  return {
    mode: MODES.includes(value?.mode as ThemeMode) ? (value!.mode as ThemeMode) : DEFAULT_THEME.mode,
    palette: PALETTES.some((p) => p.id === value?.palette) ? (value!.palette as PaletteId) : DEFAULT_THEME.palette,
    font: FONTS.some((f) => f.id === value?.font) ? (value!.font as FontId) : DEFAULT_THEME.font,
  };
}

export function loadThemePreference(userId: string): ThemePreference {
  try {
    const raw = localStorage.getItem(prefKey(userId));
    if (raw) return normalizeThemePreference(JSON.parse(raw) as Partial<ThemePreference>);
    // Migrasi pilihan lama tombol gelap/terang ("gtg-theme").
    const legacy = localStorage.getItem("gtg-theme");
    if (legacy === "dark" || legacy === "light") return { mode: legacy, palette: DEFAULT_THEME.palette, font: DEFAULT_THEME.font };
  } catch { /* abaikan */ }
  return { ...DEFAULT_THEME };
}

export function saveThemePreference(userId: string, pref: ThemePreference): void {
  try {
    localStorage.setItem(prefKey(userId), JSON.stringify(pref));
    // Kunci umum dipakai skrip awal layout agar tidak berkedip dan
    // tombol gelap/terang lama tetap sinkron.
    localStorage.setItem("gtg-palette", pref.palette);
    localStorage.setItem("gtg-font", pref.font);
    if (pref.mode === "system") localStorage.removeItem("gtg-theme");
    else localStorage.setItem("gtg-theme", pref.mode);
  } catch { /* abaikan */ }
}

export function resolveDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Terapkan preferensi ke dokumen (kelas dark + data-palette + data-font). */
export function applyThemePreference(pref: ThemePreference): void {
  const root = document.documentElement;
  root.classList.toggle("dark", resolveDark(pref.mode));
  root.dataset.palette = pref.palette;
  root.dataset.font = pref.font;
}

/** Hasil sinkron preferensi ke server, untuk notice di Pengaturan. */
export type ThemeSyncStatus =
  /** Tersimpan/terbaca dari user_preferences; mengikuti akun. */
  | "server"
  /** Tabel belum ada: SQL preferensi-per-akun belum dijalankan. */
  | "sql-belum"
  /** Mode demo / Supabase tidak terkonfigurasi: perangkat ini saja. */
  | "demo"
  /** Gagal jaringan/server lain: salinan perangkat tetap dipakai. */
  | "gagal";

function isMissingPreferencesTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const text = `${error.code || ""} ${error.message || ""}`.toLowerCase();
  return text.includes("user_preferences")
    || text.includes("42p01")
    || text.includes("pgrst205")
    || text.includes("schema cache");
}

/**
 * Baca preferensi resmi akun dari server. pref null berarti akun
 * belum pernah menyimpan ke server (pakai salinan perangkat).
 * Tidak pernah melempar error: kegagalan dilaporkan lewat status.
 */
export async function fetchServerThemePreference(
  userId: string,
): Promise<{ pref: ThemePreference | null; status: ThemeSyncStatus }> {
  const sb = getSupabase();
  if (!sb) return { pref: null, status: "demo" };
  try {
    const { data, error } = await sb
      .from("user_preferences")
      .select("theme_mode, palette, font")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { pref: null, status: isMissingPreferencesTable(error) ? "sql-belum" : "gagal" };
    if (!data) return { pref: null, status: "server" };
    return {
      pref: normalizeThemePreference({
        mode: data.theme_mode as ThemeMode,
        palette: data.palette as PaletteId,
        font: data.font as FontId,
      }),
      status: "server",
    };
  } catch {
    return { pref: null, status: "gagal" };
  }
}

/**
 * Simpan preferensi akun ke server (upsert baris sendiri; RLS
 * menolak baris akun lain). Salinan perangkat disimpan pemanggil
 * lebih dulu agar pilihan tidak hilang bila server gagal.
 */
export async function saveServerThemePreference(
  userId: string,
  pref: ThemePreference,
): Promise<ThemeSyncStatus> {
  const sb = getSupabase();
  if (!sb) return "demo";
  try {
    const { error } = await sb.from("user_preferences").upsert(
      {
        user_id: userId,
        theme_mode: pref.mode,
        palette: pref.palette,
        font: pref.font,
      },
      { onConflict: "user_id" },
    );
    if (error) return isMissingPreferencesTable(error) ? "sql-belum" : "gagal";
    return "server";
  } catch {
    return "gagal";
  }
}
