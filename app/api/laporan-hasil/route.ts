import { NextResponse } from "next/server";
import { getServiceClient } from "../../../lib/telegram/documents";
import { DEFAULT_SETTINGS } from "../../../lib/demo";
import type { Settings, WorkReportSnapshot } from "../../../lib/types";

/**
 * Laporan Hasil Pekerjaan publik: token + PIN (pola dokumen GTG).
 * POST { token, pin } — PIN hanya di body, tidak pernah di URL/log.
 * Server (service role) memverifikasi PIN, mengunci 5x salah =
 * 15 menit, lalu mengembalikan snapshot laporan + signed URL foto
 * privat (1 jam) + pengaturan kop. Catatan internal/modal/rahasia
 * tidak pernah ada di snapshot. Semua kegagalan = pesan generik.
 */
export const dynamic = "force-dynamic";

const GENERIC_ERROR =
  "Tautan atau PIN belum cocok. Periksa lagi PIN dari pesan WhatsApp kami. Bila berkali-kali gagal, tunggu 15 menit lalu coba lagi, atau hubungi GTG Computer lewat WhatsApp.";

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
  if (rateLimited(`laporan-hasil:${ip}`, 10, 15 * 60 * 1000)) {
    return json(
      { ok: false, message: "Terlalu banyak percobaan. Coba lagi setelah 15 menit, atau hubungi GTG Computer lewat WhatsApp." },
      429,
    );
  }
  const body = (await req.json().catch(() => null)) as { token?: unknown; pin?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token.slice(0, 200) : "";
  const pin = typeof body?.pin === "string" ? body.pin.trim().slice(0, 16) : "";
  if (!token || !pin) return json({ ok: false, message: GENERIC_ERROR }, 401);

  const sb = getServiceClient();
  if (!sb) {
    return json(
      { ok: false, message: "Laporan sedang belum bisa dibuka dari server. Silakan hubungi GTG Computer lewat WhatsApp." },
      503,
    );
  }
  try {
    const { data: report, error } = await sb
      .from("work_reports")
      .select("id,no,issue_date,snapshot,share_enabled,sign_pin,pin_attempts,pin_locked_until")
      .eq("share_token", token)
      .maybeSingle();
    if (error || !report || !report.share_enabled || !report.sign_pin) {
      return json({ ok: false, message: GENERIC_ERROR }, 401);
    }
    if (report.pin_locked_until && new Date(report.pin_locked_until).getTime() > Date.now()) {
      return json({ ok: false, message: GENERIC_ERROR }, 401);
    }
    if (pin !== report.sign_pin) {
      const attempts = Number(report.pin_attempts || 0) + 1;
      await sb.from("work_reports").update({
        pin_attempts: attempts,
        pin_locked_until: attempts >= 5
          ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
          : null,
      }).eq("id", report.id);
      return json({ ok: false, message: GENERIC_ERROR }, 401);
    }
    await sb.from("work_reports")
      .update({ pin_attempts: 0, pin_locked_until: null })
      .eq("id", report.id);

    const snapshot = report.snapshot as WorkReportSnapshot;
    const photoUrls: Record<string, string> = {};
    for (const photo of snapshot.photos || []) {
      if (!photo.storage_path || photo.storage_path.startsWith("data:")) continue;
      const { data } = await sb.storage
        .from("work-photos")
        .createSignedUrl(photo.storage_path, 3600);
      if (data?.signedUrl) photoUrls[photo.photo_id] = data.signedUrl;
    }
    const { data: settingRows } = await sb.from("app_settings").select("key,value");
    const settings: Settings = { ...DEFAULT_SETTINGS };
    (settingRows || []).forEach((r: { key: string; value: string }) => {
      settings[r.key] = r.value;
    });
    return json({
      ok: true,
      report: {
        no: Number(report.no),
        issueDate: String(report.issue_date),
        snapshot,
        photoUrls,
      },
      settings,
    }, 200);
  } catch {
    return json({ ok: false, message: GENERIC_ERROR }, 401);
  }
}
