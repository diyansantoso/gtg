import { NextResponse } from "next/server";
import { requireTrafficAdmin } from "../../../lib/traffic/server";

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

  const rangeParam = new URL(req.url).searchParams.get("range") || "7";
  const rangeDays = rangeParam in RANGE_DAYS ? RANGE_DAYS[rangeParam] : 7;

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
  if (rangeError) {
    return NextResponse.json(
      { ok: true, traffic: data, range: null, range_unavailable: true },
      { headers: NO_STORE },
    );
  }
  return NextResponse.json(
    { ok: true, traffic: data, range: rangeData, range_unavailable: false },
    { headers: NO_STORE },
  );
}
