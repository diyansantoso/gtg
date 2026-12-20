import { NextResponse } from "next/server";
import { requireTrafficAdmin } from "../../../lib/traffic/server";

/**
 * Data dashboard traffic gtg.my.id — khusus admin aktif.
 * Agregasi dihitung RPC public.traffic_dashboard() (hanya
 * service_role yang boleh mengeksekusi; lihat
 * supabase/traffic-gtg.sql). Browser tidak pernah membaca
 * tabel traffic_events langsung.
 */
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET(req: Request) {
  const auth = await requireTrafficAdmin(req);
  if ("error" in auth) {
    for (const [k, v] of Object.entries(NO_STORE)) auth.error.headers.set(k, v);
    return auth.error;
  }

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
  return NextResponse.json({ ok: true, traffic: data }, { headers: NO_STORE });
}
