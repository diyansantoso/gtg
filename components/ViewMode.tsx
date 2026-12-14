"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Columns3, LayoutGrid, LayoutList, Rows3, Square } from "lucide-react";
import { cx } from "../lib/utils";

/** Model tampilan daftar. "kartu" adalah tampilan bawaan seperti sebelumnya. */
export type ViewMode = "kartu" | "daftar" | "tabel" | "kartu-besar" | "papan";

export const VIEW_MODES: { value: ViewMode; label: string; hint: string; icon: typeof LayoutGrid }[] = [
  { value: "kartu", label: "Kartu", hint: "seperti sekarang", icon: LayoutGrid },
  { value: "daftar", label: "Daftar ringkas", hint: "baris padat", icon: LayoutList },
  { value: "tabel", label: "Tabel", hint: "kolom rapi", icon: Rows3 },
  { value: "kartu-besar", label: "Kartu besar", hint: "lebih lega", icon: Square },
];

/** Model khusus Pekerjaan: papan proses kerja + model daftar lain. */
export const PEKERJAAN_VIEW_MODES: typeof VIEW_MODES = [
  { value: "papan", label: "Papan proses kerja", hint: "Menunggu · Proses · Selesai", icon: Columns3 },
  ...VIEW_MODES.filter((m) => m.value !== "kartu"),
];

const isViewMode = (v: string | null): v is ViewMode =>
  v === "kartu" || v === "daftar" || v === "tabel" || v === "kartu-besar" || v === "papan";

/** Pilihan model tampilan tersimpan per menu di localStorage. */
export function useViewMode(menu: string, opts?: { defaultMode?: ViewMode; modes?: typeof VIEW_MODES }): [ViewMode, (m: ViewMode) => void] {
  const key = `gtg-view-${menu}`;
  const allowed = (opts?.modes || VIEW_MODES).map((m) => m.value);
  const [mode, setModeState] = useState<ViewMode>(opts?.defaultMode || "kartu");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (isViewMode(saved) && allowed.includes(saved)) setModeState(saved);
    } catch { /* abaikan */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const setMode = (m: ViewMode) => {
    setModeState(m);
    try { localStorage.setItem(key, m); } catch { /* abaikan */ }
  };
  return [mode, setMode];
}

/** Satu ikon di kanan atas daftar; diketuk muncul pilihan model tampilan. */
export function ViewModePicker({ mode, onChange, label, modes = VIEW_MODES }: {
  mode: ViewMode;
  onChange: (m: ViewMode) => void;
  label: string;
  modes?: typeof VIEW_MODES;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = modes.find((m) => m.value === mode) || modes[0];
  const ActiveIcon = active.icon;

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

  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu" aria-expanded={open}
        aria-label={`Model tampilan ${label}: ${active.label}. Ketuk untuk mengganti.`}
        title={`Model tampilan: ${active.label}`}
        className={cx(
          "inline-flex h-12 w-12 items-center justify-center rounded-2xl border transition",
          open
            ? "border-brand bg-brand/10 text-brand dark:text-sky2"
            : "border-slate-300 bg-white/60 text-slate-600 hover:border-brand/50 hover:text-brand dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:text-sky2",
        )}>
        <ActiveIcon className="h-5 w-5" />
      </button>
      {open && (
        <div role="menu" aria-label={`Pilih model tampilan ${label}`}
          className="absolute right-0 top-full z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift dark:border-slate-700 dark:bg-slate-900">
          <p className="px-4 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            Model tampilan
          </p>
          {modes.map((m) => {
            const Icon = m.icon;
            const selected = m.value === mode;
            return (
              <button key={m.value} type="button" role="menuitemradio" aria-checked={selected}
                onClick={() => { onChange(m.value); setOpen(false); }}
                className={cx(
                  "flex min-h-[48px] w-full items-center gap-3 px-4 py-2.5 text-left transition",
                  selected
                    ? "bg-brand/10 text-navy-700 dark:text-slate-50"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
                )}>
                <Icon className={cx("h-5 w-5 shrink-0", selected ? "text-brand dark:text-sky2" : "text-slate-400 dark:text-slate-500")} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-tight">{m.label}</span>
                  <span className="block text-xs text-slate-400 dark:text-slate-500">{m.hint}</span>
                </span>
                {selected && <Check className="h-4 w-4 shrink-0 text-brand dark:text-sky2" />}
              </button>
            );
          })}
          <div className="h-1.5" />
        </div>
      )}
    </div>
  );
}
