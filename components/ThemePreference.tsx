"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, Monitor, Moon, Sun } from "lucide-react";
import type { Profile } from "../lib/types";
import { cx } from "../lib/utils";
import {
  DEFAULT_THEME, FONTS, PALETTES, applyThemePreference, loadThemePreference, saveThemePreference,
  type FontId, type PaletteId, type ThemeMode, type ThemePreference as Pref,
} from "../lib/theme";
import { Card, CardBody, CardHeader } from "./ui";

const MODES: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Ikuti Sistem", icon: Monitor },
];

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "G";
}

/**
 * Profil akun + Preferensi tampilan: font Inter (bawaan) /
 * Plus Jakarta Sans / IBM Plex Sans, mode Light/Dark/Ikuti Sistem,
 * dan palet warna personal.
 * Pilihan tampil sebagai PRATINJAU langsung; Batal mengembalikan
 * tema tersimpan, Simpan Preferensi menyimpan per akun di browser.
 * Tidak mengubah dokumen resmi, portal pelanggan, email, atau izin.
 */
export function ThemePreference({ user }: { user: Profile }) {
  const [saved, setSaved] = useState<Pref>(DEFAULT_THEME);
  const [draft, setDraft] = useState<Pref>(DEFAULT_THEME);
  const [msg, setMsg] = useState("");
  const savedRef = useRef<Pref>(DEFAULT_THEME);
  const dirtyRef = useRef(false);

  useEffect(() => {
    const pref = loadThemePreference(user.id);
    savedRef.current = pref;
    setSaved(pref);
    setDraft(pref);
    applyThemePreference(pref);
  }, [user.id]);

  // Pergi dari halaman tanpa menyimpan: kembalikan tema tersimpan.
  useEffect(() => () => {
    if (dirtyRef.current) applyThemePreference(savedRef.current);
  }, []);

  const dirty = draft.mode !== saved.mode || draft.palette !== saved.palette || draft.font !== saved.font;
  dirtyRef.current = dirty;

  function preview(next: Pref) {
    setDraft(next);
    setMsg("");
    applyThemePreference(next);
  }
  function cancel() {
    setDraft(saved);
    setMsg("");
    applyThemePreference(saved);
  }
  function save() {
    saveThemePreference(user.id, draft);
    savedRef.current = draft;
    setSaved(draft);
    applyThemePreference(draft);
    setMsg("Preferensi tampilan tersimpan untuk akun ini.");
  }

  return (
    <Card>
      <CardHeader title="Profil akun" subtitle="Preferensi akun sendiri" />
      <CardBody className="space-y-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full gtg-accent-soft-bg text-sm font-extrabold gtg-accent-text">
            {initials(user.name)}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-extrabold text-navy-700 dark:text-slate-50">{user.name}</span>
            <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</span>
            <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {user.role === "admin" ? "Admin" : "Teknisi"}
            </span>
          </span>
        </div>

        <div>
          <h3 className="font-extrabold text-navy-700 dark:text-slate-50">Preferensi tampilan</h3>
          <p className="mt-4 text-sm font-bold text-slate-600 dark:text-slate-300">Font</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3" role="group" aria-label="Font">
            {FONTS.map((f) => {
              const active = draft.font === f.id;
              return (
                <button key={f.id} type="button" aria-pressed={active}
                  onClick={() => preview({ ...draft, font: f.id as FontId })}
                  className={cx(
                    "min-h-[48px] rounded-2xl border bg-white p-3 text-left transition dark:bg-slate-800",
                    active
                      ? "border-transparent ring-2 ring-[var(--gtg-accent)]"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700",
                  )}>
                  <span className={cx("block text-lg font-bold leading-tight text-navy-700 dark:text-slate-50", f.sampleClass)}>
                    {f.label} {active && <Check className="inline h-4 w-4 gtg-accent-text" />}
                  </span>
                  <span className={cx("mt-1 block text-sm text-slate-600 dark:text-slate-300", f.sampleClass)}>
                    Invoice INV/00101
                  </span>
                  <span className="gtg-nums block text-sm text-slate-500 dark:text-slate-400">
                    Rp1.250.000 · 22 Des 2026 · 08.30 WITA
                  </span>
                  <span className="mt-1 block text-xs text-slate-400 dark:text-slate-500">{f.hint}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-5 text-sm font-bold text-slate-600 dark:text-slate-300">Mode tema</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Mode tema">
            {MODES.map((m) => {
              const active = draft.mode === m.value;
              return (
                <button key={m.value} type="button" aria-pressed={active}
                  onClick={() => preview({ ...draft, mode: m.value })}
                  className={cx(
                    "flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition",
                    active
                      ? "border-transparent gtg-accent-soft-bg gtg-accent-text ring-2 ring-[var(--gtg-accent)]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
                  )}>
                  <m.icon className="h-4 w-4" /> {m.label}
                  {active && <Check className="h-4 w-4" />}
                </button>
              );
            })}
          </div>

          <p className="mt-5 text-sm font-bold text-slate-600 dark:text-slate-300">Palet warna</p>
          <button type="button" aria-pressed={draft.palette === DEFAULT_THEME.palette && draft.font === DEFAULT_THEME.font}
            onClick={() => preview({ ...draft, palette: DEFAULT_THEME.palette, font: DEFAULT_THEME.font })}
            className={cx(
              "mt-2 flex min-h-[48px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition",
              draft.palette === DEFAULT_THEME.palette && draft.font === DEFAULT_THEME.font
                ? "border-transparent gtg-accent-soft-bg gtg-accent-text ring-2 ring-[var(--gtg-accent)]"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
            )}>
            <Building2 className="h-4 w-4" /> Gunakan bawaan usaha
            {draft.palette === DEFAULT_THEME.palette && draft.font === DEFAULT_THEME.font && <Check className="h-4 w-4" />}
          </button>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {PALETTES.map((p) => {
              const active = draft.palette === p.id;
              return (
                <button key={p.id} type="button" aria-pressed={active}
                  onClick={() => preview({ ...draft, palette: p.id as PaletteId })}
                  className={cx(
                    "min-h-[48px] rounded-2xl border bg-white p-3 text-left transition dark:bg-slate-800",
                    active
                      ? "border-transparent ring-2 ring-[var(--gtg-accent)]"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700",
                  )}>
                  <span className="flex overflow-hidden rounded-lg" aria-hidden>
                    <span className="h-7 flex-1" style={{ backgroundColor: p.sidebar }} />
                    <span className="h-7 flex-1" style={{ backgroundColor: p.accent }} />
                    <span className="h-7 flex-1" style={{ backgroundColor: p.soft }} />
                  </span>
                  <span className="mt-2 flex items-center gap-1.5 text-sm font-extrabold text-navy-700 dark:text-slate-50">
                    {p.label} {active && <Check className="h-4 w-4 gtg-accent-text" />}
                  </span>
                  <span className="block text-xs text-slate-400 dark:text-slate-500">{p.hint}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">
            Preferensi bersifat personal dan tidak mengubah dokumen resmi, tema portal pelanggan, email, atau izin.
          </p>
          {msg && <p className="mt-2 text-sm font-bold text-emerald-600 dark:text-emerald-400" role="status">{msg}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={!dirty}
              className="min-h-[48px] rounded-xl gtg-accent-solid px-5 py-3 text-sm font-bold text-white shadow-glow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40">
              Simpan Preferensi
            </button>
            <button type="button" onClick={cancel} disabled={!dirty}
              className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Batal
            </button>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
