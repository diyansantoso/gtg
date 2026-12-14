/**
 * Notifikasi Telegram saat status dokumen berubah (khusus server).
 *
 * Dipicu aplikasi setelah Diyan mengubah status/estimasi/pembayaran
 * (endpoint /api/telegram/notify). Hanya pelanggan yang pernah
 * membuka dokumen ini di bot (sesi terverifikasi PIN) yang dikabari,
 * dan hanya bila status/estimasi benar-benar berubah sejak terakhir
 * mereka melihatnya — jadi tidak ada notifikasi dobel.
 */
import { sendMessage } from "./api";
import { isBotConfigured } from "./config";
import {
  getServiceClient,
  summaryForSession,
  type BotDocKind,
} from "./documents";
import { markSessionSeen, sessionsForDocument } from "./sessions";

export async function notifyDocumentChanged(
  kind: BotDocKind,
  token: string
): Promise<{ sent: number }> {
  if (!isBotConfigured) return { sent: 0 };
  const sb = getServiceClient();
  if (!sb) return { sent: 0 };
  const summary = await summaryForSession(sb, kind, token);
  if (!summary) return { sent: 0 };
  const sessions = await sessionsForDocument(sb, kind, token);
  let sent = 0;
  for (const session of sessions) {
    const changed =
      session.last_status !== summary.status ||
      (session.last_estimated_done || null) !== summary.estimatedDone;
    if (!changed) continue;
    const ok = await sendMessage(
      Number(session.chat_id),
      `Update ${summary.label}:\n${summary.text}`,
      [
        [
          { text: "Cek Lagi", callback_data: `cek:${session.session_key}` },
          { text: "Lihat Dokumen", url: summary.publicUrl },
        ],
      ]
    );
    if (ok) {
      sent += 1;
      await markSessionSeen(sb, session.session_key, summary);
    }
  }
  return { sent };
}
