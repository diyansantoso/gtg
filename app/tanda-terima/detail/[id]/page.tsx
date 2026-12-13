"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Copy, Download, Link2, Link2Off, MessageCircle, Pencil, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Shell } from "../../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, PageTitle, StatusBadge, inputCls } from "../../../../components/ui";
import { ReceiptPreview } from "../../../../components/ReceiptPreview";
import { SignInfo } from "../../../../components/SignInfo";
import { useStore } from "../../../../lib/store";
import { RECEIPT_STATUS_OPTIONS, type ReceiptStatus } from "../../../../lib/types";
import { formatDateId, receiptNoLabel, waNumber } from "../../../../lib/utils";

export default function TandaTerimaDetailPage() {
  const { db, user, deleteReceipt, setReceiptStatus, setReceiptShare } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const receipt = db.receipts.find((r) => r.id === id);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!receipt) {
    return <Shell><PageTitle title="Tanda terima tidak ditemukan" /><Card><Empty text="Tanda terima ini tidak ada atau sudah dihapus." /></Card></Shell>;
  }
  const client = db.clients.find((c) => c.id === receipt.client_id) || null;
  const shareUrl = typeof window !== "undefined"
    ? `${window.location.origin}/tanda-terima/${receipt.share_token}`
    : `/tanda-terima/${receipt.share_token}`;
  const statusText = receipt.status === "siap_diambil"
    ? `Barang ${receipt.item_name} sudah siap diambil di GTG Computer.`
    : receipt.status === "sudah_diambil"
      ? `Barang ${receipt.item_name} sudah diambil. Terima kasih.`
      : `Barang ${receipt.item_name} sudah kami terima${receipt.estimated_done ? `, estimasi selesai ${formatDateId(receipt.estimated_done)}` : ""}.`;
  const waText = encodeURIComponent(
    `Halo ${client?.name || ""}, berikut tanda terima ${receiptNoLabel(receipt.no)} dari GTG Computer. ${statusText} Lihat tanda terima: ${shareUrl}` +
    (receipt.sign_pin && !receipt.signed_at
      ? `\n\nUntuk tanda tangan penyerah, buka tautan di atas lalu masukkan PIN: ${receipt.sign_pin}`
      : "")
  );
  const waHref = client?.whatsapp ? `https://wa.me/${waNumber(client.whatsapp)}?text=${waText}` : `https://wa.me/?text=${waText}`;

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal.");
    return res;
  }

  return (
    <Shell>
      <PageTitle title={`Tanda Terima ${receiptNoLabel(receipt.no)}`}
        subtitle={`${receipt.item_name} · ${client?.name || "-"}`}
        action={<StatusBadge status={receipt.status} />} />
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="text-sm font-bold text-slate-500 dark:text-slate-400">Dokumen A4 · 210 × 297 mm</span>
            <div className="flex flex-1 gap-2 sm:flex-none">
              <Btn variant="navy" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Printer className="h-4 w-4 shrink-0" /> Cetak A4</Btn>
              <Btn variant="outline" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Download className="h-4 w-4 shrink-0" /> Unduh PDF</Btn>
            </div>
          </div>
          <ReceiptPreview settings={db.settings} data={{
            no: receipt.no, itemName: receipt.item_name, accessories: receipt.accessories,
            condition: receipt.condition, complaint: receipt.complaint, purpose: receipt.purpose,
            receivedDate: receipt.received_date, estimatedDone: receipt.estimated_done,
            photoData: receipt.photo_data, status: receipt.status, notes: receipt.notes,
            clientName: client?.name || "-", clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
            signature: receipt.signed_at && receipt.signature_data
              ? { name: receipt.signed_name || client?.name || "-", at: receipt.signed_at, data: receipt.signature_data }
              : null,
          }} />
          <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-500 print:hidden">
            Unduh PDF: pada dialog cetak pilih tujuan &quot;Simpan sebagai PDF&quot;, kertas A4, skala 100%, matikan &quot;Headers and footers&quot;, nyalakan &quot;Background graphics&quot;.
          </p>
        </div>

        <div className="grid min-w-0 items-start gap-5 print:hidden md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <CardHeader title="Bagikan ke Pelanggan" subtitle={receipt.share_enabled ? "Tautan aktif — pelanggan bisa membuka tanpa login." : "Tautan nonaktif."} />
            <CardBody className="space-y-3">
              <div className="flex gap-2">
                <input readOnly value={shareUrl} className={`${inputCls} min-w-0 flex-1 font-mono text-xs`} aria-label="Tautan tanda terima" />
                <Btn variant="outline" disabled={!receipt.share_enabled} onClick={() => {
                  void navigator.clipboard?.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
                }}>{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} {copied ? "Tersalin" : "Salin"}</Btn>
              </div>
              <a href={waHref} target="_blank" rel="noreferrer"
                className={`flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 ${!receipt.share_enabled ? "pointer-events-none opacity-50" : ""}`}>
                <MessageCircle className="h-5 w-5" /> Kirim via WhatsApp
              </a>
              <SignInfo kind="receipt" id={receipt.id} pin={receipt.sign_pin}
                signedName={receipt.signed_name} signedAt={receipt.signed_at}
                signIp={receipt.sign_ip} lockedUntil={receipt.sign_locked_until} />
              <div className="flex flex-wrap gap-2">
                {receipt.share_enabled ? (
                  <Btn variant="outline" disabled={busy} onClick={() => void act(() => setReceiptShare(receipt.id, false))}><Link2Off className="h-4 w-4" /> Nonaktifkan Tautan</Btn>
                ) : (
                  <Btn variant="outline" disabled={busy} onClick={() => void act(() => setReceiptShare(receipt.id, true))}><Link2 className="h-4 w-4" /> Aktifkan Tautan</Btn>
                )}
                <Btn variant="outline" disabled={busy} onClick={() => { if (confirm("Ganti tautan? Tautan lama berhenti berfungsi.")) void act(() => setReceiptShare(receipt.id, true, true)); }}>
                  <RefreshCw className="h-4 w-4" /> Ganti Tautan
                </Btn>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Status & Tindakan" subtitle="Diterima → Proses → Siap Diambil → Sudah Diambil" />
            <CardBody className="space-y-3">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Status barang
                <select value={receipt.status} disabled={busy}
                  onChange={(e) => void act(() => setReceiptStatus(receipt.id, e.target.value as ReceiptStatus))}
                  className={`${inputCls} mt-1.5`}>
                  {RECEIPT_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <Link href={`/tanda-terima/edit/${receipt.id}`}><Btn variant="navy"><Pencil className="h-4 w-4" /> Edit</Btn></Link>
                {user?.role === "admin" && (
                  <Btn variant="danger" disabled={busy} onClick={() => {
                    if (confirm("Hapus tanda terima ini permanen?")) {
                      void act(async () => { const r = await deleteReceipt(receipt.id); if (r.ok) router.push("/tanda-terima"); return r; });
                    }
                  }}><Trash2 className="h-4 w-4" /> Hapus</Btn>
                )}
              </div>
              <ErrorBox text={error} />
              <Link href="/tanda-terima" className="inline-flex items-center rounded-xl px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Kembali ke daftar tanda terima</Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
