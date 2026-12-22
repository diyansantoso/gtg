"use client";

import type { ReactNode } from "react";

/**
 * Kolom pratinjau dokumen (Invoice, RAB, Tanda Terima).
 *
 * Desktop layar lebar (xl ke atas, saat editor dan pratinjau
 * berdampingan dua kolom): kolom pratinjau lengket (sticky) di
 * bawah header aplikasi, sehingga dokumen tetap terlihat saat
 * formulir di kiri di-scroll. Kepala pratinjau (judul/tombol
 * Print-Unduh) ikut tetap, sedangkan lembar dokumen yang lebih
 * tinggi dari layar di-scroll di dalam kolomnya sendiri dengan
 * batas tinggi layar, tidak menutupi formulir.
 *
 * HP dan layar sempit: pratinjau mengalir normal di bawah
 * formulir, tidak lengket dan tidak punya scroll sendiri.
 *
 * Skala pratinjau hanya urusan layar: lembar A4 diskalakan
 * mengikuti lebar kolom oleh SheetStack. Hasil Print/Unduh
 * tidak berubah — tetap A4 persis dari CSS print di
 * globals.css (ukuran mm), dan pembungkus ini direset statis
 * tanpa batas tinggi saat cetak.
 */
export function DocumentPreviewPane({ header, footer, children }: {
  /** Judul pratinjau / tombol Print-Unduh, tetap terlihat di desktop. */
  header?: ReactNode;
  /** Catatan kecil di bawah lembar, tetap terlihat di desktop. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 xl:sticky xl:top-[5.5rem] xl:flex xl:max-h-[calc(100dvh-6.75rem)] xl:flex-col print:static print:max-h-none">
      {header}
      <div className="min-w-0 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:p-1 print:overflow-visible print:p-0">
        {children}
      </div>
      {footer}
    </div>
  );
}
