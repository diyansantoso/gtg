import { NextResponse } from "next/server";
import { clientIpAddress, requireTrafficAdmin } from "../../../lib/traffic/server";

/**
 * Data dashboard traffic gtg.my.id — khusus admin aktif.
 * Agregasi dihitung RPC public.traffic_dashboard() (hari ini,
 * real-time) dan public.traffic_range(p_days) (pilihan rentang
 * 7/30/90/365 hari atau sepanjang masa dari agregat harian
 * tanpa IP/hash). Hanya service_role yang boleh mengeksekusi;
 * lihat supabase/traffic-gtg.sql. Browser tidak pernah membaca
 * tabel traffic_events langsung.
 *
 * Fail-safe: bila SQL rentang belum dijalankan Diyan, dashboard
 * hari ini tetap tampil dan `range` dikirim null dengan
 * `range_unavailable: true` supaya halaman menampilkan
 * pemberitahuan, bukan error.
 */
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

const RANGE_DAYS: Record<string, number | null> = {
  "7": 7,
  "30": 30,
  "90": 90,
  "365": 365,
  all: null,
};

export async function GET(req: Request) {
  const auth = await requireTrafficAdmin(req);
  if ("error" in auth) {
    for (const [k, v] of Object.entries(NO_STORE)) auth.error.headers.set(k, v);
    return auth.error;
  }

  const params = new URL(req.url).searchParams;
  const rangeParam = params.get("range") || "7";
  const rangeDays = rangeParam in RANGE_DAYS ? RANGE_DAYS[rangeParam] : 7;
  const detailParam = params.get("detail") || "30";
  const detailDays = detailParam in RANGE_DAYS ? RANGE_DAYS[detailParam] : 30;
  const dayParam = params.get("day") || "";
  const dayValid = /^\d{4}-\d{2}-\d{2}$/.test(dayParam)
    && !Number.isNaN(Date.parse(`${dayParam}T00:00:00+08:00`));

  const { data, error } = await auth.admin.rpc("traffic_dashboard");
  if (error) {
    const belumSql = /traffic_dashboard|function|schema cache/i.test(error.message);
    return NextResponse.json(
      {
        error: belumSql
          ? "Tabel traffic belum dibuat. Jalankan supabase/traffic-gtg.sql sekali di Supabase SQL Editor project gtg, lalu muat ulang halaman ini."
          : `Gagal membaca data traffic: ${error.message}`,
      },
      { status: 500, headers: NO_STORE },
    );
  }

  const { data: rangeData, error: rangeError } = await auth.admin
    .rpc("traffic_range", { p_days: rangeDays });

  // Kesehatan penyimpanan + detail lama (29 Des 2026). Fail-safe:
  // sebelum SQL versi ini dijalankan, keduanya null dan halaman
  // menampilkan pemberitahuan, dashboard lain tetap tampil.
  const { data: healthData, error: healthError } = await auth.admin
    .rpc("traffic_storage_health");
  const { data: detailData, error: detailError } = await auth.admin
    .rpc("traffic_detail_sessions", { p_days: detailDays, p_limit: 200 });

  let dayData = null;
  let dayUnavailable = false;
  if (dayValid) {
    const dayRes = await auth.admin.rpc("traffic_day", { p_day: dayParam });
    dayData = dayRes.error ? null : dayRes.data;
    dayUnavailable = Boolean(dayRes.error);
  }

  return NextResponse.json(
    {
      ok: true,
      // IP publik admin yang sedang membuka dashboard, dibaca dari
      // header platform untuk ditampilkan di bar atas halaman
      // Traffic (permintaan Diyan 31 Des 2026). Tidak disimpan ke
      // database/log; retensi IP pengunjung tetap aturan existing
      // (dikosongkan sesudah 90 hari). Endpoint ini khusus admin.
      viewer_ip: clientIpAddress(req),
      traffic: data,
      range: rangeError ? null : rangeData,
      range_unavailable: Boolean(rangeError),
      health: healthError ? null : healthData,
      health_unavailable: Boolean(healthError),
      detail: detailError ? null : detailData,
      detail_unavailable: Boolean(detailError),
      day: dayData,
      day_unavailable: dayUnavailable,
    },
    { headers: NO_STORE },
  );
}
