"use client";

/**
 * Dashboard traffic real-time gtg.my.id (menu Traffic, khusus Admin).
 *
 * Data asli dari /api/traffic (agregasi Supabase), dimuat ulang
 * otomatis tiap 12 detik. Online = sesi aktif 60 detik terakhir
 * (tracker mengirim heartbeat ~25 detik dari gtg-bot-widget.js).
 * Ringkasan global browser/OS/negara/ukuran layar/IP hari ini
 * plus daftar per pengunjung/sesi (kode pendek, status online,
 * perangkat/browser/OS/layar/halaman/sumber/negara/kota/IP/jam/
 * lama kunjungan/klik WA) dengan filter dan sortir client-side,
 * khusus admin (halaman ini memang admin saja); IP tidak pernah
 * tampil ke publik/teknisi dan hash sesi penuh tidak ditampilkan.
 * Tidak ada data contoh yang ditampilkan sebagai data asli:
 * bila belum ada pengunjung, kartu menunjukkan 0 dan daftar kosong.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AppWindow, Eye, Flag, Globe, MessageCircle,
  MonitorSmartphone, RefreshCw, RotateCcw, Scan, Search, Users,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, PageTitle, inputCls, labelCls } from "../../components/ui";
import { getSupabase } from "../../lib/supabase";
import { useStore } from "../../lib/store";

interface ActivePage { path: string; online: number }
interface SourceRow { source: string; pageviews: number }
interface DeviceRow { device: string; pageviews: number }
interface LocationRow { label: string; pageviews: number }
interface BrowserRow { browser: string; pageviews: number }
interface OsRow { os: string; pageviews: number }
interface CountryRow { country: string; pageviews: number }
interface ScreenRow { label: string; pageviews: number }
interface IpRow { ip: string; pageviews: number; last_seen: string }
interface VisitorRow {
  code: string;
  online: boolean;
  device: string;
  browser: string;
  os: string;
  screen: string;
  last_page: string;
  source: string;
  country: string;
  city: string | null;
  ip_address: string | null;
  first_seen: string;
  last_seen: string;
  duration_seconds: number;
  pageviews: number;
  whatsapp_clicked: boolean;
}

interface TrafficData {
  online_now: number;
  visitors_today: number;
  pageviews_today: number;
  whatsapp_clicks_today: number;
  active_pages: ActivePage[];
  sources_today: SourceRow[];
  devices_today: DeviceRow[];
  locations_today: LocationRow[];
  browsers_today?: BrowserRow[];
  os_today?: OsRow[];
  countries_today?: CountryRow[];
  screens_today?: ScreenRow[];
  ips_today?: IpRow[];
  visitors_today_list?: VisitorRow[];
  last_event_at: string | null;
  generated_at: string;
}

interface DimRow { label: string; pageviews: number }
interface TrendRow {
  bucket_start: string;
  pageviews: number;
  visitors: number;
  whatsapp_clicks: number;
}
interface RangeData {
  range_days: number | null;
  from_day: string;
  to_day: string;
  first_data_day: string;
  bucket: "day" | "week" | "month";
  pageviews: number;
  visitors: number;
  sessions: number;
  whatsapp_clicks: number;
  trend: TrendRow[];
  top_pages: DimRow[];
  sources: DimRow[];
  referrers: DimRow[];
  devices: DimRow[];
  browsers: DimRow[];
  countries: DimRow[];
  generated_at: string;
}

const RANGE_OPTIONS: { value: string; label: string }[] = [
  { value: "7", label: "7 hari" },
  { value: "30", label: "30 hari" },
  { value: "90", label: "90 hari" },
  { value: "365", label: "1 tahun" },
  { value: "all", label: "Sepanjang masa" },
];

function formatDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00+08:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Makassar", day: "numeric", month: "short", year: "numeric",
  });
}

function formatBucket(iso: string, bucket: RangeData["bucket"]): string {
  const d = new Date(`${iso}T00:00:00+08:00`);
  if (Number.isNaN(d.getTime())) return iso;
  if (bucket === "month") {
    return d.toLocaleDateString("id-ID", {
      timeZone: "Asia/Makassar", month: "short", year: "numeric",
    });
  }
  return d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Makassar", day: "numeric", month: "short",
  });
}

const SOURCE_LABEL: Record<string, string> = {
  langsung: "Langsung",
  google: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  lainnya: "Lainnya",
};

const DEVICE_LABEL: Record<string, string> = {
  hp: "HP",
  tablet: "Tablet",
  komputer: "Komputer",
  "tidak diketahui": "Tidak diketahui",
};

// Browser/OS disimpan sebagai nama tampil (Chrome, Android, dst);
// hanya kategori cadangan yang perlu diterjemahkan.
const CATEGORY_LABEL: Record<string, string> = {
  lainnya: "Lainnya",
  "tidak diketahui": "Tidak diketahui",
};

function formatWita(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }) + " WITA";
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return "< 1 menit";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} jam ${rest} menit` : `${hours} jam`;
}

function visitorTitle(v: VisitorRow): string {
  const device = DEVICE_LABEL[v.device] || v.device;
  const os = CATEGORY_LABEL[v.os] || v.os;
  return os && os !== "Tidak diketahui" && os !== "Lainnya"
    ? `${device} ${os}`
    : device;
}

type SortKey = "last_seen" | "first_seen" | "duration" | "pageviews"
  | "country" | "device" | "browser";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "last_seen", label: "Terakhir aktif" },
  { value: "first_seen", label: "Pertama terlihat" },
  { value: "duration", label: "Lama kunjungan" },
  { value: "pageviews", label: "Halaman dibuka" },
  { value: "country", label: "Negara" },
  { value: "device", label: "Perangkat" },
  { value: "browser", label: "Browser" },
];

function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block min-w-0">
      <span className={labelCls}>{label}</span>
      <select
        className={inputCls}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

function PercentList({ rows, emptyText }: {
  rows: { label: string; pageviews: number }[];
  emptyText: string;
}) {
  const total = rows.reduce((sum, r) => sum + r.pageviews, 0);
  if (rows.length === 0 || total === 0) {
    return <p className="py-2 text-sm text-slate-500 dark:text-slate-400">{emptyText}</p>;
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = Math.round((r.pageviews / total) * 100);
        return (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold text-slate-700 dark:text-slate-200">{r.label}</span>
              <span className="shrink-0 font-bold text-navy-700 dark:text-slate-50">
                {pct}% <span className="font-medium text-slate-400">({r.pageviews})</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
              <div className="h-full rounded-full bg-aurora" style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function RangeInsights({ data }: { data: RangeData }) {
  const peak = data.trend.reduce<TrendRow | null>(
    (best, t) => (!best || t.pageviews > best.pageviews ? t : best), null);
  const bucketLabel = data.bucket === "day" ? "hari" : data.bucket === "week" ? "minggu" : "bulan";
  const conversion = data.visitors > 0
    ? (data.whatsapp_clicks / data.visitors) * 100 : 0;
  const perBucket = data.trend.length > 0
    ? data.pageviews / data.trend.length : 0;
  const topPage = data.top_pages[0];
  const topSource = data.sources[0];
  const topDevice = data.devices[0];
  const items = [
    {
      label: "Rasio klik WhatsApp",
      value: `${conversion.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`,
      hint: `${data.whatsapp_clicks} klik dari ${data.visitors} pengunjung. Ini angka konversi utama.`,
    },
    {
      label: `Rata-rata per ${bucketLabel}`,
      value: perBucket.toLocaleString("id-ID", { maximumFractionDigits: 1 }),
      hint: "Halaman dibuka rata-rata pada grafik tren.",
    },
    {
      label: `${bucketLabel[0].toUpperCase()}${bucketLabel.slice(1)} tersibuk`,
      value: peak ? formatBucket(peak.bucket_start, data.bucket) : "—",
      hint: peak ? `${peak.pageviews} halaman, ${peak.visitors} pengunjung, ${peak.whatsapp_clicks} klik WA.` : "Belum ada data.",
    },
    {
      label: "Paling menonjol",
      value: topPage?.label ?? "—",
      hint: [
        topSource ? `Sumber: ${SOURCE_LABEL[topSource.label] || topSource.label}` : null,
        topDevice ? `Perangkat: ${DEVICE_LABEL[topDevice.label] || topDevice.label}` : null,
      ].filter(Boolean).join(" · ") || "Belum ada data.",
    },
  ];
  return (
    <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900 dark:bg-teal-950/30">
      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
        Bacaan cepat report ini
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">{item.label}</p>
            <p className="mt-1 truncate text-lg font-extrabold text-navy-700 dark:text-slate-50" title={item.value}>{item.value}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.hint}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Cara membaca: lihat klik WhatsApp dulu, lalu halaman dan sumber
        yang membawanya. Batang biru adalah halaman dibuka; tanda hijau
        WA di bawah tanggal adalah klik WhatsApp pada periode itu.
      </p>
    </div>
  );
}

export default function TrafficPage() {
  const { user } = useStore();
  const [data, setData] = useState<TrafficData | null>(null);
  const [rangeData, setRangeData] = useState<RangeData | null>(null);
  const [rangeUnavailable, setRangeUnavailable] = useState(false);
  const [range, setRange] = useState("7");
  const rangeRef = useRef(range);
  rangeRef.current = range;
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const firstLoad = useRef(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("semua");
  const [countryFilter, setCountryFilter] = useState("semua");
  const [deviceFilter, setDeviceFilter] = useState("semua");
  const [browserFilter, setBrowserFilter] = useState("semua");
  const [osFilter, setOsFilter] = useState("semua");
  const [sourceFilter, setSourceFilter] = useState("semua");
  const [waFilter, setWaFilter] = useState("semua");
  const [sortKey, setSortKey] = useState<SortKey>("last_seen");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const load = useCallback(async () => {
    if (!firstLoad.current) setRefreshing(true);
    try {
      const sb = getSupabase();
      const { data: sessionData } = sb
        ? await sb.auth.getSession()
        : { data: { session: null } };
      const token = sessionData.session?.access_token;
      const res = await fetch(
        `/api/traffic?range=${rangeRef.current}&t=${Date.now()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        throw new Error(body?.error || `Server menjawab ${res.status}.`);
      }
      setData(body.traffic as TrafficData);
      setRangeData((body.range as RangeData | null) ?? null);
      setRangeUnavailable(Boolean(body.range_unavailable));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data traffic.");
    } finally {
      firstLoad.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    void load();
    const timer = setInterval(() => { void load(); }, 12_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [user, load]);

  const visitors = useMemo(
    () => data?.visitors_today_list ?? [],
    [data],
  );
  const filterOptions = useMemo(() => {
    const uniq = (values: string[]) =>
      Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, "id"));
    const toOptions = (values: string[], labels?: Record<string, string>) => [
      { value: "semua", label: "Semua" },
      ...uniq(values).map((v) => ({ value: v, label: labels?.[v] || v })),
    ];
    return {
      country: toOptions(
        visitors.map((v) => v.country || "tidak diketahui"), CATEGORY_LABEL),
      device: toOptions(visitors.map((v) => v.device), DEVICE_LABEL),
      browser: toOptions(visitors.map((v) => v.browser), CATEGORY_LABEL),
      os: toOptions(visitors.map((v) => v.os), CATEGORY_LABEL),
      source: toOptions(visitors.map((v) => v.source), SOURCE_LABEL),
    };
  }, [visitors]);
  const visibleVisitors = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = visitors.filter((v) => {
      if (statusFilter === "online" && !v.online) return false;
      if (statusFilter === "offline" && v.online) return false;
      if (countryFilter !== "semua" && v.country !== countryFilter) return false;
      if (deviceFilter !== "semua" && v.device !== deviceFilter) return false;
      if (browserFilter !== "semua" && v.browser !== browserFilter) return false;
      if (osFilter !== "semua" && v.os !== osFilter) return false;
      if (sourceFilter !== "semua" && v.source !== sourceFilter) return false;
      if (waFilter === "ya" && !v.whatsapp_clicked) return false;
      if (waFilter === "tidak" && v.whatsapp_clicked) return false;
      if (q) {
        const haystack = [
          v.code, v.ip_address || "", v.last_page, v.city || "",
          v.country, v.browser, v.os,
          DEVICE_LABEL[v.device] || v.device,
          SOURCE_LABEL[v.source] || v.source,
        ].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "last_seen") {
        cmp = Date.parse(a.last_seen) - Date.parse(b.last_seen);
      } else if (sortKey === "first_seen") {
        cmp = Date.parse(a.first_seen) - Date.parse(b.first_seen);
      } else if (sortKey === "duration") {
        cmp = a.duration_seconds - b.duration_seconds;
      } else if (sortKey === "pageviews") {
        cmp = a.pageviews - b.pageviews;
      } else if (sortKey === "country") {
        cmp = (a.country || "").localeCompare(b.country || "", "id");
      } else if (sortKey === "device") {
        cmp = (DEVICE_LABEL[a.device] || a.device)
          .localeCompare(DEVICE_LABEL[b.device] || b.device, "id");
      } else if (sortKey === "browser") {
        cmp = (a.browser || "").localeCompare(b.browser || "", "id");
      }
      return cmp * dir;
    });
  }, [visitors, search, statusFilter, countryFilter, deviceFilter,
    browserFilter, osFilter, sourceFilter, waFilter, sortKey, sortDir]);
  const resetFilters = useCallback(() => {
    setSearch("");
    setStatusFilter("semua");
    setCountryFilter("semua");
    setDeviceFilter("semua");
    setBrowserFilter("semua");
    setOsFilter("semua");
    setSourceFilter("semua");
    setWaFilter("semua");
    setSortKey("last_seen");
    setSortDir("desc");
  }, []);

  if (user && user.role !== "admin") {
    return (
      <Shell>
        <PageTitle title="Traffic" />
        <Card>
          <Empty text="Menu ini khusus Admin. Akun Teknisi tidak dapat melihat traffic website." />
        </Card>
      </Shell>
    );
  }

  const cards = [
    { label: "Online sekarang", value: data?.online_now, icon: Activity, hint: "Aktif 60 detik terakhir" },
    { label: "Pengunjung hari ini", value: data?.visitors_today, icon: Users, hint: "Sejak tengah malam WITA" },
    { label: "Halaman dibuka", value: data?.pageviews_today, icon: Eye, hint: "Pageview hari ini" },
    { label: "Klik WhatsApp", value: data?.whatsapp_clicks_today, icon: MessageCircle, hint: "Klik tombol/link WA hari ini" },
  ];

  const belumAdaData = data !== null
    && data.visitors_today === 0
    && data.pageviews_today === 0;

  return (
    <Shell>
      <PageTitle
        title="Traffic gtg.my.id"
        subtitle="Pengunjung website secara real-time. Diperbarui otomatis tiap 12 detik."
        action={(
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-extrabold tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden />
              LIVE
            </span>
            <Btn variant="outline" onClick={() => void load()} disabled={loading || refreshing}>
              <RefreshCw className={`h-4 w-4 ${refreshing ? "motion-safe:animate-spin" : ""}`} aria-hidden />
              Muat ulang
            </Btn>
          </div>
        )}
      />

      {error && (
        <div className="mb-4 space-y-3">
          <ErrorBox text={error} />
          <Btn variant="outline" onClick={() => void load()}>Coba lagi</Btn>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Memuat data traffic">
          {cards.map((c) => (
            <Card key={c.label} className="animate-pulse p-4 sm:p-5">
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{c.label}</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-300 dark:text-slate-700">…</p>
            </Card>
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map((c) => (
              <Card key={c.label} className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{c.label}</p>
                  <c.icon className="h-5 w-5 shrink-0 text-brand dark:text-sky2" aria-hidden />
                </div>
                <p className="mt-2 text-3xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-4xl">
                  {c.value ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{c.hint}</p>
              </Card>
            ))}
          </div>

          {belumAdaData && (
            <Card className="mt-4">
              <Empty text="Belum ada pengunjung tercatat hari ini. Buka gtg.my.id dari HP/browser lain untuk menguji; angka akan muncul di sini dalam beberapa detik." />
            </Card>
          )}

          <Card className="mt-4">
            <CardHeader
              title="Ringkasan rentang"
              subtitle={rangeData
                ? `${formatDay(rangeData.from_day)} – ${formatDay(rangeData.to_day)} · data sejak ${formatDay(rangeData.first_data_day)}`
                : "Pilih rentang waktu ringkasan traffic"}
            />
            <CardBody>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Pilihan rentang traffic"
              >
                {RANGE_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={range === o.value}
                    onClick={() => {
                      setRange(o.value);
                      rangeRef.current = o.value;
                      void load();
                    }}
                    className={range === o.value
                      ? "min-h-[48px] rounded-full bg-navy-700 px-4 py-2 text-sm font-extrabold text-white dark:bg-slate-50 dark:text-navy-700"
                      : "min-h-[48px] rounded-full bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"}
                  >
                    {o.label}
                  </button>
                ))}
              </div>

              {rangeUnavailable ? (
                <p className="mt-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  Ringkasan rentang belum aktif. Jalankan SQL traffic
                  versi terbaru (<span className="font-mono">supabase/traffic-gtg.sql</span>)
                  sekali di Supabase SQL Editor project gtg, lalu muat
                  ulang halaman ini. Data hari ini di atas tetap tampil.
                </p>
              ) : rangeData ? (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {[
                      { label: "Pengunjung", value: rangeData.visitors, hint: "Unik per hari, dijumlah" },
                      { label: "Halaman dibuka", value: rangeData.pageviews, hint: "Total pageview rentang ini" },
                      { label: "Sesi kunjungan", value: rangeData.sessions, hint: "Unik per hari, dijumlah" },
                      { label: "Klik WhatsApp", value: rangeData.whatsapp_clicks, hint: "Klik tombol/link WA" },
                    ].map((c) => (
                      <div
                        key={c.label}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{c.label}</p>
                        <p className="mt-1 text-2xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-3xl">
                          {c.value.toLocaleString("id-ID")}
                        </p>
                        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{c.hint}</p>
                      </div>
                    ))}
                  </div>

                  <RangeInsights data={rangeData} />

                  <h3 className="mt-6 text-sm font-extrabold text-navy-700 dark:text-slate-50">
                    Grafik tren kunjungan &amp; klik WhatsApp
                    {rangeData.bucket === "day" ? " per hari"
                      : rangeData.bucket === "week" ? " per minggu"
                      : " per bulan"}
                  </h3>
                  {rangeData.trend.length === 0 ? (
                    <p className="py-2 text-sm text-slate-500 dark:text-slate-400">
                      Belum ada data pada rentang ini.
                    </p>
                  ) : (
                    <div className="mt-3 flex items-end gap-1 overflow-x-auto pb-1" aria-label="Grafik tren halaman dibuka">
                      {rangeData.trend.map((t) => {
                        const max = Math.max(
                          ...rangeData.trend.map((x) => x.pageviews), 1);
                        const height = Math.max(
                          Math.round((t.pageviews / max) * 96), 4);
                        return (
                          <div
                            key={t.bucket_start}
                            className="flex min-w-[28px] flex-1 flex-col items-center gap-1"
                            title={`${formatBucket(t.bucket_start, rangeData.bucket)}: ${t.pageviews} halaman, ${t.visitors} pengunjung, ${t.whatsapp_clicks} klik WA`}
                          >
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {t.pageviews}
                            </span>
                            <div
                              className="w-full max-w-[36px] rounded-t-md bg-aurora"
                              style={{ height: `${height}px` }}
                              aria-hidden
                            />
                            <span className="whitespace-nowrap text-[11px] text-slate-400 dark:text-slate-500">
                              {formatBucket(t.bucket_start, rangeData.bucket)}
                            </span>
                            <span className={t.whatsapp_clicks > 0
                              ? "whitespace-nowrap rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : "whitespace-nowrap rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-400 dark:bg-slate-800 dark:text-slate-500"}>
                              WA {t.whatsapp_clicks}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-6 grid gap-6 md:grid-cols-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                        Halaman teratas
                      </h3>
                      <div className="mt-3">
                        <PercentList
                          rows={rangeData.top_pages}
                          emptyText="Belum ada halaman dibuka pada rentang ini."
                        />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                        Sumber trafik
                      </h3>
                      <div className="mt-3">
                        <PercentList
                          rows={rangeData.sources.map((s) => ({
                            label: SOURCE_LABEL[s.label] || s.label,
                            pageviews: s.pageviews,
                          }))}
                          emptyText="Belum ada halaman dibuka pada rentang ini."
                        />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                        Situs perujuk
                      </h3>
                      <div className="mt-3">
                        <PercentList
                          rows={rangeData.referrers.map((s) => ({
                            label: s.label === "langsung"
                              ? "Langsung (tanpa perujuk)" : s.label,
                            pageviews: s.pageviews,
                          }))}
                          emptyText="Belum ada halaman dibuka pada rentang ini."
                        />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                        Perangkat
                      </h3>
                      <div className="mt-3">
                        <PercentList
                          rows={rangeData.devices.map((s) => ({
                            label: DEVICE_LABEL[s.label] || s.label,
                            pageviews: s.pageviews,
                          }))}
                          emptyText="Belum ada halaman dibuka pada rentang ini."
                        />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                        Browser
                      </h3>
                      <div className="mt-3">
                        <PercentList
                          rows={rangeData.browsers.map((s) => ({
                            label: CATEGORY_LABEL[s.label] || s.label,
                            pageviews: s.pageviews,
                          }))}
                          emptyText="Belum ada halaman dibuka pada rentang ini."
                        />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
                        Negara
                      </h3>
                      <div className="mt-3">
                        <PercentList
                          rows={rangeData.countries.map((s) => ({
                            label: CATEGORY_LABEL[s.label] || s.label,
                            pageviews: s.pageviews,
                          }))}
                          emptyText="Belum ada halaman dibuka pada rentang ini."
                        />
                      </div>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
                    Rentang panjang memakai agregat angka harian tanpa IP
                    dan tanpa identitas pengunjung. IP hanya tampil pada
                    ringkasan hari ini di bawah dan dibersihkan sesudah
                    90 hari. Sepanjang masa dihitung sejak tracker mulai
                    mencatat ({formatDay(rangeData.first_data_day)}).
                  </p>
                </>
              ) : (
                <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                  Memuat ringkasan rentang…
                </p>
              )}
            </CardBody>
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Halaman aktif" subtitle="Halaman yang sedang dibuka pengunjung online" />
              <CardBody>
                {data.active_pages.length === 0 ? (
                  <p className="py-2 text-sm text-slate-500 dark:text-slate-400">
                    Tidak ada pengunjung online saat ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.active_pages.map((p) => (
                      <li key={p.path} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span className="min-w-0 truncate font-semibold text-slate-700 dark:text-slate-200">{p.path}</span>
                        <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                          {p.online} online
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Sumber trafik hari ini" subtitle="Dari mana pengunjung datang" />
              <CardBody>
                <PercentList
                  rows={data.sources_today.map((s) => ({
                    label: SOURCE_LABEL[s.source] || s.source,
                    pageviews: s.pageviews,
                  }))}
                  emptyText="Belum ada halaman dibuka hari ini."
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Perangkat hari ini"
                subtitle="HP, tablet, atau komputer"
                action={<MonitorSmartphone className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
              />
              <CardBody>
                <PercentList
                  rows={data.devices_today.map((d) => ({
                    label: DEVICE_LABEL[d.device] || d.device,
                    pageviews: d.pageviews,
                  }))}
                  emptyText="Belum ada halaman dibuka hari ini."
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Lokasi kasar hari ini" subtitle="Negara/kota dari platform, bila tersedia" />
              <CardBody>
                <PercentList
                  rows={data.locations_today.map((l) => ({
                    label: l.label,
                    pageviews: l.pageviews,
                  }))}
                  emptyText="Lokasi belum tersedia dari platform untuk pengunjung hari ini."
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Browser hari ini"
                subtitle="Browser pengunjung dari halaman yang dibuka"
                action={<AppWindow className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
              />
              <CardBody>
                <PercentList
                  rows={(data.browsers_today ?? []).map((b) => ({
                    label: CATEGORY_LABEL[b.browser] || b.browser,
                    pageviews: b.pageviews,
                  }))}
                  emptyText="Belum ada halaman dibuka hari ini."
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="OS hari ini"
                subtitle="Sistem operasi pengunjung dari halaman yang dibuka"
                action={<MonitorSmartphone className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
              />
              <CardBody>
                <PercentList
                  rows={(data.os_today ?? []).map((o) => ({
                    label: CATEGORY_LABEL[o.os] || o.os,
                    pageviews: o.pageviews,
                  }))}
                  emptyText="Belum ada halaman dibuka hari ini."
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Negara hari ini"
                subtitle="Negara pengunjung dari platform, bila tersedia"
                action={<Flag className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
              />
              <CardBody>
                <PercentList
                  rows={(data.countries_today ?? []).map((c) => ({
                    label: CATEGORY_LABEL[c.country] || c.country,
                    pageviews: c.pageviews,
                  }))}
                  emptyText="Belum ada halaman dibuka hari ini."
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Ukuran layar hari ini"
                subtitle="Lebar × tinggi layar pengunjung (piksel)"
                action={<Scan className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
              />
              <CardBody>
                <PercentList
                  rows={(data.screens_today ?? []).map((sc) => ({
                    label: CATEGORY_LABEL[sc.label] || sc.label,
                    pageviews: sc.pageviews,
                  }))}
                  emptyText="Belum ada halaman dibuka hari ini."
                />
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader
                title="IP hari ini"
                subtitle="Alamat IP pengunjung, khusus admin — 20 terakhir terlihat"
                action={<Globe className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
              />
              <CardBody>
                {(data.ips_today ?? []).length === 0 ? (
                  <p className="py-2 text-sm text-slate-500 dark:text-slate-400">
                    Belum ada IP tercatat hari ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(data.ips_today ?? []).map((row) => (
                      <li key={row.ip} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 text-sm">
                        <span className="min-w-0 break-all font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {row.ip}
                        </span>
                        <span className="shrink-0 text-slate-500 dark:text-slate-400">
                          {row.pageviews} halaman dibuka · terakhir {formatWita(row.last_seen)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <Card className="mt-4">
            <CardHeader
              title="Pengunjung Hari Ini"
              subtitle="Per perangkat / sesi kunjungan, maks 100 sesi terakhir aktif"
              action={<Users className="h-5 w-5 text-brand dark:text-sky2" aria-hidden />}
            />
            <CardBody>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                <label className="col-span-2 block min-w-0 md:col-span-3 xl:col-span-2">
                  <span className={labelCls}>Cari kode / IP / halaman / kota</span>
                  <span className="relative block">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
                    <input
                      className={`${inputCls} pl-11`}
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Contoh: A3F9, Denpasar, /harga"
                    />
                  </span>
                </label>
                <FilterSelect
                  label="Status"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: "semua", label: "Semua" },
                    { value: "online", label: "Online" },
                    { value: "offline", label: "Offline" },
                  ]}
                />
                <FilterSelect label="Negara" value={countryFilter}
                  onChange={setCountryFilter} options={filterOptions.country} />
                <FilterSelect label="Perangkat" value={deviceFilter}
                  onChange={setDeviceFilter} options={filterOptions.device} />
                <FilterSelect label="Browser" value={browserFilter}
                  onChange={setBrowserFilter} options={filterOptions.browser} />
                <FilterSelect label="OS" value={osFilter}
                  onChange={setOsFilter} options={filterOptions.os} />
                <FilterSelect label="Sumber" value={sourceFilter}
                  onChange={setSourceFilter} options={filterOptions.source} />
                <FilterSelect
                  label="Klik WhatsApp"
                  value={waFilter}
                  onChange={setWaFilter}
                  options={[
                    { value: "semua", label: "Semua" },
                    { value: "ya", label: "Sudah klik" },
                    { value: "tidak", label: "Belum klik" },
                  ]}
                />
                <FilterSelect
                  label="Sortir"
                  value={sortKey}
                  onChange={(v) => setSortKey(v as SortKey)}
                  options={SORT_OPTIONS}
                />
                <FilterSelect
                  label="Arah sortir"
                  value={sortDir}
                  onChange={(v) => setSortDir(v as "desc" | "asc")}
                  options={[
                    { value: "desc", label: "Terbesar / terbaru dulu" },
                    { value: "asc", label: "Terkecil / terlama dulu" },
                  ]}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  Menampilkan {visibleVisitors.length} dari {visitors.length} sesi
                </p>
                <Btn variant="outline" onClick={resetFilters}>
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  Reset filter
                </Btn>
              </div>

              {visitors.length === 0 ? (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                  Belum ada sesi pengunjung tercatat hari ini. Buka gtg.my.id
                  dari HP/browser lain untuk menguji.
                </p>
              ) : visibleVisitors.length === 0 ? (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                  Tidak ada pengunjung yang cocok dengan filter. Ubah filter
                  atau klik Reset filter.
                </p>
              ) : (
                <div className="mt-4 grid gap-3 lg:grid-cols-2">
                  {visibleVisitors.map((v) => (
                    <article
                      key={`${v.code}-${v.first_seen}`}
                      className="min-w-0 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-extrabold text-navy-700 dark:text-slate-50">
                            Pengunjung #{v.code} · {visitorTitle(v)}
                          </h3>
                          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            {CATEGORY_LABEL[v.browser] || v.browser}
                            {" · layar "}
                            {CATEGORY_LABEL[v.screen] || v.screen}
                          </p>
                        </div>
                        <span className={v.online
                          ? "shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "shrink-0 rounded-full bg-slate-200/80 px-3 py-1 text-xs font-extrabold text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                          {v.online ? "Online" : "Offline"}
                        </span>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">Halaman</dt>
                          <dd className="truncate font-semibold text-slate-700 dark:text-slate-200">{v.last_page}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">Sumber</dt>
                          <dd className="truncate font-semibold text-slate-700 dark:text-slate-200">
                            {SOURCE_LABEL[v.source] || v.source}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">Negara / Kota</dt>
                          <dd className="truncate font-semibold text-slate-700 dark:text-slate-200">
                            {CATEGORY_LABEL[v.country] || v.country}
                            {v.city ? ` · ${v.city}` : ""}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">IP</dt>
                          <dd className="break-all font-mono font-semibold text-slate-700 dark:text-slate-200">
                            {v.ip_address || "Tidak diketahui"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">Pertama terlihat</dt>
                          <dd className="font-semibold text-slate-700 dark:text-slate-200">{formatWita(v.first_seen)}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">Terakhir aktif</dt>
                          <dd className="font-semibold text-slate-700 dark:text-slate-200">
                            {v.online ? "baru saja" : formatWita(v.last_seen)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">Lama kunjungan</dt>
                          <dd className="font-semibold text-slate-700 dark:text-slate-200">
                            {formatDuration(v.duration_seconds)}
                            {` · ${v.pageviews} halaman`}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-400 dark:text-slate-500">WhatsApp</dt>
                          <dd className={v.whatsapp_clicked
                            ? "font-bold text-emerald-600 dark:text-emerald-400"
                            : "font-semibold text-slate-700 dark:text-slate-200"}>
                            {v.whatsapp_clicked ? "Sudah klik" : "Belum klik"}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
              <p className="mt-4 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
                Kode pengunjung acak dari hash sesi, tanpa nama/nomor WA.
                IP penuh hanya tampil untuk admin. Data lama sebelum kolom
                browser/OS/IP/layar ada tampil sebagai Tidak diketahui.
              </p>
            </CardBody>
          </Card>

          <p className="mt-4 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
            Terakhir diperbarui {formatWita(data.generated_at)}
            {data.last_event_at ? ` · event terakhir ${formatWita(data.last_event_at)}` : ""}.
            Data disimpan tanpa nama pengunjung dan tanpa cookie pihak ketiga;
            id pengunjung acak di-hash di server. IP pengunjung hanya tampil
            di dashboard admin ini. Event lebih dari 90 hari (termasuk IP)
            dibersihkan dengan fungsi traffic_cleanup_old().
          </p>
        </>
      ) : null}
    </Shell>
  );
}
