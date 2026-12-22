/**
 * Preferensi tampilan personal (tahap visual Prototype 02).
 *
 * Font (Inter bawaan / Plus Jakarta Sans / IBM Plex Sans), mode
 * Light/Dark/Ikuti Sistem + palet warna dipilih per akun di
 * Profil akun (Pengaturan), disimpan di localStorage browser dengan
 * kunci terpisah per pengguna. Tema ini HANYA mengubah chrome
 * aplikasi (sidebar/header/kartu/tombol aksen lewat CSS variables
 * --gtg-* di globals.css); kop dokumen, tautan publik, email, logo,
 * dan izin tidak berubah.
 */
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

export function loadThemePreference(userId: string): ThemePreference {
  try {
    const raw = localStorage.getItem(prefKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThemePreference>;
      return {
        mode: MODES.includes(parsed.mode as ThemeMode) ? (parsed.mode as ThemeMode) : DEFAULT_THEME.mode,
        palette: PALETTES.some((p) => p.id === parsed.palette) ? (parsed.palette as PaletteId) : DEFAULT_THEME.palette,
        font: FONTS.some((f) => f.id === parsed.font) ? (parsed.font as FontId) : DEFAULT_THEME.font,
      };
    }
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
