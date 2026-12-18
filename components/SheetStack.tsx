"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Tinggi lembar A4 pada 96dpi (297mm). */
const SHEET_HEIGHT = 1123;
/** Tingkat perapatan auto-fit maksimum (lihat .doc-fit-* di globals.css). */
const MAX_FIT_LEVEL = 3;

/**
 * Penskala lembar dokumen: layout dokumen selalu dirancang selebar
 * 794px (A4 pada 96dpi). Di layar, tumpukan lembar diskalakan agar
 * pas dengan lebar wadah (A5 = target 559px, proporsional 0,704).
 * Saat cetak skala layar dimatikan lewat CSS print di globals.css
 * dan ukuran kertas mm yang menentukan.
 *
 * Auto-fit: dokumen satu lembar yang isinya hanya lewat sedikit
 * dari tinggi A4 dirapatkan bertahap (kelas doc-fit-1..3: spasi,
 * padding tabel, line-height, lalu ukuran huruf sedikit dengan
 * batas minimum terbaca) sampai pas 1 halaman, di pratinjau layar
 * maupun hasil cetak/PDF. Bila tingkat maksimum pun tidak muat
 * (item banyak / lewat jauh), perapatan dibatalkan kembali ke
 * ukuran normal dan dokumen mengalir ke halaman berikutnya —
 * tidak dipaksa kecil. Dokumen yang sudah terpaginasi banyak
 * lembar tidak dirapatkan sama sekali.
 */
export function SheetStack({ targetWidth, children, onAutoFitFailed }: {
  targetWidth: number;
  children: ReactNode;
  /** Dipanggil bila auto-fit 1 halaman gagal; pratinjau boleh
   *  kembali ke paginasi normal banyak lembar. */
  onAutoFitFailed?: () => void;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>(undefined);
  const [fitLevel, setFitLevel] = useState(0);
  // Isi (children) yang sudah terbukti tidak muat walau dirapatkan
  // maksimum: jangan dicoba lagi sampai isinya berubah, agar tidak
  // berputar naik-turun tingkat. Callback kegagalan juga hanya
  // dikirim sekali per isi.
  const failedForRef = useRef<ReactNode>(null);
  const prevChildrenRef = useRef<ReactNode>(children);
  const onAutoFitFailedRef = useRef(onAutoFitFailed);
  onAutoFitFailedRef.current = onAutoFitFailed;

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

      // Isi berubah (mis. item diedit): mulai lagi dari ukuran
      // normal, lalu naik tingkat seperlunya pada pengukuran
      // berikutnya. Semua terjadi sebelum paint, jadi tidak berkedip.
      if (prevChildrenRef.current !== children) {
        prevChildrenRef.current = children;
        if (fitLevel !== 0) {
          setFitLevel(0);
          return;
        }
      }
      const sheets = inner.querySelectorAll(".doc-sheet");
      if (sheets.length !== 1) {
        if (fitLevel !== 0) setFitLevel(0);
        return;
      }
      // offsetHeight = tinggi layout lembar (tidak terpengaruh
      // transform skala layar). Muat bila tidak melebihi A4.
      const sheetHeight = (sheets[0] as HTMLElement).offsetHeight;
      if (sheetHeight <= SHEET_HEIGHT) return;
      if (failedForRef.current === children) return;
      if (fitLevel < MAX_FIT_LEVEL) {
        setFitLevel(fitLevel + 1);
      } else {
        // Lewat jauh: batalkan perapatan, kembali ukuran normal,
        // dokumen lanjut halaman berikutnya dengan tanda tangan utuh.
        failedForRef.current = children;
        setFitLevel(0);
        onAutoFitFailedRef.current?.();
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [targetWidth, children, fitLevel]);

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
        className={`sheet-scale-inner flex-none${fitLevel > 0 ? ` doc-fit-${fitLevel}` : ""}`}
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
 *
 * `fitSingleCapacity` (opsional): bila total tinggi item tidak
 * melebihi kapasitas ini, dokumen dibiarkan satu lembar dulu agar
 * auto-fit SheetStack berkesempatan merapatkan sampai pas 1
 * halaman. Bila auto-fit gagal, pemanggil memanggil ulang tanpa
 * parameter ini sehingga paginasi normal banyak lembar berlaku.
 */
export function paginateItems<T>(
  items: T[],
  heightOf: (item: T) => number,
  firstCapacity: number,
  middleCapacity: number,
  closingReserve: number,
  fitSingleCapacity?: number,
): T[][] {
  if (items.length === 0) return [[]];
  if (fitSingleCapacity !== undefined) {
    const total = items.reduce((s, i) => s + heightOf(i), 0);
    if (total <= fitSingleCapacity) return [items];
  }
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
