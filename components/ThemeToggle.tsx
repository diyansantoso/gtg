"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cx } from "../lib/utils";

/** Tombol pengalih mode gelap/terang. Pilihan tersimpan di localStorage
 *  ("gtg-theme"); sebelum ada pilihan, mengikuti preferensi sistem
 *  (diterapkan skrip awal di app/layout.tsx). */
export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !(dark ?? document.documentElement.classList.contains("dark"));
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("gtg-theme", next ? "dark" : "light"); } catch { /* abaikan */ }
    setDark(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
      title={dark ? "Mode terang" : "Mode gelap"}
      className={cx(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/70 dark:bg-slate-800/60 text-slate-600 shadow-card transition hover:border-brand/40 hover:text-brand dark:border-slate-700 dark:bg-slate-900/70 dark:text-amber-300 dark:shadow-card-dark dark:hover:text-amber-200",
        className,
      )}
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
