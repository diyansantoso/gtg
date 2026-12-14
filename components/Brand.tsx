"use client";

import { useId } from "react";
import type { Settings } from "../lib/types";
import { formatPhoneId } from "../lib/utils";

/**
 * Identitas visual GTG COMPUTER yang seragam untuk semua dokumen
 * (RAB, invoice, pratinjau form, sidebar): simbol G geometris di kotak
 * navy gradasi biru + wordmark GTG navy / COMPUTER biru.
 */

/** Simbol G geometris: busur + palang, satu warna (tinta). */
export function GMark({ size = 24, color = "#ffffff", barColor }: { size?: number; color?: string; barColor?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        d="M40.5 17.5 A17 17 0 1 0 40.5 30.5"
        fill="none" stroke={color} strokeWidth="5.2" strokeLinecap="round"
      />
      <path d="M25 24 H41" fill="none" stroke={barColor || color} strokeWidth="5.2" strokeLinecap="round" />
      <path d="M41 24 V31" fill="none" stroke={barColor || color} strokeWidth="5.2" strokeLinecap="round" />
    </svg>
  );
}

/** Logo kotak navy gradasi biru dengan simbol G putih + palang teal. */
export function GtgLogo({ size = 44 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradId = `gtg-logo-grad-${uid}`;
  return (
    <svg
      viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Logo GTG COMPUTER"
      style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact", flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0A1829" />
          <stop offset="55%" stopColor="#142B4A" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="15" fill={`url(#${gradId})`} />
      <g transform="translate(8 8)">
        <path d="M40.5 17.5 A17 17 0 1 0 40.5 30.5" fill="none" stroke="#ffffff" strokeWidth="5.2" strokeLinecap="round" />
        <path d="M25 24 H41" fill="none" stroke="#2DD4BF" strokeWidth="5.2" strokeLinecap="round" />
        <path d="M41 24 V31" fill="none" stroke="#2DD4BF" strokeWidth="5.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Logo kop: unggahan sendiri di Pengaturan (logo_image) bila ada, selain itu bawaan. */
export function KopLogo({ settings, size = 46 }: { settings?: Settings; size?: number }) {
  const custom = settings?.logo_image || "";
  if (/^data:image\/(png|webp|jpeg);base64,/.test(custom)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={custom} alt="Logo usaha" width={size} height={size}
        style={{ width: size, height: size, objectFit: "contain", flexShrink: 0, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} />
    );
  }
  return <GtgLogo size={size} />;
}

/** Ikon WhatsApp (logo saja, tanpa tulisan). */
export function WhatsAppIcon({ size = 14, color = "#25D366" }: { size?: number; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false"
      style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact", flexShrink: 0 }}>
      <path fill={color} d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91 0-2.65-1.03-5.14-2.9-7.01A9.83 9.83 0 0 0 12.04 2m0 18.03a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.07.81.82-3-.2-.3a8.08 8.08 0 0 1-1.24-4.32c0-4.47 3.64-8.11 8.12-8.11 2.17 0 4.2.85 5.73 2.38a8.05 8.05 0 0 1 2.37 5.74c0 4.47-3.64 8.11-8.1 8.11m4.45-6.08c-.25-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.13-.16.24-.63.79-.77.95-.14.16-.29.18-.54.06-.25-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.44-1.35-1.69-.14-.24-.02-.37.11-.5.11-.11.24-.29.37-.43.12-.15.16-.25.24-.41.08-.17.04-.31-.02-.43-.06-.13-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.65.31-.22.24-.86.84-.86 2.05 0 1.21.88 2.37 1 2.53.12.17 1.73 2.65 4.2 3.71.59.26 1.05.41 1.4.52.59.19 1.13.16 1.55.1.47-.07 1.44-.59 1.65-1.16.2-.57.2-1.05.14-1.16-.06-.1-.22-.16-.47-.28" />
    </svg>
  );
}

/**
 * Nomor WhatsApp pelanggan di dokumen: ikon WhatsApp kecil +
 * nomor dipisah strip (0851-7526-0969), tanpa tulisan "WhatsApp"
 * agar blok pelanggan bersih dan profesional. Satu komponen
 * untuk Invoice, RAB, dan Tanda Terima; tampil sama di layar,
 * tautan publik, cetak, dan PDF.
 */
export function ClientWhatsapp({ number }: { number?: string | null }) {
  const text = (number || "").trim();
  if (!text) return null;
  const formatted = formatPhoneId(text);
  return (
    <p className="flex items-center gap-1.5 text-slate-500" aria-label={`WhatsApp ${formatted}`}>
      <WhatsAppIcon size={14} />
      <span>{formatted}</span>
    </p>
  );
}

/** Ikon headset layanan IT dalam kotak teal kecil. */
export function HeadsetBadge({ size = 18 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-[5px] bg-teal-500 text-white"
      style={{ width: size, height: size, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 13a8 8 0 0 1 16 0" />
        <rect x="2.5" y="13" width="4" height="6.5" rx="1.8" fill="currentColor" stroke="none" />
        <rect x="17.5" y="13" width="4" height="6.5" rx="1.8" fill="currentColor" stroke="none" />
        <path d="M20 19.5a3 3 0 0 1-3 2.5h-3" />
      </svg>
    </span>
  );
}

/**
 * Kop dokumen custom satu sisi kiri, sama untuk Invoice, RAB, dan
 * Tanda Terima. Desain dipilih di Pengaturan (kunci kop_design):
 * A menyatu di bawah judul, B garis aksen tanpa logo, C logo besar,
 * D tanpa logo tagline simetris kanan-kiri (bawaan, mockup terakhir).
 * Switch Logo/Tagline/Alamat/WhatsApp/Telepon/Email (kop_show_*);
 * teks tagline diganti sendiri di Pengaturan (kunci tagline).
 * GTG COMPUTER satu warna navy tua, tagline huruf besar berjarak
 * biru menyatu di bawah judul, kontak teks bersih tanpa ikon.
 */
export type KopDesign = "a" | "b" | "c" | "d";

export const KOP_DESIGNS: { id: KopDesign; label: string; desc: string }[] = [
  { id: "a", label: "A. Menyatu di bawah judul", desc: "Logo + judul + tagline menyatu, kontak teks bersih" },
  { id: "b", label: "B. Garis aksen", desc: "Tanpa logo, garis teal di kiri" },
  { id: "c", label: "C. Logo besar", desc: "Logo besar, kontak satu baris" },
  { id: "d", label: "D. Tagline simetris", desc: "Tanpa logo, kanan-kiri sejajar" },
];

export function kopDesign(settings: Settings): KopDesign {
  const v = (settings.kop_design || "").toLowerCase();
  return v === "a" || v === "b" || v === "c" || v === "d" ? v : "d";
}

export function kopShow(settings: Settings, key: string, fallback: boolean): boolean {
  const v = settings[key];
  if (v === undefined || v === "") return fallback;
  return v === "true" || v === "1";
}

/** Teks tagline kop dari Pengaturan (kunci tagline); kosong = bawaan. */
export const DEFAULT_TAGLINE = "IT Support Canggu, Bali";

export function kopTagline(settings: Settings): string {
  return (settings.tagline || "").trim() || DEFAULT_TAGLINE;
}

export function DocumentKop({ settings, whatsapp, dark = false, compact = false }: {
  settings?: Settings; whatsapp?: string | null; dark?: boolean; compact?: boolean;
}) {
  const st: Settings = settings || {};
  const design = kopDesign(st);
  const showLogo = kopShow(st, "kop_show_logo", true) && (design === "a" || design === "c");
  const showTagline = kopShow(st, "kop_show_tagline", true);
  const wa = whatsapp ?? st.whatsapp;
  const contacts: string[] = [];
  if (kopShow(st, "kop_show_whatsapp", true) && wa) contacts.push(wa);
  if (kopShow(st, "kop_show_phone", false) && st.phone && st.phone !== wa) contacts.push(st.phone);
  if (kopShow(st, "kop_show_email", false) && st.email) contacts.push(st.email);
  const address = kopShow(st, "kop_show_address", false) && st.address ? st.address : null;
  const nameCls = `${compact ? "text-lg" : "text-[20px]"} font-extrabold tracking-[0.2px] ${dark ? "text-white" : "text-[#0B2A4A]"}`;
  const taglineCls = `${compact ? "text-[10px]" : "text-[11px]"} font-bold uppercase tracking-[1.6px] ${dark ? "text-sky-300" : "text-[#0284C7]"}`;
  const contactCls = `${compact ? "text-[11px]" : "text-xs"} leading-[1.55] ${dark ? "text-white/70" : "text-slate-500"}`;
  const taglineText = kopTagline(st);
  const tagline = showTagline ? <p className={`${taglineCls} mt-0.5`}>{taglineText}</p> : null;

  if (design === "b") {
    const line = [address, ...contacts].filter(Boolean).join(" · ");
    return (
      <div className="min-w-0 border-l-4 border-teal-600 pl-3 leading-tight">
        <p className={nameCls}>GTG COMPUTER</p>
        {tagline}
        {line && <p className={`${contactCls} mt-1`}>{line}</p>}
      </div>
    );
  }
  if (design === "c") {
    const line = [address, ...contacts].filter(Boolean).join(" · ");
    return (
      <div className="flex min-w-0 items-center gap-3">
        {showLogo && <KopLogo settings={st} size={compact ? 44 : 56} />}
        <div className="min-w-0 leading-tight">
          <p className={nameCls}>
            GTG COMPUTER
            {showTagline && <span className={`${taglineCls} ml-2 align-middle`}>&middot; {taglineText}</span>}
          </p>
          {line && <p className={`${contactCls} mt-1`}>{line}</p>}
        </div>
      </div>
    );
  }
  // A (dengan logo bila switch on) dan D (tanpa logo, simetris).
  return (
    <div className="flex min-w-0 items-start gap-3">
      {showLogo && <KopLogo settings={st} size={compact ? 38 : 46} />}
      <div className="min-w-0 leading-tight">
        <p className={nameCls}>GTG COMPUTER</p>
        {tagline}
        {(address || contacts.length > 0) && (
          <p className={`${contactCls} mt-1.5`}>
            {address && <span className="block max-w-[320px]">{address}</span>}
            {contacts.length > 0 && <span className="block">{contacts.join(" · ")}</span>}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Satu template kepala dokumen untuk Invoice, RAB, dan Tanda Terima:
 * kiri kop usaha custom, kanan judul dokumen + nomor + tanggal.
 * Nomor kanan memakai gaya yang sama dengan tagline kiri
 * (huruf besar berjarak biru) agar simetris.
 */
export function DocumentHeader({ settings, title, number, lines, children }: {
  settings: Settings; title: string; number: string;
  lines?: (string | null | undefined)[]; children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-6 border-b-2 border-[#0B2A4A] pb-4">
      <DocumentKop settings={settings} />
      <div className="shrink-0 text-right leading-tight">
        <h1 className="text-[20px] font-extrabold tracking-[0.2px] text-[#2563EB]">{title}</h1>
        <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[1.6px] text-[#0284C7]">{number}</p>
        {(lines || []).filter(Boolean).map((l, i) => (
          <p key={i} className={`${i === 0 ? "mt-1.5" : "mt-0"} text-xs leading-[1.55] text-slate-500`}>{l}</p>
        ))}
        {children}
      </div>
    </div>
  );
}
