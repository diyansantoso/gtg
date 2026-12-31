"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cx } from "../lib/utils";
import { useStore } from "../lib/store";
import { loadThemePreference, saveServerThemePreference, saveThemePreference } from "../lib/theme";

/** Tombol pengalih mode gelap/terang. Pilihan tersimpan per akun
 *  (localStorage + server user_preferences Tahap F); sebelum ada
 *  pilihan, mengikuti preferensi sistem (skrip awal app/layout.tsx).
 *  Sinkron server di sini usaha terbaik tanpa notice: notice resmi
 *  ada di Pengaturan > Simpan Preferensi. */
export function ThemeToggle({ className }: { className?: string }) {
  const { user } = useStore();
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !(dark ?? document.documentElement.classList.contains("dark"));
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("gtg-theme", next ? "dark" : "light"); } catch { /* abaikan */ }
    // Sinkronkan preferensi Profil akun agar tidak tertimpa saat login ulang.
    if (user) {
      const pref = { ...loadThemePreference(user.id), mode: next ? "dark" as const : "light" as const };
      saveThemePreference(user.id, pref);
      void saveServerThemePreference(user.id, pref);
    }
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
