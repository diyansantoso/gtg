"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cx } from "../lib/utils";

/* ============================================================
   Grafik SVG buatan sendiri — ringan, tanpa library tambahan.
   ============================================================ */

function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width || 0;
      setWidth(Math.floor(w));
    });
    ro.observe(el);
    setWidth(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/** Plafon sumbu Y yang "rapi": 1 / 2 / 2,5 / 5 × 10^n. */
function niceCeil(v: number): number {
  if (v <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Kurva halus Catmull-Rom → Bezier kubik. */
function smoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export interface AreaPoint {
  label: string;
  fullLabel: string;
  value: number;
  /** Baris tambahan di tooltip, mis. ["Pendapatan Rp500.000", "3 invoice"]. */
  tooltipLines: string[];
}

export function AreaChart({
  data,
  formatAxis,
  animKey,
}: {
  data: AreaPoint[];
  formatAxis: (v: number) => string;
  animKey: string;
}) {
  const { ref, width } = useMeasure<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const height = width > 0 && width < 480 ? 240 : 300;
  const padL = 56, padR = 14, padT = 18, padB = 30;
  const innerW = Math.max(10, width - padL - padR);
  const innerH = height - padT - padB;
  const maxV = niceCeil(Math.max(0, ...data.map((d) => d.value)) * 1.05);
  const x = (i: number) => padL + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => padT + innerH - (v / maxV) * innerH;
  const pts = data.map((d, i) => ({ x: x(i), y: y(d.value) }));
  const line = smoothPath(pts);
  const area = pts.length
    ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${padT + innerH} L ${pts[0].x.toFixed(1)} ${padT + innerH} Z`
    : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxV);
  const maxLabels = Math.max(2, Math.floor(innerW / 64));
  const labelStep = Math.max(1, Math.ceil(data.length / maxLabels));

  function onPointer(e: React.PointerEvent<SVGSVGElement>) {
    if (!data.length || width === 0) return;
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0, bestDist = Infinity;
    pts.forEach((p, i) => {
      const dist = Math.abs(p.x - px);
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    setActive(best);
  }

  const activePt = active != null ? pts[active] : null;
  const tipW = 190;
  const tipLeft = activePt ? Math.min(Math.max(activePt.x - tipW / 2, 4), Math.max(4, width - tipW - 4)) : 0;

  return (
    <div ref={ref} className="relative w-full min-w-0 select-none overflow-hidden">
      {width > 0 && (
        <svg
          width={width}
          height={height}
          className="block touch-pan-y"
          role="img"
          aria-label="Grafik area"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
        >
          <defs>
            <linearGradient id={`area-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#142b4a" stopOpacity="0.32" />
              <stop offset="45%" stopColor="#2563eb" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id={`line-${gid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#142b4a" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>

          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-navy-700 dark:text-slate-300" strokeOpacity={i === 0 ? 0.18 : 0.07} strokeDasharray={i === 0 ? undefined : "3 5"} />
              <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fontWeight="600" fill="#94a3b8">
                {formatAxis(t)}
              </text>
            </g>
          ))}

          <g key={animKey}>
            {pts.length > 1 && <path d={area} fill={`url(#area-${gid})`} className="chart-area-in" />}
            {pts.length > 1 && (
              <path
                d={line}
                fill="none"
                stroke={`url(#line-${gid})`}
                strokeWidth="3"
                strokeLinecap="round"
                pathLength={1}
                className="chart-line-in"
              />
            )}
          </g>

          {activePt && (
            <line x1={activePt.x} x2={activePt.x} y1={padT} y2={padT + innerH} stroke="#2563eb" strokeOpacity="0.35" strokeDasharray="3 4" />
          )}
          {pts.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={active === i ? 5.5 : data.length > 20 ? 2.2 : 3.2}
              fill={active === i ? "#2563eb" : "#fff"}
              stroke="#2563eb"
              strokeWidth={active === i ? 2.5 : 2}
              className="transition-all duration-150"
            />
          ))}

          {data.map((d, i) =>
            i % labelStep === 0 || i === data.length - 1 ? (
              <text
                key={i}
                x={Math.min(Math.max(x(i), padL + 4), width - padR - 4)}
                y={height - 8}
                textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
                fontSize="11"
                fontWeight={active === i ? "800" : "600"}
                fill={active === i ? "currentColor" : "#94a3b8"} className={active === i ? "text-navy-700 dark:text-slate-50" : undefined}
              >
                {d.label}
              </text>
            ) : null
          )}
        </svg>
      )}

      {active != null && data[active] && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-2xl border border-white/60 bg-navy-700/95 px-3.5 py-2.5 text-white shadow-soft backdrop-blur"
          style={{ left: tipLeft, width: tipW }}
        >
          <p className="text-[11px] font-bold uppercase tracking-wide text-sky2">{data[active].fullLabel}</p>
          {data[active].tooltipLines.map((l, i) => (
            <p key={i} className={i === 0 ? "mt-0.5 text-base font-extrabold leading-tight" : "text-xs font-semibold text-slate-300"}>
              {l}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Donat ---------------- */

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
  display: string;
}

export function DonutChart({
  segments,
  centerLabel,
  centerValue,
  emptyText,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
  emptyText: string;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const size = 172, stroke = 24, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let acc = 0;
  const arcs = segments.map((s) => {
    const frac = total > 0 ? s.value / total : 0;
    const start = acc;
    acc += frac;
    return { ...s, frac, start };
  });

  if (total <= 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-4">
        <div className="flex h-[172px] w-[172px] items-center justify-center rounded-full border-[24px] border-slate-100 dark:border-slate-800 text-center">
          <span className="px-4 text-xs font-semibold text-slate-400 dark:text-slate-500">{emptyText}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative chart-donut-in" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" className="text-navy-50 dark:text-slate-800" strokeWidth={stroke} />
          {arcs.filter((a) => a.frac > 0).map((a) => (
            <circle
              key={a.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={a.color}
              strokeWidth={stroke}
              strokeLinecap="butt"
              strokeDasharray={`${Math.max(a.frac * c - 2.5, 0.5)} ${c}`}
              strokeDashoffset={-a.start * c}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{centerLabel}</p>
          <p className="break-words text-lg font-extrabold leading-tight text-navy-700 dark:text-slate-50">{centerValue}</p>
        </div>
      </div>
      <ul className="w-full space-y-2">
        {arcs.map((a) => (
          <li key={a.label} className="flex items-center gap-2.5 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: a.color }} />
            <span className="min-w-0 flex-1 truncate font-semibold text-slate-700 dark:text-slate-200">{a.label}</span>
            <span className="shrink-0 whitespace-nowrap font-extrabold text-navy-700 dark:text-slate-50">{a.display}</span>
            <span className="w-12 shrink-0 text-right text-xs font-bold text-slate-400 dark:text-slate-500">
              {total > 0 ? `${(a.frac * 100).toFixed(1).replace(".", ",")}%` : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Batang peringkat (Top 5) ---------------- */

export interface RankItem {
  name: string;
  value: number;
  display: string;
  sub?: string;
}

export function RankBars({ items, emptyText }: { items: RankItem[]; emptyText: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className="py-6 text-center text-sm font-semibold text-slate-400 dark:text-slate-500">{emptyText}</p>;
  return (
    <ol className="space-y-3.5">
      {items.map((it, i) => (
        <li key={it.name + i}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold text-slate-700 dark:text-slate-200">
              <span className="mr-1.5 font-extrabold text-brand">{i + 1}.</span>
              {it.name}
              {it.sub && <span className="ml-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">{it.sub}</span>}
            </span>
            <span className="shrink-0 font-extrabold text-navy-700 dark:text-slate-50">{it.display}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-navy-50 dark:bg-navy-800/60">
            <div
              className={cx("h-full rounded-full bg-gradient-to-r from-navy-700 via-brand to-sky2 chart-bar-in")}
              style={{ width: `${Math.max(3, (it.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
