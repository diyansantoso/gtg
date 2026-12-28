import { NextResponse } from "next/server";
import {
  browserFromUserAgent,
  classifySource,
  cleanReferrerHost,
  cleanScreenDimension,
  cleanTrafficPath,
  clientIpAddress,
  coarseLocation,
  deviceFromUserAgent,
  hashTrafficId,
  osFromUserAgent,
  trafficServiceClient,
  validTrafficId,
  type TrafficEventType,
} from "../../../../lib/traffic/server";

/**
 * Penerima event traffic gtg.my.id (pageview / heartbeat /
 * whatsapp_click) dari tracker di public/gtg-bot-widget.js.
 *
 * Keamanan & privasi:
 * - CORS hanya origin gtg.my.id, www.gtg.my.id, dan localhost
 *   untuk pengembangan. Origin lain ditolak 403.
 * - Payload dibatasi 2 KB dan divalidasi ketat; field tak dikenal
 *   diabaikan. Query string tidak disimpan.
 * - visitor/session id acak di-hash di server, tanpa cookie pihak
 *   ketiga. IP pengunjung disimpan hanya untuk ringkasan admin
 *   (tidak ke publik/teknisi, tidak di-log, IP dikosongkan sesudah 90 hari, detail tanpa IP disimpan sepanjang masa).
 * - Browser/OS diparse server dari User-Agent (UA mentah tidak
 *   disimpan); ukuran layar dari tracker divalidasi rentangnya.
 * - Tulis memakai service_role; tabel tertutup untuk publik (RLS).
 */
export const dynamic = "force-dynamic";

const ALLOWED_ORIGINS = new Set([
  "https://gtg.my.id",
  "https://www.gtg.my.id",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

const MAX_BODY_BYTES = 2048;
const EVENT_TYPES = new Set<TrafficEventType>([
  "pageview", "heartbeat", "whatsapp_click",
]);

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

// Batas kirim sederhana di memori server (per IP).
// Heartbeat normal ~2-3x/menit per tab; 120/menit cukup longgar
// untuk banyak tab/NAT bersama, tetap menahan banjir kiriman.
const hits = new Map<string, number[]>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 120;
}

// Rollup agregat harian (untuk rentang 1 tahun/sepanjang masa)
// dipicu dari event masuk, dibatasi sekali per jam per instance
// server. Gagal diam-diam bila SQL rentang belum dijalankan;
// dashboard admin juga menyegarkan rollup saat dibuka.
let lastRollupAt = 0;
let lastRetentionAt = 0;
function maybeRollup(admin: ReturnType<typeof trafficServiceClient>) {
  if (!admin) return;
  const now = Date.now();
  if (now - lastRollupAt >= 3_600_000) {
    lastRollupAt = now;
    void admin.rpc("traffic_rollup_recent").then(
      () => undefined,
      () => undefined,
    );
  }
  // Retensi baru (29 Des 2026) sekali sehari: IP dikosongkan
  // sesudah 90 hari, heartbeat lama dihapus, detail pageview/
  // whatsapp_click disimpan sepanjang masa. RPC baru ini belum
  // ada sebelum SQL dijalankan, jadi gagal diam-diam dan tidak
  // ada data yang terhapus oleh aturan lama.
  if (now - lastRetentionAt >= 86_400_000) {
    lastRetentionAt = now;
    void admin.rpc("traffic_retention_apply").then(
      () => undefined,
      () => undefined,
    );
  }
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin")),
  });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);
  if (!origin || !headers["Access-Control-Allow-Origin"]) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }

  const ipAddress = clientIpAddress(req);
  if (rateLimited(ipAddress || "unknown")) {
    return NextResponse.json({ ok: false }, { status: 429, headers });
  }

  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false }, { status: 413, headers });
  }
  const raw = await req.text().catch(() => "");
  if (!raw || raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false }, { status: 413, headers });
  }
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false }, { status: 400, headers });
  }

  const eventType = body.event;
  const path = cleanTrafficPath(body.path);
  if (
    typeof eventType !== "string"
    || !EVENT_TYPES.has(eventType as TrafficEventType)
    || !validTrafficId(body.visitorId)
    || !validTrafficId(body.sessionId)
    || !path
  ) {
    return NextResponse.json({ ok: false }, { status: 400, headers });
  }

  const referrerHost = cleanReferrerHost(body.referrerHost);
  const { country, city } = coarseLocation(req);
  const userAgent = req.headers.get("user-agent");

  const admin = trafficServiceClient();
  if (!admin) {
    // Tracker di website mengabaikan kegagalan; jangan bocorkan detail.
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  const baseEvent = {
    event_type: eventType,
    visitor_hash: hashTrafficId(body.visitorId as string),
    session_hash: hashTrafficId(body.sessionId as string),
    path,
    referrer_host: referrerHost,
    source: classifySource(referrerHost),
    device: deviceFromUserAgent(userAgent),
    country,
    city,
  };
  const { error } = await admin.from("traffic_events").insert({
    ...baseEvent,
    browser: browserFromUserAgent(userAgent),
    os: osFromUserAgent(userAgent),
    ip_address: ipAddress,
    screen_width: cleanScreenDimension(body.screenWidth),
    screen_height: cleanScreenDimension(body.screenHeight),
  });
  if (error) {
    // SQL traffic-gtg.sql versi baru belum dijalankan ulang (kolom
    // browser/os/ip_address/screen_* belum ada): simpan event dasar
    // saja supaya traffic tidak hilang selama menunggu SQL.
    const kolomBaruBelumAda = /browser|os|ip_address|screen_|column|schema cache/i
      .test(error.message);
    if (kolomBaruBelumAda) {
      const retry = await admin.from("traffic_events").insert(baseEvent);
      if (!retry.error) {
        maybeRollup(admin);
        return new NextResponse(null, { status: 204, headers });
      }
    }
    // Kemungkinan SQL traffic-gtg.sql belum dijalankan sama sekali.
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  maybeRollup(admin);
  return new NextResponse(null, { status: 204, headers });
}
