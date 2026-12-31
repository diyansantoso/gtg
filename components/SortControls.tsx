"use client";

/**
 * Kontrol urut (sort) bersama semua halaman daftar (Tahap J).
 *
 * Satu pola konsisten seperti File Explorer Windows:
 * - Desktop tabel: judul kolom bisa diklik (SortableTh), klik
 *   lagi membalik arah, panah SVG jelas, kolom aktif ditandai,
 *   aria-sort terpasang, tombol asli jadi keyboard bisa.
 * - HP kartu/daftar/papan: menu "Urutkan" ringkas (SortMenu)
 *   dengan pilihan kolom yang sama; ketuk kolom mengurutkan
 *   naik, ketuk lagi membalik. Satu layar satu keputusan.
 * - "Urutan bawaan" selalu pilihan pertama: urutan kerja halaman
 *   sekarang, tidak pernah berubah diam-diam.
 *
 * Pilihan diingat per akun: salinan cepat localStorage per
 * user-id + salinan resmi kolom jsonb sort_preferences di tabel
 * user_preferences (RLS baris sendiri, fondasi Tahap F). Sebelum
 * SQL supabase/sort-preferensi-per-akun.sql dijalankan, pilihan
 * tetap tersimpan di perangkat ini dan menu menyebut sinkron
 * antarperangkat belum aktif. Gagal server tidak menghilangkan
 * pilihan dan tidak mengunci halaman.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, History } from "lucide-react";
import { useStore } from "../lib/store";
import { getSupabase } from "../lib/supabase";
import {
  normalizeSortPreferences, sortDirectionLabel, toggleSort, validSortState,
  type SortColumn, type SortPreferences, type SortState,
} from "../lib/sort";
import { cx } from "../lib/utils";

export type SortSyncStatus = "server" | "perangkat" | "demo" | "gagal";

function localKey(userId: string | null): string {
  return `gtg-sort-pref:${userId || "tamu"}`;
}

function readLocalMap(userId: string | null): SortPreferences {
  try {
    const raw = localStorage.getItem(localKey(userId));
    return raw ? normalizeSortPreferences(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

function writeLocalMap(userId: string | null, map: SortPreferences): void {
  try {
    localStorage.setItem(localKey(userId), JSON.stringify(map));
  } catch { /* abaikan: pilihan tetap berlaku sesi ini */ }
}

function isMissingSortColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const text = `${error.code || ""} ${error.message || ""}`.toLowerCase();
  return text.includes("sort_preferences")
    || text.includes("user_preferences")
    || text.includes("42703")
    || text.includes("42p01")
    || text.includes("pgrst204")
    || text.includes("pgrst205")
    || text.includes("schema cache");
}

export interface SortPreference<T> {
  /** Pilihan aktif halaman ini; null = urutan bawaan. */
  sort: SortState | null;
  /** Klik judul kolom / pilihan menu: naik, klik lagi turun. */
  toggle: (key: string) => void;
  /** Kembali ke urutan bawaan halaman. */
  reset: () => void;
  syncStatus: SortSyncStatus | null;
  /** Notice hasil simpan di dekat tombol Urutkan. */
  notice: string;
}

/**
 * Pilihan sort satu halaman, diingat per akun.
 * pageKey stabil per halaman (cth. "invoice"); columns dipakai
 * memvalidasi pilihan tersimpan agar kolom yang sudah tidak ada
 * tidak mengurutkan diam-diam.
 */
export function useSortPreference<T>(
  pageKey: string,
  columns: readonly SortColumn<T>[],
): SortPreference<T> {
  const { user } = useStore();
  const userId = user?.id || null;
  const [sort, setSort] = useState<SortState | null>(null);
  const [syncStatus, setSyncStatus] = useState<SortSyncStatus | null>(null);
  const [notice, setNotice] = useState("");
  const touchedRef = useRef(false);
  const columnsRef = useRef(columns);
  columnsRef.current = columns;

  // Salinan perangkat tampil duluan (tanpa kedip urutan bawaan),
  // lalu salinan resmi akun dari server menang bila ada.
  useEffect(() => {
    touchedRef.current = false;
    const local = readLocalMap(userId);
    setSort(validSortState(local[pageKey], columnsRef.current));
    if (!userId) return;
    const sb = getSupabase();
    if (!sb) {
      setSyncStatus("demo");
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const { data, error } = await sb
          .from("user_preferences")
          .select("sort_preferences")
          .eq("user_id", userId)
          .maybeSingle();
        if (!alive) return;
        if (error) {
          setSyncStatus(isMissingSortColumn(error) ? "perangkat" : "gagal");
          return;
        }
        setSyncStatus("server");
        const serverMap = normalizeSortPreferences(data?.sort_preferences);
        if (touchedRef.current) return;
        if (pageKey in serverMap) {
          const merged = { ...readLocalMap(userId), ...serverMap };
          writeLocalMap(userId, merged);
          setSort(validSortState(serverMap[pageKey], columnsRef.current));
        }
      } catch {
        if (alive) setSyncStatus("gagal");
      }
    })();
    return () => { alive = false; };
  }, [pageKey, userId]);

  const choose = useCallback((next: SortState | null, label: string) => {
    touchedRef.current = true;
    setSort(next);
    // Baca-ubah-tulis peta bersama: halaman lain yang pilihan
    // sort-nya baru diubah tidak tertimpa salinan lama hook ini.
    const map = { ...readLocalMap(userId), [pageKey]: next };
    writeLocalMap(userId, map);
    setNotice(label);
    if (!userId) return;
    const sb = getSupabase();
    if (!sb) {
      setSyncStatus("demo");
      return;
    }
    void (async () => {
      try {
        const { error } = await sb.from("user_preferences").upsert(
          { user_id: userId, sort_preferences: map },
          { onConflict: "user_id" },
        );
        if (error) {
          setSyncStatus(isMissingSortColumn(error) ? "perangkat" : "gagal");
          setNotice(isMissingSortColumn(error)
            ? `${label} Tersimpan di perangkat ini; sinkron antarperangkat aktif sesudah SQL sort-preferensi-per-akun dijalankan sekali.`
            : `${label} Tersimpan di perangkat ini, sinkron ke server gagal. Periksa koneksi lalu pilih lagi.`);
        } else {
          setSyncStatus("server");
          setNotice(`${label} Tersimpan untuk akun ini.`);
        }
      } catch {
        setSyncStatus("gagal");
        setNotice(`${label} Tersimpan di perangkat ini, sinkron ke server gagal. Periksa koneksi lalu pilih lagi.`);
      }
    })();
  }, [pageKey, userId]);

  const toggle = useCallback((key: string) => {
    const column = columnsRef.current.find((c) => c.key === key);
    if (!column) return;
    const next = toggleSort(sort, key);
    choose(next, `Diurutkan: ${column.label} (${sortDirectionLabel(column, next.dir).toLowerCase()}).`);
  }, [choose, sort]);

  const reset = useCallback(() => {
    choose(null, "Kembali ke urutan bawaan.");
  }, [choose]);

  // Notice dekat tombol hilang sendiri; pilihan aktif tetap
  // terlihat pada label tombol dan tanda di menu/kolom.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  return { sort, toggle, reset, syncStatus, notice };
}

/** Menu "Urutkan" ringkas untuk HP kartu dan semua model tampilan. */
export function SortMenu<T>({
  label, columns, sort, onToggle, onReset, hint, notice, syncStatus, className,
}: {
  /** Nama halaman untuk aria, cth. "Invoice". */
  label: string;
  columns: readonly SortColumn<T>[];
  sort: SortState | null;
  onToggle: (key: string) => void;
  onReset: () => void;
  /** Penjelasan kelompok yang dipertahankan, bila ada. */
  hint?: string;
  notice?: string;
  syncStatus?: SortSyncStatus | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = sort ? columns.find((c) => c.key === sort.key) : undefined;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const itemCls = (selected: boolean) => cx(
    "flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left transition",
    selected
      ? "gtg-accent-soft-bg text-navy-700 dark:text-slate-50"
      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
  );

  return (
    <div ref={ref} className={cx("relative shrink-0", className)}>
      <button type="button" onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu" aria-expanded={open}
        aria-label={active && sort
          ? `Urutkan ${label}: sekarang ${active.label} ${sortDirectionLabel(active, sort.dir)}. Ketuk untuk mengganti.`
          : `Urutkan ${label}: sekarang urutan bawaan. Ketuk untuk memilih.`}
        title={active && sort
          ? `Urutan: ${active.label} (${sortDirectionLabel(active, sort.dir)})`
          : "Urutan bawaan"}
        className={cx(
          "inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-sm font-bold transition",
          open || active
            ? "border-transparent gtg-accent-soft-bg gtg-accent-text ring-2 ring-[var(--gtg-accent)]"
            : "border-slate-300 bg-white/60 text-slate-600 hover:border-brand/50 hover:text-brand dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:text-sky2",
        )}>
        <ArrowUpDown className="h-4 w-4 shrink-0" aria-hidden />
        <span>Urutkan</span>
        {active && sort && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <span className="max-w-[9rem] truncate font-extrabold">{active.label}</span>
            {sort.dir === "naik"
              ? <ArrowUp className="h-4 w-4 shrink-0" aria-hidden />
              : <ArrowDown className="h-4 w-4 shrink-0" aria-hidden />}
          </span>
        )}
      </button>

      {notice && !open && (
        <p role="status"
          className="sort-pop absolute right-0 top-full z-40 mt-1.5 w-max max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold leading-snug text-slate-600 shadow-lift dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          {notice}
        </p>
      )}

      {open && (
        <div role="menu" aria-label={`Pilih urutan ${label}`}
          className="sort-pop absolute right-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift dark:border-slate-700 dark:bg-slate-900">
          <p className="px-4 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            Urutkan {label}
          </p>
          <button type="button" role="menuitemradio" aria-checked={!sort}
            onClick={() => { onReset(); setOpen(false); }}
            className={itemCls(!sort)}>
            <History className={cx("h-5 w-5 shrink-0", !sort ? "gtg-accent-text" : "text-slate-400 dark:text-slate-500")} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight">Urutan bawaan</span>
              <span className="block text-xs text-slate-400 dark:text-slate-500">urutan kerja seperti sekarang</span>
            </span>
            {!sort && <Check className="h-4 w-4 shrink-0 gtg-accent-text" aria-hidden />}
          </button>
          {columns.map((column) => {
            const selected = sort?.key === column.key;
            const dir = selected && sort ? sort.dir : "naik";
            return (
              <button key={column.key} type="button" role="menuitemradio" aria-checked={selected}
                aria-label={`Urutkan ${column.label}, ${selected
                  ? `sekarang ${sortDirectionLabel(column, dir)}, ketuk untuk membalik`
                  : sortDirectionLabel(column, "naik")}`}
                onClick={() => { onToggle(column.key); setOpen(false); }}
                className={itemCls(selected)}>
                {selected
                  ? (dir === "naik"
                    ? <ArrowUp className="h-5 w-5 shrink-0 gtg-accent-text" aria-hidden />
                    : <ArrowDown className="h-5 w-5 shrink-0 gtg-accent-text" aria-hidden />)
                  : <ArrowUpDown className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold leading-tight">{column.label}</span>
                  <span className="block text-xs text-slate-400 dark:text-slate-500">
                    {selected
                      ? `${sortDirectionLabel(column, dir)} · ketuk lagi untuk membalik`
                      : sortDirectionLabel(column, "naik")}
                  </span>
                </span>
                {selected && <Check className="h-4 w-4 shrink-0 gtg-accent-text" aria-hidden />}
              </button>
            );
          })}
          {(hint || syncStatus === "perangkat" || syncStatus === "demo" || syncStatus === "gagal") && (
            <p className="border-t border-slate-100 px-4 py-2.5 text-xs leading-relaxed text-slate-400 dark:border-slate-800 dark:text-slate-500">
              {hint}
              {hint && " "}
              {syncStatus === "perangkat" && "Pilihan tersimpan di perangkat ini; sinkron antarperangkat aktif sesudah SQL sort-preferensi-per-akun dijalankan sekali."}
              {syncStatus === "demo" && "Mode demo: pilihan tersimpan di perangkat ini saja."}
              {syncStatus === "gagal" && "Sinkron ke server gagal; pilihan tetap tersimpan di perangkat ini."}
            </p>
          )}
          <div className="h-1.5" />
        </div>
      )}
    </div>
  );
}

/**
 * Judul kolom tabel yang bisa diklik untuk mengurutkan.
 * aria-sort pada th, tombol asli untuk keyboard, panah SVG
 * menunjukkan arah, kolom aktif berwarna aksen GTG.
 */
export function SortableTh<T>({
  column, sort, onToggle, className, darkHeader = false,
}: {
  column: SortColumn<T>;
  sort: SortState | null;
  onToggle: (key: string) => void;
  /** Lebar/sembunyi/penjajaran th dari halaman. */
  className?: string;
  /** Kepala tabel navy (katalog): teks putih. */
  darkHeader?: boolean;
}) {
  const active = sort?.key === column.key;
  const nextDir = active && sort?.dir === "naik" ? "turun" : "naik";
  return (
    <th scope="col"
      aria-sort={active ? (sort?.dir === "naik" ? "ascending" : "descending") : undefined}
      className={cx("px-2 py-1.5 font-extrabold", className)}>
      <button type="button" onClick={() => onToggle(column.key)}
        aria-label={`Urutkan ${column.label}: ${sortDirectionLabel(column, nextDir)}`}
        title={`Klik untuk urut ${column.label.toLowerCase()} (${sortDirectionLabel(column, nextDir).toLowerCase()})`}
        className={cx(
          "group inline-flex min-h-[44px] w-full items-center gap-1 rounded-lg px-1.5 py-2 text-left uppercase tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gtg-accent)]",
          column.alignRight && "flex-row-reverse text-right",
          active
            ? darkHeader
              ? "bg-white/15 text-white"
              : "gtg-accent-soft-bg gtg-accent-text"
            : darkHeader
              ? "text-white hover:bg-white/10"
              : "hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200",
        )}>
        <span className="min-w-0 flex-1 break-words leading-tight">{column.label}</span>
        {active
          ? (sort?.dir === "naik"
            ? <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
            : <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden />)
          : <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-40 transition group-hover:opacity-80" aria-hidden />}
      </button>
    </th>
  );
}
