import { NextResponse } from "next/server";
import { openCustomerStatus } from "../../../lib/server/status-pelanggan";

/**
 * Halaman status pelanggan kode + PIN (Tahap E).
 * POST { code, pin } — PIN hanya di body, tidak pernah di URL.
 *
 * Semua kegagalan autentikasi dijawab pesan generik yang sama
 * (401), tidak membocorkan ada/tidaknya kode. Percobaan dibatasi
 * per IP di memori server (pola bot chat) ditambah kunci PIN
 * dokumen 5x salah = 15 menit di database.
 */
export const dynamic = "force-dynamic";

const GENERIC_ERROR =
  "Kode atau PIN belum cocok. Periksa lagi kode dan PIN dari pesan kami. Bila berkali-kali gagal, tunggu 15 menit lalu coba lagi, atau hubungi GTG Computer lewat WhatsApp.";

const hits = new Map<string, number[]>();
function rateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > limit;
}

function json(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(`status-pelanggan:${ip}`, 8, 15 * 60 * 1000)) {
    return json(
      { ok: false, message: "Terlalu banyak percobaan. Coba lagi setelah 15 menit, atau hubungi GTG Computer lewat WhatsApp." },
      429,
    );
  }
  const body = (await req.json().catch(() => null)) as { code?: unknown; pin?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.slice(0, 300) : "";
  const pin = typeof body?.pin === "string" ? body.pin.slice(0, 16) : "";
  if (!code || !pin) return json({ ok: false, message: GENERIC_ERROR }, 401);
  try {
    const result = await openCustomerStatus(code, pin);
    if (result === "belum_aktif") {
      return json(
        { ok: false, message: "Cek status sedang belum aktif. Silakan chat WhatsApp, kami bantu cekkan." },
        503,
      );
    }
    if (!result) return json({ ok: false, message: GENERIC_ERROR }, 401);
    return json({ ok: true, status: result }, 200);
  } catch {
    return json({ ok: false, message: GENERIC_ERROR }, 401);
  }
}
