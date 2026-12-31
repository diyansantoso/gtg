"use client";

/**
 * Navigasi dua arah dokumen terhubung satu kartu pekerjaan
 * (usulan Diyan 31 Des 2026 14:27): Jadwal <-> Pekerjaan <->
 * RAB / Invoice / Tanda Terima.
 *
 * Setiap tujuan adalah tombol berlabel jelas bernomor
 * ("Lihat Pekerjaan", "Lihat Jadwal 31 Des 2026",
 * "Lihat Invoice INV/00092"), bukan ikon misterius. Satu kartu
 * hanya satu RAB/Invoice/Tanda Terima aktif (aturan satu-satu
 * Tahap I), jadi tiap jenis cukup satu tombol Lihat.
 */
import Link from "next/link";
import { CalendarDays, FileText, PackageCheck, ReceiptText, Wrench } from "lucide-react";
import { cx } from "../lib/utils";

export type LinkedNavKind = "pekerjaan" | "jadwal" | "rab" | "invoice" | "tanda-terima";

export interface LinkedNavItem {
  kind: LinkedNavKind;
  /** Label tombol lengkap, cth. "Lihat Invoice INV/00092". */
  label: string;
  href: string;
  /** Penjelasan tujuan untuk tooltip. */
  title: string;
}

const ICONS: Record<LinkedNavKind, typeof Wrench> = {
  pekerjaan: Wrench,
  jadwal: CalendarDays,
  rab: FileText,
  invoice: ReceiptText,
  "tanda-terima": PackageCheck,
};

/** Baris tombol Lihat untuk dokumen terhubung; kosong = tidak tampil. */
export function LinkedWorkNav({ items, label, className }: {
  items: LinkedNavItem[];
  /** Nama kelompok untuk aria, cth. "Dokumen terhubung jadwal ini". */
  label: string;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className={cx("flex flex-wrap gap-2", className)}>
      {items.map((item) => {
        const Icon = ICONS[item.kind];
        return (
          <Link key={`${item.kind}-${item.href}`} href={item.href} title={item.title}
            className={cx(
              "inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-extrabold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gtg-accent)]",
              item.kind === "pekerjaan"
                ? "border-transparent gtg-accent-soft-bg gtg-accent-text ring-1 ring-inset ring-[var(--gtg-accent)] hover:brightness-105"
                : "border-slate-300 bg-white text-navy-700 hover:border-brand/50 hover:text-brand dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:text-sky2",
            )}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

import type { DB } from "../lib/demo";
import type { WorkRecord } from "../lib/types";
import { linkedInvoiceForWork, linkedRabForWork, linkedReceiptForWork } from "../lib/durasi-tahap";
import { formatDateId, invoiceNoLabel, rabNoLabel, receiptNoLabel } from "../lib/utils";

/**
 * Tombol Lihat semua yang terhubung ke satu kartu pekerjaan,
 * kecuali permukaan yang sedang dibuka (exclude). Dipakai
 * detail Invoice/RAB/Tanda Terima agar jalan balik ke
 * Pekerjaan/Jadwal/dokumen lain selalu berlabel sama.
 */
export function linkedNavItems(
  db: DB,
  work: WorkRecord | null | undefined,
  exclude?: LinkedNavKind | LinkedNavKind[],
): LinkedNavItem[] {
  if (!work) return [];
  const rab = linkedRabForWork(db.rabs, work);
  const invoice = linkedInvoiceForWork(db.invoices, work.id);
  const receipt = linkedReceiptForWork(db.receipts, work.id);
  const schedules = db.schedules
    .filter((x) => x.work_record_id === work.id && x.status !== "batal")
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const items: LinkedNavItem[] = [
    { kind: "pekerjaan", label: "Lihat Pekerjaan", href: `/pekerjaan?kartu=${work.id}&detail=1`, title: "Buka detail kartu pekerjaan: proses, waktu tiap tahap, dan durasi" },
    ...schedules.map((x) => ({
      kind: "jadwal" as const,
      label: `Lihat Jadwal ${formatDateId(x.scheduled_date)}`,
      href: `/jadwal?tanggal=${x.scheduled_date}`,
      title: `Jadwal ${x.title} (${x.status})`,
    })),
    ...(rab ? [{ kind: "rab" as const, label: `Lihat RAB ${rabNoLabel(rab.no)}`, href: `/rab/detail/${rab.id}`, title: `RAB terhubung kartu ini (${rab.status})` }] : []),
    ...(invoice ? [{ kind: "invoice" as const, label: `Lihat Invoice ${invoiceNoLabel(invoice.no)}`, href: `/invoice/detail/${invoice.id}`, title: "Invoice terhubung kartu ini" }] : []),
    ...(receipt ? [{ kind: "tanda-terima" as const, label: `Lihat Tanda Terima ${receiptNoLabel(receipt.no)}`, href: `/tanda-terima/detail/${receipt.id}`, title: "Tanda terima terhubung kartu ini" }] : []),
  ];
  const ex = Array.isArray(exclude) ? exclude : exclude ? [exclude] : [];
  return items.filter((item) => !ex.includes(item.kind));
}
