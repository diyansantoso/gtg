"use client";

import type { DragEvent } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";

/** Pindahkan satu item ke posisi tujuan; array asal tidak diubah. */
export function moveDocumentItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Kontrol urutan satu item dokumen: nomor otomatis, pegangan seret
 * (desktop), dan panah naik/turun (HP + aksesibilitas). Seret hanya
 * dimulai dari pegangan agar input item tetap nyaman diedit/digulir.
 */
export function DocumentItemOrderControls({
  number,
  index,
  canMoveUp,
  canMoveDown,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  number: number;
  index: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}) {
  const btn =
    "flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";
  return (
    <div className="flex shrink-0 items-center gap-1.5" aria-label={`Urutan item ${number}`}>
      <span className="flex min-h-11 min-w-9 items-center justify-center rounded-xl bg-navy-700 px-2 text-sm font-extrabold text-white dark:bg-slate-100 dark:text-slate-900">
        {number}
      </span>
      <button
        type="button"
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        aria-label={`Seret untuk mengubah urutan item ${number}`}
        title="Seret untuk mengubah urutan"
        className={`${btn} cursor-grab active:cursor-grabbing`}
      >
        <GripVertical className="h-5 w-5" />
      </button>
      <button
        type="button"
        disabled={!canMoveUp}
        onClick={() => onMove(-1)}
        aria-label={`Pindah item ${number} ke atas`}
        title="Pindah ke atas"
        className={btn}
      >
        <ArrowUp className="h-4 w-4" />
      </button>
      <button
        type="button"
        disabled={!canMoveDown}
        onClick={() => onMove(1)}
        aria-label={`Pindah item ${number} ke bawah`}
        title="Pindah ke bawah"
        className={btn}
      >
        <ArrowDown className="h-4 w-4" />
      </button>
      <span className="sr-only">Posisi editor {index + 1}</span>
    </div>
  );
}
