"use client";

import { Check } from "lucide-react";
import { RECEIPT_STATUS_OPTIONS, type ReceiptStatus } from "../lib/types";
import { cx } from "../lib/utils";

/**
 * Tombol ubah status cepat tanda terima: empat tahap perjalanan
 * barang. Tahap sekarang terisi warna, tahap yang sudah dilewati
 * bercentang. Klik tahap mana pun untuk mengubah (termasuk koreksi
 * mundur); waktu perubahan dicatat store sebagai riwayat.
 */
export function ReceiptStatusFlow({ status, busy, onChange, compact = false }: {
  status: ReceiptStatus;
  busy?: boolean;
  onChange: (status: ReceiptStatus) => void;
  compact?: boolean;
}) {
  const current = RECEIPT_STATUS_OPTIONS.findIndex((o) => o.value === status);
  return (
    <div className={cx("grid gap-2", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4")} role="group" aria-label="Ubah status barang">
      {RECEIPT_STATUS_OPTIONS.map((o, i) => {
        const active = i === current;
        const done = i < current;
        return (
          <button key={o.value} type="button" disabled={busy || active}
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={cx(
              "flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border px-2 py-2 text-center text-[13px] font-bold leading-tight transition disabled:cursor-default",
              active
                ? "border-teal-600 bg-teal-600 text-white shadow-sm"
                : done
                  ? "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-950/70"
                  : "border-slate-300 bg-white text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500",
              busy && !active && "opacity-60",
            )}>
            {done && <Check className="h-4 w-4 shrink-0" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
