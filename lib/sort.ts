/**
 * Logika urut (sort) bersama semua halaman daftar (Tahap J).
 *
 * Pola seperti File Explorer Windows: klik judul kolom mengurutkan
 * naik, klik lagi membalik turun, panah menunjukkan arah, kolom
 * aktif ditandai. Di HP kartu ada menu "Urutkan" dengan pilihan
 * kolom yang sama. Satu definisi kolom per halaman dipakai dua
 * permukaan itu, jadi hasilnya selalu sama.
 *
 * Aturan yang dijaga di sini:
 * - Bawaan (state null) berarti urutan kerja halaman sekarang,
 *   tidak diubah sama sekali. Pilihan "Urutan bawaan" selalu ada.
 * - Nilai kosong (null/undefined/teks kosong/angka tidak valid)
 *   selalu di belakang, naik maupun turun.
 * - Teks dibandingkan bahasa Indonesia, angka di dalam teks
 *   dibandingkan sebagai angka (cth. "INV/00092" sebelum
 *   "INV/00101", "Kabel 2m" sebelum "Kabel 10m").
 * - Tanggal ISO (YYYY-MM-DD, boleh diikuti jam) dibandingkan
 *   kronologis. Tanggal kosong/tidak valid di belakang.
 * - Urutan stabil: nilai yang sama mempertahankan urutan bawaan
 *   halaman, jadi sort tidak mengacak baris yang setara.
 * - Sort diterapkan sesudah filter/pencarian oleh pemanggil;
 *   kelompok yang bermakna (Terlewat/Hari Ini, kolom papan status)
 *   dipertahankan pemanggil dengan mengurutkan di dalam kelompok.
 */

export type SortDirection = "naik" | "turun";

/** Pilihan sort satu halaman. null = urutan bawaan halaman. */
export interface SortState {
  key: string;
  dir: SortDirection;
}

export type SortValue = string | number | null | undefined;

export interface SortColumn<T> {
  /** Kunci stabil, disimpan di preferensi akun. Jangan diganti. */
  key: string;
  /** Judul kolom / nama pilihan di menu Urutkan. */
  label: string;
  /** Nilai pembanding baris ini untuk kolom tersebut. */
  value: (row: T) => SortValue;
  /** Jenis nilai; menentukan perbandingan + label arah bawaan. */
  kind?: "teks" | "angka" | "tanggal";
  /** Label arah naik di menu, cth. "Terlama dulu". */
  ascLabel?: string;
  /** Label arah turun di menu, cth. "Terbaru dulu". */
  descLabel?: string;
  /** Rata kanan untuk kolom angka di tabel. */
  alignRight?: boolean;
}

const collator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });

function isEmptyValue(value: SortValue): boolean {
  if (value == null) return true;
  if (typeof value === "number") return !Number.isFinite(value);
  return value.trim() === "";
}

/** Waktu dari teks tanggal ISO; null bila kosong/tidak valid. */
function dateTimeOf(value: SortValue): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const text = value.trim();
  // Tanggal saja diperlakukan tengah malam lokal agar tidak geser hari.
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00`).getTime()
    : new Date(text).getTime();
  return Number.isFinite(time) ? time : null;
}

/**
 * Bandingkan dua nilai kolom (arah naik). Nilai kosong selalu
 * lebih besar agar jatuh di belakang; pembalik arah di sortRows
 * tidak membalik posisi kosong.
 */
export function compareSortValues(
  a: SortValue,
  b: SortValue,
  kind: SortColumn<unknown>["kind"] = "teks",
): number {
  const aEmpty = kind === "tanggal" ? dateTimeOf(a) == null : isEmptyValue(a);
  const bEmpty = kind === "tanggal" ? dateTimeOf(b) == null : isEmptyValue(b);
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  if (kind === "tanggal") {
    const diff = (dateTimeOf(a) as number) - (dateTimeOf(b) as number);
    return diff === 0 ? 0 : diff < 0 ? -1 : 1;
  }
  if (kind === "angka" || (typeof a === "number" && typeof b === "number")) {
    const na = typeof a === "number" ? a : Number(String(a).replace(/[^\d.-]/g, ""));
    const nb = typeof b === "number" ? b : Number(String(b).replace(/[^\d.-]/g, ""));
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return na === nb ? 0 : na < nb ? -1 : 1;
    }
  }
  return collator.compare(String(a), String(b));
}

/**
 * Urutkan salinan baris menurut pilihan sort. State null atau
 * kunci tidak dikenal mengembalikan urutan apa adanya (bawaan).
 */
export function sortRows<T>(
  rows: readonly T[],
  columns: readonly SortColumn<T>[],
  state: SortState | null,
): T[] {
  if (!state) return [...rows];
  const column = columns.find((c) => c.key === state.key);
  if (!column) return [...rows];
  const sign = state.dir === "turun" ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index, value: column.value(row) }))
    .sort((a, b) => {
      const aEmpty = column.kind === "tanggal"
        ? dateTimeOf(a.value) == null
        : isEmptyValue(a.value);
      const bEmpty = column.kind === "tanggal"
        ? dateTimeOf(b.value) == null
        : isEmptyValue(b.value);
      // Kosong selalu di belakang, tidak ikut terbalik arah.
      if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
      const cmp = compareSortValues(a.value, b.value, column.kind);
      if (cmp !== 0) return cmp * sign;
      return a.index - b.index;
    })
    .map((entry) => entry.row);
}

/**
 * Klik judul kolom / pilihan menu: kolom baru mulai naik,
 * kolom yang sama membalik arah. Kembali ke bawaan lewat
 * pilihan "Urutan bawaan", bukan klik ketiga yang membingungkan.
 */
export function toggleSort(state: SortState | null, key: string): SortState {
  if (state && state.key === key) {
    return { key, dir: state.dir === "naik" ? "turun" : "naik" };
  }
  return { key, dir: "naik" };
}

/** Label arah yang dibaca manusia untuk satu kolom. */
export function sortDirectionLabel<T>(
  column: SortColumn<T>,
  dir: SortDirection,
): string {
  if (dir === "naik") {
    return column.ascLabel
      || (column.kind === "tanggal" ? "Terlama dulu"
        : column.kind === "angka" ? "Terkecil dulu" : "A ke Z");
  }
  return column.descLabel
    || (column.kind === "tanggal" ? "Terbaru dulu"
      : column.kind === "angka" ? "Terbesar dulu" : "Z ke A");
}

/**
 * Nilai peringkat status mengikuti urutan alur kerja, bukan abjad.
 * Status tidak dikenal jatuh di belakang status yang dikenal.
 */
export function statusRank(order: readonly string[], value: string | null | undefined): number {
  const index = value ? order.indexOf(value) : -1;
  return index === -1 ? order.length : index;
}

/** Bentuk tersimpan: { "invoice": {key, dir}, "jadwal": null, ... } */
export type SortPreferences = Record<string, SortState | null>;

/** Bersihkan data tersimpan (lama/rusak) menjadi preferensi aman. */
export function normalizeSortPreferences(raw: unknown): SortPreferences {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: SortPreferences = {};
  for (const [page, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value == null) {
      result[page] = null;
      continue;
    }
    if (typeof value !== "object") continue;
    const { key, dir } = value as { key?: unknown; dir?: unknown };
    if (typeof key === "string" && key && (dir === "naik" || dir === "turun")) {
      result[page] = { key, dir };
    }
  }
  return result;
}

/** Pilihan tersimpan hanya dipakai bila kolomnya masih ada. */
export function validSortState<T>(
  state: SortState | null | undefined,
  columns: readonly SortColumn<T>[],
): SortState | null {
  if (!state) return null;
  return columns.some((c) => c.key === state.key) ? state : null;
}
