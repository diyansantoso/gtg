"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Penskala lembar dokumen: layout dokumen selalu dirancang selebar
 * 794px (A4 pada 96dpi). Di layar, tumpukan lembar diskalakan agar
 * pas dengan lebar wadah (A5 = target 559px, proporsional 0,704).
 * Saat cetak skala layar dimatikan lewat CSS print di globals.css
 * dan ukuran kertas mm yang menentukan.
 */
export function SheetStack({ targetWidth, children }: { targetWidth: number; children: ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>(undefined);

  // useLayoutEffect: ukur sebelum paint agar lembar tidak sempat
  // tampil skala 1 menimpa panel di sampingnya.
  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const measure = () => {
      const available = outer.clientWidth || targetWidth;
      const next = Math.min(targetWidth, available) / 794;
      setScale(next);
      setHeight(inner.scrollHeight * next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [targetWidth, children]);

  // Wadah flex justify-center: lembar 794px yang lebih lebar dari
  // kolomnya tetap terpusat (margin auto pada blok yang lebih lebar
  // dari wadah menjadi 0, sehingga skala dari titik tengah menggeser
  // lembar ke kanan menimpa panel di sampingnya). Dengan flex,
  // kelebihan lebar terbagi rata kiri-kanan dan hasil skala pas
  // persis di dalam kolom.
  return (
    <div ref={outerRef} className="sheet-scale-outer flex w-full min-w-0 justify-center" style={{ height }}>
      <div
        ref={innerRef}
        className="sheet-scale-inner flex-none"
        style={{ width: 794, transform: `scale(${scale})`, transformOrigin: "top center" }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Bagi item ke halaman-halaman dokumen. `heightOf` mengembalikan
 * tinggi relatif satu item (1 = satu baris biasa). Halaman pertama
 * lebih sempit karena ada kop; halaman terakhir menyisakan ruang
 * untuk blok penutup (total/tanda tangan/cap) agar tidak terpotong.
 */
export function paginateItems<T>(
  items: T[],
  heightOf: (item: T) => number,
  firstCapacity: number,
  middleCapacity: number,
  closingReserve: number,
): T[][] {
  if (items.length === 0) return [[]];
  const pages: T[][] = [];
  let current: T[] = [];
  let used = 0;
  let capacity = firstCapacity;
  for (const item of items) {
    const h = heightOf(item);
    if (current.length > 0 && used + h > capacity) {
      pages.push(current);
      current = [];
      used = 0;
      capacity = middleCapacity;
    }
    current.push(item);
    used += h;
  }
  pages.push(current);
  // Dokumen satu lembar dibiarkan satu lembar: saat cetak isinya
  // mengalir alami ke halaman berikut bila tidak muat, dengan blok
  // tanda tangan utuh (CSS print break-inside: avoid).
  if (pages.length === 1) return pages;
  // Dokumen banyak lembar: lembar terakhir harus muat blok penutup.
  // Pindahkan item ekor secukupnya ke lembar baru agar seimbang,
  // bukan hanya satu item yang membuat halaman nyaris kosong.
  const last = pages[pages.length - 1];
  const lastUsed = last.reduce((s, i) => s + heightOf(i), 0);
  if (lastUsed + closingReserve > middleCapacity && last.length > 1) {
    const moved: T[] = [];
    let movedUsed = 0;
    while (
      last.length > 1 &&
      last.reduce((s, i) => s + heightOf(i), 0) + closingReserve > middleCapacity &&
      movedUsed + heightOf(last[last.length - 1]) + closingReserve <= middleCapacity
    ) {
      const item = last.pop()!;
      moved.unshift(item);
      movedUsed += heightOf(item);
    }
    if (moved.length > 0) pages.push(moved);
  }
  return pages;
}
