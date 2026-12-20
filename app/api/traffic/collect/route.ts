import { NextResponse } from "next/server";
import {
  classifySource,
  cleanReferrerHost,
  cleanTrafficPath,
  coarseLocation,
  deviceFromUserAgent,
  hashTrafficId,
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
 * - visitor/session id acak di-hash di server; IP tidak disimpan
 *   (hanya untuk batas kirim di memori), tanpa cookie pihak ketiga.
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

// Batas kirim sederhana di memori server (per IP, tidak disimpan).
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

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  if (rateLimited(ip)) {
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

  const admin = trafficServiceClient();
  if (!admin) {
    // Tracker di website mengabaikan kegagalan; jangan bocorkan detail.
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  const { error } = await admin.from("traffic_events").insert({
    event_type: eventType,
    visitor_hash: hashTrafficId(body.visitorId as string),
    session_hash: hashTrafficId(body.sessionId as string),
    path,
    referrer_host: referrerHost,
    source: classifySource(referrerHost),
    device: deviceFromUserAgent(req.headers.get("user-agent")),
    country,
    city,
  });
  if (error) {
    // Kemungkinan SQL traffic-gtg.sql belum dijalankan.
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  return new NextResponse(null, { status: 204, headers });
}
