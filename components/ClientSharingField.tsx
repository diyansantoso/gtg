"use client";

import { Lock, Users } from "lucide-react";
import { cx } from "../lib/utils";

/**
 * Pilihan berbagi pelanggan: dibagikan ke semua teknisi (bawaan)
 * atau hanya pemiliknya (admin / teknisi pembuat). Dipakai form
 * tambah/edit pelanggan dan modal pelanggan baru di ClientPicker.
 * Teknisi yang dibagikan pelanggan hanya bisa memakainya pada
 * dokumen, tidak bisa mengubah pilihan ini untuk pelanggan admin.
 */
export function ClientSharingField({
  shared,
  onChange,
  privateLabel = "Hanya Admin",
}: {
  shared: boolean;
  onChange: (shared: boolean) => void;
  /** Label pilihan tidak dibagikan ("Hanya Admin" / "Hanya Saya"). */
  privateLabel?: string;
}) {
  const option = (value: boolean, title: string, desc: string, Icon: typeof Users) => (
    <button
      type="button"
      onClick={() => onChange(value)}
      aria-pressed={shared === value}
      className={cx(
        "flex min-h-[52px] flex-1 items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition",
        shared === value
          ? "border-brand bg-brand/10 ring-1 ring-brand dark:bg-brand/15"
          : "border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800",
      )}
    >
      <Icon className={cx("mt-0.5 h-4 w-4 shrink-0", shared === value ? "text-brand" : "text-slate-400")} />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-navy-700 dark:text-slate-50">{title}</span>
        <span className="block text-xs leading-snug text-slate-500 dark:text-slate-400">{desc}</span>
      </span>
    </button>
  );
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
        Berbagi Pelanggan
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {option(true, "Dibagikan ke Semua Teknisi", "Semua teknisi bisa melihat dan memakai pelanggan ini.", Users)}
        {option(false, privateLabel, "Teknisi lain tidak melihat pelanggan ini.", Lock)}
      </div>
    </div>
  );
}

/** Lencana status berbagi pelanggan di daftar/detail. */
export function ClientSharingBadge({ shared }: { shared: boolean }) {
  return shared ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
      <Users className="h-3 w-3" /> Dibagikan
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
      <Lock className="h-3 w-3" /> Hanya Admin
    </span>
  );
}
