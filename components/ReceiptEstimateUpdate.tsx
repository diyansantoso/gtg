"use client";

import { useState } from "react";
import { CalendarClock, MessageCircle } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls } from "./ui";
import { latestEstimateEvent, normalizeEstimateHistory, receiptEstimateWaHref } from "../lib/receipt-flow";
import { useStore } from "../lib/store";
import { ESTIMATE_REASON_OPTIONS, type Receipt } from "../lib/types";
import { formatDateId, formatDateTimeId } from "../lib/utils";

/**
 * Menu Update Estimasi & Berita di detail tanda terima.
 * Estimasi selesai hanya berubah dari sini: wajib alasan, tercatat
 * riwayat lama -> baru + alasan + waktu di dokumen/tautan publik,
 * lalu pelanggan dikabari lewat WhatsApp dengan tautan yang sama.
 * Tanggal dibiarkan sama = kirim berita saja tanpa mengubah estimasi.
 */
export function ReceiptEstimateUpdate({ receipt, clientName, clientCompanyName, clientSalutation, clientWhatsapp, shareUrl, shareEnabled }: {
  receipt: Receipt;
  clientName?: string | null;
  clientCompanyName?: string | null;
  clientSalutation?: string | null;
  clientWhatsapp?: string | null;
  shareUrl: string;
  shareEnabled: boolean;
}) {
  const { updateReceiptEstimate } = useStore();
  const [newDate, setNewDate] = useState(receipt.estimated_done || "");
  const [reasonChoice, setReasonChoice] = useState(ESTIMATE_REASON_OPTIONS[0]);
  const [reasonText, setReasonText] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const history = normalizeEstimateHistory(receipt.estimate_history);
  const latest = latestEstimateEvent(receipt);
  const waHref = receiptEstimateWaHref({ receipt, clientName, clientCompanyName, clientSalutation, clientWhatsapp, shareUrl });
  const dateChanged = (newDate || null) !== (receipt.estimated_done || null);

  async function submit() {
    const reason = reasonChoice === "Lainnya" ? reasonText.trim() : reasonChoice;
    if (!reason) { setError("Alasan wajib diisi, contoh: menunggu sparepart."); return; }
    if (!dateChanged && !note.trim() && reasonChoice === "Lainnya") {
      setError("Estimasi tidak berubah, jadi isi berita untuk pelanggan.");
      return;
    }
    setBusy(true); setError(""); setSaved(false);
    const res = await updateReceiptEstimate(receipt.id, {
      estimated_done: newDate || null,
      reason,
      note: note.trim() || null,
    });
    setBusy(false);
    if (!res.ok) { setError(res.error || "Gagal menyimpan update estimasi."); return; }
    setSaved(true);
    setNote(""); setReasonText("");
  }

  return (
    <Card>
      <CardHeader title="Update Estimasi & Berita"
        subtitle="Estimasi berubah wajib alasan dan tercatat riwayatnya, supaya pelanggan tahu ini bukan asal ubah. Tanggal sama = berita saja." />
      <CardBody className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Estimasi selesai sekarang:{" "}
          <span className="font-bold text-navy-700 dark:text-slate-50">
            {receipt.estimated_done ? formatDateId(receipt.estimated_done) : "belum ditentukan"}
          </span>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Estimasi selesai baru" optional hint="Kosongkan bila belum bisa ditentukan.">
            <input type="date" value={newDate} onChange={(e) => { setNewDate(e.target.value); setSaved(false); }} className={inputCls} />
          </Field>
          <Field label="Alasan *">
            <select value={reasonChoice} onChange={(e) => setReasonChoice(e.target.value)} className={inputCls}>
              {ESTIMATE_REASON_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </Field>
        </div>
        {reasonChoice === "Lainnya" && (
          <Field label="Alasan lain *">
            <input value={reasonText} onChange={(e) => setReasonText(e.target.value)}
              className={inputCls} placeholder="cth. Menunggu konfirmasi harga sparepart" />
          </Field>
        )}
        <Field label="Berita untuk pelanggan" optional hint="Tampil di dokumen/tautan publik dan ikut terkirim di pesan WhatsApp.">
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            className={inputCls} placeholder="cth. Sparepart sudah dipesan, perkiraan tiba 2 hari lagi. Kami kabari begitu barang siap." />
        </Field>
        {dateChanged && (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Estimasi akan tercatat berubah dari {receipt.estimated_done ? formatDateId(receipt.estimated_done) : "belum ditentukan"}
            {" "}menjadi {newDate ? formatDateId(newDate) : "belum ditentukan"}, lengkap dengan alasan dan waktunya.
          </p>
        )}
        <ErrorBox text={error} />
        <Btn variant="navy" disabled={busy} className="w-full" onClick={() => void submit()}>
          <CalendarClock className="h-4 w-4" /> {busy ? "Menyimpan…" : dateChanged ? "Simpan Update Estimasi" : "Simpan Berita"}
        </Btn>
        {saved && latest && (
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            Tersimpan dan tercatat di riwayat dokumen. Kabari pelanggan sekarang:
          </p>
        )}
        {latest && waHref && (
          <a href={waHref} target="_blank" rel="noreferrer"
            className={`flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 ${!shareEnabled ? "pointer-events-none opacity-50" : ""}`}>
            <MessageCircle className="h-5 w-5" /> Kabari Pelanggan via WA
          </a>
        )}
        {history.length > 0 && (
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Riwayat Estimasi & Berita</p>
            <ul className="mt-2 space-y-2 text-sm">
              {[...history].reverse().map((e, i) => (
                <li key={`${e.at}-${i}`} className="rounded-2xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                  <span className="font-semibold text-navy-700 dark:text-slate-50">
                    {e.from !== e.to
                      ? `Estimasi ${e.from ? formatDateId(e.from) : "belum ditentukan"} → ${e.to ? formatDateId(e.to) : "belum ditentukan"}`
                      : "Berita (estimasi tetap)"}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400"> · {formatDateTimeId(e.at)}</span>
                  <span className="block text-slate-600 dark:text-slate-300">Alasan: {e.reason}</span>
                  {e.note && <span className="block whitespace-pre-line text-slate-600 dark:text-slate-300">{e.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
