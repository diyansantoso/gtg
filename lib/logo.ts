/**
 * Logo usaha yang bisa diganti admin di Pengaturan.
 *
 * Logo disimpan sebagai data URL raster (PNG/JPEG/WebP) di
 * app_settings.logo_image. SVG unggahan tidak pernah disimpan sebagai
 * markup: browser merasterkannya menjadi PNG lebih dulu, sehingga logo
 * yang sama aman dipakai aplikasi, kop dokumen, dan lampiran inline
 * CID email. Nilai kosong/rusak selalu jatuh ke logo bawaan.
 */
export const LOGO_MAX_UPLOAD_BYTES = 1024 * 1024;
export const LOGO_MAX_STORED_BYTES = 1024 * 1024;
export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml,.svg";

export type CustomLogoMime = "image/png" | "image/jpeg" | "image/webp";

export interface CustomLogo {
  dataUrl: string;
  mime: CustomLogoMime;
  base64: string;
  byteLength: number;
}

const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/** Validasi data URL logo tersimpan; null berarti pakai logo bawaan. */
export function parseCustomLogo(value: string | null | undefined): CustomLogo | null {
  const match = DATA_URL_RE.exec((value || "").trim());
  if (!match) return null;
  const base64 = match[2];
  if (base64.length % 4 !== 0) return null;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const byteLength = (base64.length / 4) * 3 - padding;
  if (byteLength <= 0 || byteLength > LOGO_MAX_STORED_BYTES) return null;
  return {
    dataUrl: match[0],
    mime: match[1] as CustomLogoMime,
    base64,
    byteLength,
  };
}

export function hasCustomLogo(value: string | null | undefined): boolean {
  return parseCustomLogo(value) !== null;
}

/** Ekstensi berkas lampiran email sesuai MIME logo tersimpan. */
export function customLogoExtension(mime: CustomLogoMime): string {
  return mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
}
