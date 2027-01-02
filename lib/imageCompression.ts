"use client";

import { LOGO_MAX_STORED_BYTES, LOGO_MAX_UPLOAD_BYTES, parseCustomLogo } from "./logo";

/**
 * Kompresi gambar di browser sebelum disimpan/diunggah, supaya storage
 * Supabase paket gratis awet. Semua jalur upload foto memakai helper ini:
 * bukti pembayaran, foto barang tanda terima, logo, dan cap stempel.
 *
 * Strategi: perkecil dimensi ke batas aman, encode ulang (metadata EXIF
 * ikut terbuang), lalu turunkan kualitas/dimensi bertahap sampai mendekati
 * target ukuran. Bila hasil encode ternyata lebih besar dari berkas asli
 * yang sudah kecil, berkas asli dipertahankan.
 */

export interface CompressOptions {
  /** Sisi terpanjang maksimum hasil akhir (px). */
  maxDimension: number;
  /** Target ukuran hasil akhir (byte); dicapai bertahap bila memungkinkan. */
  targetBytes: number;
  /** "photo" = JPEG di atas latar putih; "alpha" = PNG transparan dipertahankan. */
  kind: "photo" | "alpha";
  /** Kualitas JPEG awal (0-1). */
  quality?: number;
  /** Sisi terpanjang minimum saat menurunkan dimensi demi target (px). */
  minDimension?: number;
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  // createImageBitmap menghormati orientasi EXIF foto HP.
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      /* jatuh ke <img> di bawah */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gambar tidak bisa dibaca."));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Gambar gagal diproses."))),
      type,
      quality,
    );
  });
}

async function renderAt(
  img: DecodedImage,
  maxDimension: number,
  kind: CompressOptions["kind"],
  quality: number,
): Promise<Blob> {
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (kind === "photo") {
    // JPEG tidak punya transparansi; latar putih agar PNG tembus pandang
    // tidak berubah hitam.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
  return kind === "alpha"
    ? canvasToBlob(canvas, "image/png")
    : canvasToBlob(canvas, "image/jpeg", quality);
}

/**
 * Kompres berkas gambar. Mengembalikan Blob hasil (JPEG untuk foto,
 * PNG untuk logo/cap transparan).
 */
export async function compressImage(file: File, options: CompressOptions): Promise<Blob> {
  const { maxDimension, targetBytes, kind } = options;
  const quality = options.quality ?? 0.82;
  const minDimension = options.minDimension ?? Math.round(maxDimension * 0.55);
  const img = await decodeImage(file);
  try {
    if (!img.width || !img.height) throw new Error("Gambar tidak bisa dibaca.");

    // Berkas yang sudah kecil dan tidak melebihi batas dimensi tidak
    // perlu di-encode ulang (hasil encode bisa lebih besar).
    const alreadySmall =
      file.size <= targetBytes && Math.max(img.width, img.height) <= maxDimension;
    if (alreadySmall && (kind === "photo" ? file.type === "image/jpeg" : file.type === "image/png")) {
      return file;
    }

    let best: Blob | null = null;
    const dimensionSteps = [1, 0.85, 0.7, 0.55];
    const qualitySteps = kind === "alpha" ? [quality] : [quality, 0.74, 0.66, 0.58];

    outer: for (const dimScale of dimensionSteps) {
      const dim = Math.max(minDimension, Math.round(maxDimension * dimScale));
      for (const q of qualitySteps) {
        const blob = await renderAt(img, dim, kind, q);
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= targetBytes) { best = blob; break outer; }
      }
      if (dim <= minDimension) break;
    }

    if (!best) throw new Error("Gambar gagal diproses.");
    // Jangan pernah menyimpan hasil yang lebih besar dari aslinya bila
    // dimensi asli sudah dalam batas (mis. PNG sederhana).
    if (best.size >= file.size && Math.max(img.width, img.height) <= maxDimension) {
      return file;
    }
    return best;
  } finally {
    img.close();
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gambar gagal dibaca."));
    reader.readAsDataURL(blob);
  });
}

/** Kompres lalu jadikan data URL (untuk kolom teks: foto barang, logo, cap). */
export async function compressImageToDataUrl(file: File, options: CompressOptions): Promise<string> {
  return blobToDataUrl(await compressImage(file, options));
}

/** Kompres lalu jadikan File baru (untuk upload ke Supabase Storage). */
export async function compressImageFile(
  file: File,
  options: CompressOptions,
  baseName: string,
): Promise<File> {
  const blob = await compressImage(file, options);
  if (blob === (file as Blob)) return file;
  const ext = blob.type === "image/png" ? "png" : "jpg";
  const stem = baseName.replace(/\.[^.]+$/, "") || "gambar";
  return new File([blob], `${stem}.${ext}`, { type: blob.type, lastModified: Date.now() });
}

/** Preset per jalur upload; satu sumber kebenaran ukuran. */
export const IMAGE_PRESETS = {
  /** Bukti pembayaran: teks transfer tetap terbaca, target ±350 KB. */
  paymentProof: { maxDimension: 1600, targetBytes: 350 * 1024, kind: "photo", quality: 0.82, minDimension: 1100 },
  /** Foto barang tanda terima: tampil ±220px di dokumen, target ±250 KB. */
  receiptPhoto: { maxDimension: 1280, targetBytes: 250 * 1024, kind: "photo", quality: 0.8, minDimension: 800 },
  /** Foto masalah Sebelum/Proses/Sesudah: tampil di laporan A4, target ±300 KB. */
  workPhoto: { maxDimension: 1400, targetBytes: 300 * 1024, kind: "photo", quality: 0.8, minDimension: 900 },
  /** Logo kop: transparansi dipertahankan, target ±200 KB. */
  logo: { maxDimension: 512, targetBytes: 200 * 1024, kind: "alpha", minDimension: 256 },
  /** Cap stempel: tampil maks ±96px, target ±150 KB. */
  stamp: { maxDimension: 384, targetBytes: 150 * 1024, kind: "alpha", minDimension: 192 },
} satisfies Record<string, CompressOptions>;


const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);

/**
 * Siapkan logo unggahan admin untuk disimpan di app_settings.
 *
 * PNG/JPG/WebP/SVG maks 1 MB. Semua format dirasterkan/dikompres
 * menjadi PNG maks 512px (transparansi dipertahankan) agar aman di
 * aplikasi, kop dokumen, dan email CID. SVG tidak disimpan sebagai
 * markup; SVG berisi script, event handler, foreignObject, atau
 * referensi eksternal ditolak sebelum dirasterkan.
 */
export async function prepareLogoDataUrl(file: File): Promise<string> {
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  if (!LOGO_TYPES.has(file.type) && !isSvg) {
    throw new Error("Logo harus gambar PNG, JPG, WebP, atau SVG.");
  }
  if (file.size <= 0) throw new Error("Berkas logo kosong.");
  if (file.size > LOGO_MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran logo maksimal 1 MB. Perkecil berkasnya lalu unggah lagi.");
  }
  if (isSvg) {
    const svg = await file.text();
    if (!/<svg[\s>]/i.test(svg)) throw new Error("Berkas SVG tidak valid.");
    if (/<\s*(script|foreignObject|iframe|object|embed)\b/i.test(svg)
      || /\son[a-z]+\s*=/i.test(svg)
      || /(?:href|xlink:href|src)\s*=\s*["']\s*(?:https?:|\/\/|data:|javascript:)/i.test(svg)
      || /url\(\s*["']?\s*(?:https?:|\/\/|data:)/i.test(svg)) {
      throw new Error("SVG berisi script atau referensi eksternal, jadi tidak aman dipakai sebagai logo. Ekspor ulang SVG-nya atau unggah PNG transparan.");
    }
  }
  const dataUrl = await compressImageToDataUrl(file, IMAGE_PRESETS.logo);
  const parsed = parseCustomLogo(dataUrl);
  if (!parsed || parsed.mime !== "image/png" || parsed.byteLength > LOGO_MAX_STORED_BYTES) {
    throw new Error("Logo terlalu besar setelah diproses. Pakai gambar yang lebih sederhana, maksimal 1 MB.");
  }
  return dataUrl;
}
