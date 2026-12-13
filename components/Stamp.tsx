"use client";

import { useId, type CSSProperties } from "react";
import { STAMP_DEFAULTS, type Paper, type Settings, type StampLayer, type StampPosition, type StampStyle } from "../lib/types";

export interface StampConfig {
  enabled: boolean;
  style: StampStyle;
  color: string;
  top: string;
  bottom: string;
  center: string;
  position: StampPosition;
  /** Geser horizontal dari posisi dasar, px (-60..60). */
  offsetX: number;
  /** Geser vertikal dari posisi dasar, px (-60..60). */
  offsetY: number;
  /** Ukuran dasar cap pada A5, px (80..180); A4 diskalakan proporsional. */
  size: number;
  /** depan = menimpa teks seperti cap asli; belakang = watermark. */
  layer: StampLayer;
  /** Opasitas tinta cap (0.05..1); watermark umumnya 0.10..0.25. */
  opacity: number;
  /** Gambar cap unggahan sendiri (data URL PNG); kosong = cap bawaan. */
  image?: string;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampFloat(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Baca konfigurasi cap dari settings, dengan fallback bawaan bila
 * kunci stamp_* belum ada (database lama / invoice publik sebelum SQL). */
export function stampFromSettings(settings: Settings): StampConfig {
  const style = settings.stamp_style;
  const position = settings.stamp_position;
  return {
    enabled: settings.stamp_enabled !== "false",
    style: style === "modern" || style === "segel" ? style : "klasik",
    color: HEX_RE.test(settings.stamp_color || "") ? settings.stamp_color : STAMP_DEFAULTS.stamp_color,
    top: (settings.stamp_top || settings.business_name || STAMP_DEFAULTS.stamp_top).trim(),
    bottom: (settings.stamp_bottom || STAMP_DEFAULTS.stamp_bottom).trim(),
    center: (settings.stamp_center || STAMP_DEFAULTS.stamp_center).trim(),
    position: position === "tengah" || position === "kanan" ? position : "kiri",
    offsetX: clampNum(settings.stamp_offset_x, 0, -60, 60),
    offsetY: clampNum(settings.stamp_offset_y, 0, -60, 60),
    size: clampNum(settings.stamp_size, 112, 80, 180),
    layer: settings.stamp_layer === "belakang" ? "belakang" : "depan",
    opacity: clampFloat(settings.stamp_opacity, 0.85, 0.05, 1),
    image: /^data:image\/(png|webp);base64,/.test(settings.stamp_image || "") ? settings.stamp_image : undefined,
  };
}

/** Ukuran cap ter-render: nilai dasar untuk A5, A4 lebih besar proporsional
 * (112 -> 128 pada bawaan, sama seperti sebelumnya). */
export function stampRenderSize(config: StampConfig, paper: Paper, scale = 1): number {
  return Math.round(config.size * (paper === "A4" ? 128 / 112 : 1) * scale);
}

/**
 * Cap terpasang absolut di atas area kaki invoice (kontainer induk harus
 * `relative` dan selebar invoice). Posisi dasar:
 * - kiri: sisi kiri invoice, di tepi kanan kolom catatan — posisi bawaan
 *   seperti sebelumnya, tidak menutupi tabel total di kanan.
 * - tengah: tengah invoice. kanan: sisi kanan (dapat menimpa total;
 *   tanggung jawab pemilik, dapat digeser dengan offset).
 * `scale` dipakai pratinjau Pengaturan yang lebih kecil dari invoice asli.
 */
export function StampOnInvoice({ config, paper, scale = 1, totalWidth = 224 }: { config: StampConfig; paper: Paper; scale?: number; totalWidth?: number }) {
  if (!config.enabled) return null;
  const size = stampRenderSize(config, paper, scale);
  const ox = Math.round(config.offsetX * scale);
  const oy = Math.round(config.offsetY * scale);
  // Kiri berjangkar pada tepi kanan kolom catatan (lebar tabel total
  // + jarak 16px dari kanan), persis posisi bawaan sebelumnya
  // pada A4 maupun A5. Template dengan tabel total lebih sempit
  // (Premium) meneruskan totalWidth agar cap tidak keluar lembar.
  const style: CSSProperties =
    config.position === "tengah"
      ? { left: "50%", top: Math.round(-12 * scale), transform: `translate(calc(-50% + ${ox}px), ${oy}px)` }
      : config.position === "kanan"
        ? { right: 0, top: Math.round(-12 * scale), transform: `translate(${ox}px, ${oy}px)` }
        : { right: Math.round((totalWidth + 16) * scale), top: Math.round(-12 * scale), transform: `translate(${ox}px, ${oy}px)` };
  return (
    <div className="invoice-stamp-front pointer-events-none absolute z-10" data-position={config.position} style={style} aria-hidden="true">
      <Stamp config={config} size={size} />
    </div>
  );
}

/**
 * Cap sebagai watermark transparan di belakang seluruh teks invoice.
 * Kontainer induk harus lembar invoice itu sendiri (`relative` +
 * `overflow-hidden`, agar cap besar/bergeser terpotong rapi di tepi
 * kertas) dan konten invoice dibungkus elemen `relative z-10`.
 * Posisi kiri/tengah/kanan adalah posisi horizontal pada lembar,
 * vertikal di tengah lembar; offset dan ukuran sama seperti mode depan.
 * `scale` dipakai pratinjau Pengaturan yang lebih kecil dari invoice asli.
 */
export function StampWatermark({ config, paper, scale = 1 }: { config: StampConfig; paper: Paper; scale?: number }) {
  if (!config.enabled) return null;
  const size = stampRenderSize(config, paper, scale);
  const ox = Math.round(config.offsetX * scale);
  const oy = Math.round(config.offsetY * scale);
  const style: CSSProperties =
    config.position === "tengah"
      ? { left: "50%", top: "50%", transform: `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))` }
      : config.position === "kanan"
        ? { right: "6%", top: "50%", transform: `translate(${ox}px, calc(-50% + ${oy}px))` }
        : { left: "6%", top: "50%", transform: `translate(${ox}px, calc(-50% + ${oy}px))` };
  return (
    <div className="pointer-events-none absolute z-0" style={style} aria-hidden="true">
      <Stamp config={config} size={size} />
    </div>
  );
}

function mix(hex: string, target: string, amount: number): string {
  const parse = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = parse(hex);
  const [r2, g2, b2] = parse(target);
  const c = (a: number, b: number) => Math.round(a + (b - a) * amount).toString(16).padStart(2, "0");
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}

function starPoints(cx: number, cy: number, outer: number, inner: number, points = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

/** Tepi bergerigi gaya segel: poligon gigi halus dengan sambungan membulat. */
function sealEdgePoints(cx: number, cy: number, outer: number, inner: number, teeth = 44): string {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / teeth) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

function arcFont(text: string, base: number): number {
  const len = text.length;
  if (len <= 16) return base;
  if (len <= 22) return base - 2;
  return base - 3.5;
}

function centerFont(text: string): number {
  const len = Math.max(text.length, 1);
  if (len <= 3) return 36;
  if (len <= 5) return 29;
  if (len <= 8) return 23;
  return 18;
}

export function Stamp({ config, size = 112, className = "" }: { config: StampConfig; size?: number; className?: string }) {
  if (config.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={config.image} alt="Cap stempel" width={size} height={size} className={className}
        style={{ width: size, height: size, objectFit: "contain", transform: "rotate(-8deg)", opacity: config.opacity, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} />
    );
  }
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const topId = `stamp-top-${uid}`;
  const bottomId = `stamp-bottom-${uid}`;
  const gradId = `stamp-grad-${uid}`;
  const { color, style } = config;
  const top = config.top.toUpperCase();
  const bottom = config.bottom.toUpperCase();
  const center = config.center.toUpperCase();

  const textRadius = style === "modern" ? 73 : 71;
  const arcTop = `M ${100 - textRadius} 100 A ${textRadius} ${textRadius} 0 0 1 ${100 + textRadius} 100`;
  const arcBottom = `M ${100 - textRadius} 100 A ${textRadius} ${textRadius} 0 0 0 ${100 + textRadius} 100`;

  // Simbol G yang sama dengan logo, versi tinta satu warna.
  const gSymbol = (scale = 1.15) => (
    <g transform={`translate(${100 - 24 * scale} ${100 - 24 * scale}) scale(${scale})`}>
      <path d="M40.5 17.5 A17 17 0 1 0 40.5 30.5" fill="none" stroke={color} strokeWidth="5.2" strokeLinecap="round" />
      <path d="M25 24 H41" fill="none" stroke={color} strokeWidth="5.2" strokeLinecap="round" />
      <path d="M41 24 V31" fill="none" stroke={color} strokeWidth="5.2" strokeLinecap="round" />
    </g>
  );
  const isG = center === "G";

  const arcText = (fontSize: number, letterSpacing: number) => (
    <>
      <text fontSize={arcFont(top, fontSize)} fontWeight={800} letterSpacing={letterSpacing} fill={color}>
        <textPath href={`#${topId}`} startOffset="50%" textAnchor="middle">{top}</textPath>
      </text>
      <text fontSize={arcFont(bottom, fontSize)} fontWeight={700} letterSpacing={letterSpacing} fill={color}>
        <textPath href={`#${bottomId}`} startOffset="50%" textAnchor="middle">{bottom}</textPath>
      </text>
    </>
  );

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label={`Cap stempel ${config.top}`}
      className={className}
      style={{
        transform: "rotate(-8deg)",
        opacity: config.opacity,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      <defs>
        <path id={topId} d={arcTop} fill="none" />
        <path id={bottomId} d={arcBottom} fill="none" />
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={mix(color, "#ffffff", 0.38)} />
          <stop offset="55%" stopColor={color} />
          <stop offset="100%" stopColor={mix(color, "#000000", 0.22)} />
        </linearGradient>
      </defs>

      {style === "klasik" && (
        <g fill="none" stroke={color}>
          <circle cx="100" cy="100" r="95" strokeWidth="3" />
          <circle cx="100" cy="100" r="87" strokeWidth="1.2" />
          <circle cx="100" cy="100" r="57" strokeWidth="1.6" />
          {!isG && <line x1="64" y1="80" x2="136" y2="80" strokeWidth="1.6" />}
          {!isG && <line x1="64" y1="120" x2="136" y2="120" strokeWidth="1.6" />}
        </g>
      )}
      {style === "klasik" && (
        <>
          <polygon points={starPoints(28, 100, 6.5, 2.7)} fill={color} />
          <polygon points={starPoints(172, 100, 6.5, 2.7)} fill={color} />
          {arcText(15.5, 2.4)}
          {isG ? gSymbol() : (
            <text x="100" y="101" textAnchor="middle" dominantBaseline="middle"
              fontSize={centerFont(center)} fontWeight={900} letterSpacing="1.5" fill={color}>
              {center}
            </text>
          )}
        </>
      )}

      {style === "modern" && (
        <g fill="none">
          <circle cx="100" cy="100" r="92" stroke={`url(#${gradId})`} strokeWidth="8" />
          <circle cx="100" cy="100" r="59" stroke={color} strokeWidth="1.2" strokeDasharray="2.5 4" opacity="0.75" />
        </g>
      )}
      {style === "modern" && (
        <>
          {arcText(15.5, 3.6)}
          {isG ? gSymbol() : (
            <>
              <path d="M106 52 L82 94 h15 L92 120 L120 78 h-16 z" fill={`url(#${gradId})`} />
              <text x="100" y="140" textAnchor="middle" dominantBaseline="middle"
                fontSize={Math.min(centerFont(center), 27)} fontWeight={900} letterSpacing="2" fill={color}>
                {center}
              </text>
            </>
          )}
        </>
      )}

      {style === "segel" && (
        <g fill="none" stroke={color}>
          <polygon points={sealEdgePoints(100, 100, 97, 90.5)} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="100" cy="100" r="84" strokeWidth="1.2" />
          <circle cx="100" cy="100" r="56" strokeWidth="1.6" />
        </g>
      )}
      {style === "segel" && (
        <>
          <polygon points={starPoints(28, 100, 5.5, 2.3)} fill={color} />
          <polygon points={starPoints(172, 100, 5.5, 2.3)} fill={color} />
          {arcText(15, 2.4)}
          {isG ? gSymbol() : (
            <>
              <polygon points={starPoints(100, 76, 12, 5)} fill={color} />
              <text x="100" y="117" textAnchor="middle" dominantBaseline="middle"
                fontSize={Math.min(centerFont(center), 30)} fontWeight={900} letterSpacing="1.5" fill={color}>
                {center}
              </text>
            </>
          )}
        </>
      )}
    </svg>
  );
}
