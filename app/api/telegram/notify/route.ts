import { NextResponse } from "next/server";
import type { BotDocKind } from "../../../../lib/telegram/documents";
import { notifyDocumentChanged } from "../../../../lib/telegram/notify";

/**
 * Dipanggil aplikasi setelah status/estimasi/pembayaran dokumen
 * berubah. Mengabari pelanggan yang pernah membuka dokumen ini di
 * bot Telegram, hanya bila statusnya benar-benar berubah.
 * POST { kind: "invoice" | "rab" | "receipt", token: string }
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    kind?: string;
    token?: string;
  } | null;
  const kind = body?.kind as BotDocKind | undefined;
  const token = String(body?.token || "");
  if (!kind || !["invoice", "rab", "receipt"].includes(kind) || token.length < 16) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  try {
    const { sent } = await notifyDocumentChanged(kind, token);
    return NextResponse.json({ ok: true, sent });
  } catch {
    return NextResponse.json({ ok: true, sent: 0 });
  }
}
