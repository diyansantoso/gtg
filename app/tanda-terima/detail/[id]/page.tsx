"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Copy, Download, Link2, Link2Off, MessageCircle, Pencil, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Shell } from "../../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, PageTitle, StatusBadge, inputCls } from "../../../../components/ui";
import { ReceiptPreview } from "../../../../components/ReceiptPreview";
import { DocumentPreviewPane } from "../../../../components/DocumentPreviewPane";
import { ReceiptStatusFlow } from "../../../../components/ReceiptStatusFlow";
import { ReceiptEstimateUpdate } from "../../../../components/ReceiptEstimateUpdate";
import { nextReceiptStatus, normalizeEstimateHistory, receiptHistoryForDisplay, receiptSyncLabel, receiptWaHref, receiptWaMessage } from "../../../../lib/receipt-flow";
import { SignInfo } from "../../../../components/SignInfo";
import { WaCopyButtons } from "../../../../components/WaCopyButtons";
import { StatusPelangganShare } from "../../../../components/StatusPelangganShare";
import { SendDocumentEmail } from "../../../../components/SendDocumentEmail";
import { useStore } from "../../../../lib/store";
import { RECEIPT_STATUS_OPTIONS } from "../../../../lib/types";
import { receiptNoLabel } from "../../../../lib/utils";
import { clientDisplayName, documentClientCompanyName } from "../../../../lib/client";
import { LinkedWorkNav, linkedNavItems } from "../../../../components/LinkedWorkNav";

export default function TandaTerimaDetailPage() {
  const { db, user, deleteReceipt, setReceiptStatus, setReceiptShare } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const receipt = db.receipts.find((r) => r.id === id);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!receipt) {
    return <Shell><PageTitle title="Tanda terima tidak ditemukan" /><Card><Empty text="Tanda terima ini tidak ada atau sudah dihapus." /></Card></Shell>;
  }
  const client = db.clients.find((c) => c.id === receipt.client_id) || null;
  const work = receipt.work_record_id ? db.work.find((w) => w.id === receipt.work_record_id) || null : null;
  const shareUrl = typeof window !== "undefined"
    ? `${window.location.origin}/tanda-terima/${receipt.share_token}`
    : `/tanda-terima/${receipt.share_token}`;
  // Satu tautan yang sama dikirim ulang tiap tahap; pesan menyesuaikan status.
  const waArgs = { receipt, clientName: client?.name, clientCompanyName: documentClientCompanyName(receipt, client), clientSalutation: client?.salutation, clientWhatsapp: client?.whatsapp, shareUrl };
  const waText = receiptWaMessage(waArgs);
  const waHref = receiptWaHref(waArgs);
  const statusLabel = receiptSyncLabel({ receipt, work, schedules: db.schedules.filter((x) => x.work_record_id === receipt.work_record_id), events: (db.workStageEvents || []).filter((e) => e.work_record_id === receipt.work_record_id) });
  const nextStatus = nextReceiptStatus(receipt.status);
  const nextLabel = nextStatus ? RECEIPT_STATUS_OPTIONS.find((o) => o.value === nextStatus)?.label : null;

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError(""); setNotice("Memproses sync tanda terima dan kartu…");
    const res = await fn();
    setBusy(false);
    if (!res.ok) { setError(res.error || "Gagal."); setNotice(""); } else setNotice("Berhasil: tanda terima dan kartu pekerjaan sudah sync.");
    return res;
  }

  return (
    <Shell>
      <PageTitle title={`Tanda Terima ${receiptNoLabel(receipt.no)}`}
        subtitle={`${receipt.item_name} · ${clientDisplayName(client)}`}
        action={<span className="rounded-full bg-teal-100 px-3 py-1.5 text-sm font-extrabold text-teal-800 ring-1 ring-teal-600/20 dark:bg-teal-950/60 dark:text-teal-200">{statusLabel}{work ? " · sync kartu" : ""}</span>} />
      {work && (
        <div className="mb-4 print:hidden">
          <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Terhubung ke kartu pekerjaan</p>
          <LinkedWorkNav items={linkedNavItems(db, work, "tanda-terima")} label={`Dokumen terhubung tanda terima ${receiptNoLabel(receipt.no)}`} />
        </div>
      )}
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <DocumentPreviewPane
          header={(
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
              <span className="text-sm font-bold text-slate-500 dark:text-slate-400">Dokumen A4 · 210 × 297 mm</span>
              <div className="flex flex-1 gap-2 sm:flex-none">
                <Btn variant="navy" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Printer className="h-4 w-4 shrink-0" /> Print</Btn>
                <Btn variant="outline" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Download className="h-4 w-4 shrink-0" /> Unduh</Btn>
              </div>
            </div>
          )}>
          <ReceiptPreview settings={db.settings} data={{
            no: receipt.no, itemName: receipt.item_name, accessories: receipt.accessories,
            condition: receipt.condition, complaint: receipt.complaint, purpose: receipt.purpose,
            receivedDate: receipt.received_date, estimatedDone: receipt.estimated_done,
            photoData: receipt.photo_data, status: receipt.status, statusLabel, notes: receipt.notes,
            statusHistory: receiptHistoryForDisplay(receipt),
            estimateHistory: normalizeEstimateHistory(receipt.estimate_history),
            clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: documentClientCompanyName(receipt, client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
            signature: receipt.signed_at && receipt.signature_data
              ? { name: receipt.signed_name || client?.name || "-", companyName: receipt.signed_company_name ?? null, at: receipt.signed_at, data: receipt.signature_data }
              : null,
          }} />
          <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-500 print:hidden">
            Unduh: pada dialog cetak pilih tujuan &quot;Simpan sebagai PDF&quot;, kertas A4, skala 100%, matikan &quot;Headers and footers&quot;, nyalakan &quot;Background graphics&quot;.
          </p>
        </DocumentPreviewPane>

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
                <MessageCircle className="h-5 w-5" /> Kirim WA: {statusLabel}
              </a>
              <WaCopyButtons waText={waText} pin={receipt.sign_pin && !receipt.signed_at ? receipt.sign_pin : null} disabled={!receipt.share_enabled} />
              <StatusPelangganShare kind="receipt" shareToken={receipt.share_token} pin={receipt.sign_pin} disabled={!receipt.share_enabled} />
              <SendDocumentEmail kind="receipt" documentId={receipt.id} documentLabel={`Tanda Terima ${receiptNoLabel(receipt.no)}`} clientEmail={client?.email} disabled={!receipt.share_enabled} />
              <SignInfo kind="receipt" id={receipt.id} pin={receipt.sign_pin}
                signedName={receipt.signed_name} signedCompanyName={receipt.signed_company_name} signedAt={receipt.signed_at}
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

          <ReceiptEstimateUpdate receipt={receipt} clientName={client?.name} clientCompanyName={documentClientCompanyName(receipt, client)} clientSalutation={client?.salutation}
            clientWhatsapp={client?.whatsapp} shareUrl={shareUrl} shareEnabled={receipt.share_enabled} />

          <Card>
            <CardHeader title="Status & Tindakan" subtitle={work ? `Sync kartu pekerjaan: ${statusLabel}. Ubah di sini, kartu ikut; ubah tahap kartu, tanda terima ikut.` : "Barang di Workshop → Siap Diambil → Diambil Pelanggan. Waktu tiap perubahan tercatat."} />
            <CardBody className="space-y-3">
              <ReceiptStatusFlow status={receipt.status} busy={busy}
                onChange={(s) => void act(() => setReceiptStatus(receipt.id, s))} />
              {nextStatus && nextLabel && (
                <Btn variant="navy" disabled={busy} className="w-full"
                  onClick={() => void act(() => setReceiptStatus(receipt.id, nextStatus))}>
                  Lanjut ke tahap: {nextLabel}
                </Btn>
              )}
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Setelah ubah status, kirim lagi tautan yang sama lewat tombol WhatsApp di kartu Bagikan — pesan otomatis menyesuaikan tahap barang, berlaku pelanggan ambil sendiri maupun diantar/diambil GTG Computer di lokasi.
              </p>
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
              {notice && <p role="status" className="rounded-xl bg-teal-50 px-3 py-2 text-sm font-bold text-teal-900 dark:bg-teal-950/50 dark:text-teal-100">{notice}</p>}
              <ErrorBox text={error} />
              <Link href="/tanda-terima" className="inline-flex items-center rounded-xl px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Kembali ke daftar tanda terima</Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
