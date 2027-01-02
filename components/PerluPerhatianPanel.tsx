"use client";

/**
 * Panel Perlu Perhatian (Tahap E): satu tampilan untuk Beranda dan
 * Pekerjaan, isinya dari lib/perlu-perhatian.ts. Tiap baris ketuk
 * menuju kartu/jadwal/dokumennya. Kosong tampil bersih satu baris
 * (Beranda), atau disembunyikan (Pekerjaan, agar papan tidak
 * bertambah ramai saat tidak ada apa-apa).
 */
import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Clock3,
  FileText, Package, PackageCheck, Receipt, Truck, Wrench,
} from "lucide-react";
import type { PerluPerhatianItem, PerluPerhatianKind } from "../lib/perlu-perhatian";
import { Card, CardBody, CardHeader } from "./ui";

const KIND_ICON: Record<PerluPerhatianKind, typeof AlertTriangle> = {
  jadwal_hari_ini: CalendarClock,
  jadwal_terlewat: CalendarClock,
  sparepart: Wrench,
  menunggu_follow_up: Clock3,
  invoice_jatuh_tempo: Receipt,
  rab: FileText,
  siap_diantar: Truck,
  tanda_terima: PackageCheck,
  stok: Package,
};

const KIND_TONE: Record<PerluPerhatianKind, string> = {
  jadwal_hari_ini: "bg-orange-100 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300",
  jadwal_terlewat: "bg-orange-100 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300",
  sparepart: "bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300",
  menunggu_follow_up: "bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300",
  invoice_jatuh_tempo: "bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-300",
  rab: "bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300",
  siap_diantar: "bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300",
  tanda_terima: "bg-teal-100 text-teal-600 dark:bg-teal-950/50 dark:text-teal-300",
  stok: "bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300",
};

/** Baris awal yang tampil sebelum tombol Lihat semua. */
const BATAS_AWAL = 6;

export function PerluPerhatianPanel({
  items,
  showEmpty = false,
  className,
}: {
  items: PerluPerhatianItem[];
  /** True di Beranda: kosong tetap tampil bersih. */
  showEmpty?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0 && !showEmpty) return null;
  const visible = expanded ? items : items.slice(0, BATAS_AWAL);
  return (
    <Card className={`overflow-hidden ${className || ""}`}>
      <CardHeader
        title="Perlu Perhatian"
        subtitle="Jadwal hari ini, estimasi yang sudah lewat, dan dokumen yang perlu tindak lanjut. Pengingat saja, tidak mengunci apa pun. Ketuk baris untuk membuka kartunya."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {items.length}
          </span>
        }
      />
      <CardBody className="space-y-1">
        {items.length === 0 ? (
          <p className="flex min-h-[52px] items-center gap-2.5 px-2 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            Tidak ada yang perlu perhatian saat ini. Jadwal, estimasi, dan jatuh tempo aman.
          </p>
        ) : (
          <>
            {visible.map((item) => {
              const Icon = KIND_ICON[item.kind] || Clock3;
              return (
                <Link key={item.id} href={item.href}
                  className="flex min-h-[56px] items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:hover:bg-slate-800/60">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${KIND_TONE[item.kind]}`}>
                    <Icon className="h-[18px] w-[18px]" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block break-words text-sm font-bold text-slate-800 dark:text-slate-100">{item.title}</span>
                    <span className="mt-0.5 block break-words text-xs font-semibold text-slate-500 dark:text-slate-400">{item.detail}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />
                </Link>
              );
            })}
            {items.length > BATAS_AWAL && (
              <button type="button" onClick={() => setExpanded(!expanded)}
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl px-2 py-2 text-sm font-bold gtg-accent-text transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:hover:bg-slate-800/60">
                {expanded ? "Tampilkan lebih sedikit" : `Lihat semua (${items.length})`}
              </button>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
