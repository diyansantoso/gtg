"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Copy, Download, FilePlus2, Link2, Link2Off, MessageCircle, Pencil, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Shell } from "../../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, PageTitle, StatusBadge, inputCls } from "../../../../components/ui";
import { RabPreview } from "../../../../components/RabPreview";
import { DocumentPreviewPane } from "../../../../components/DocumentPreviewPane";
import { SignInfo } from "../../../../components/SignInfo";
import { WaCopyButtons } from "../../../../components/WaCopyButtons";
import { StatusPelangganShare } from "../../../../components/StatusPelangganShare";
import { SendDocumentEmail } from "../../../../components/SendDocumentEmail";
import { rabSummary, useStore } from "../../../../lib/store";
import { RAB_STATUS_OPTIONS, type RabStatus } from "../../../../lib/types";
import { formatRp, invoiceNoLabel, rabNoLabel } from "../../../../lib/utils";
import { telegramWaSentence } from "../../../../lib/telegram-link";
import { clientDisplayName, documentClientCompanyName } from "../../../../lib/client";
import { rabWaText, waHref as buildWaHref } from "../../../../lib/whatsapp-template";
import { LinkedWorkNav, linkedNavItems } from "../../../../components/LinkedWorkNav";

export default function RabDetailPage() {
  const { db, user, deleteRab, setRabStatus, setRabShare, convertRabToInvoice } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const rab = db.rabs.find((r) => r.id === id);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!rab) {
    return <Shell><PageTitle title="RAB tidak ditemukan" /><Card><Empty text="RAB ini tidak ada atau sudah dihapus." /></Card></Shell>;
  }
  const sum = rabSummary(db, rab);
  const client = db.clients.find((c) => c.id === rab.client_id) || null;
  const invoice = rab.invoice_id ? db.invoices.find((i) => i.id === rab.invoice_id) : null;
  const work = db.work.find((w) => w.id === rab.work_record_id || w.rab_id === rab.id) || null;
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/rab/${rab.share_token}` : `/rab/${rab.share_token}`;
  const waText = rabWaText({
    clientName: client?.name,
    clientCompanyName: documentClientCompanyName(rab, client),
    clientSalutation: client?.salutation,
    rabNo: rab.no,
    title: rab.title,
    total: sum.total,
    validUntil: rab.valid_until,
    shareUrl,
    signPin: rab.sign_pin && !rab.signed_at ? rab.sign_pin : null,
    telegramSentence: telegramWaSentence("rab", rab.share_token),
  });
  const waHref = buildWaHref(client?.whatsapp, waText);

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal.");
    return res;
  }

  return (
    <Shell>
      <PageTitle title={`RAB ${rabNoLabel(rab.no)}`} subtitle={`${rab.title} · ${clientDisplayName(client)}`}
        action={<StatusBadge status={rab.status} />} />
      {work && (
        <div className="mb-4 print:hidden">
          <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Terhubung ke kartu pekerjaan</p>
          <LinkedWorkNav items={linkedNavItems(db, work, ["rab", "invoice"])} label={`Dokumen terhubung RAB ${rabNoLabel(rab.no)}`} />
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
          <RabPreview settings={db.settings} data={{
            no: rab.no, title: rab.title, issueDate: rab.issue_date, validUntil: rab.valid_until,
            discount: rab.discount, taxPercent: rab.tax_percent, dpAmount: rab.dp_amount, notes: rab.notes,
            clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: documentClientCompanyName(rab, client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
            items: sum.items,
            signature: rab.signed_at && rab.signature_data
              ? { name: rab.signed_name || client?.name || "-", companyName: rab.signed_company_name ?? null, at: rab.signed_at, data: rab.signature_data }
              : null,
          }} />
          <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-500 print:hidden">
            Unduh: pada dialog cetak pilih tujuan "Simpan sebagai PDF", kertas A4, skala 100%, matikan "Headers and footers", nyalakan "Background graphics".
          </p>
        </DocumentPreviewPane>

        <div className="grid min-w-0 items-start gap-5 print:hidden md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <CardHeader title="Bagikan ke Pelanggan" subtitle={rab.share_enabled ? "Tautan aktif — pelanggan bisa membuka tanpa login." : "Tautan nonaktif."} />
            <CardBody className="space-y-3">
              <div className="flex gap-2">
                <input readOnly value={shareUrl} className={`${inputCls} min-w-0 flex-1 font-mono text-xs`} aria-label="Tautan RAB" />
                <Btn variant="outline" disabled={!rab.share_enabled} onClick={() => {
                  void navigator.clipboard?.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
                }}>{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} {copied ? "Tersalin" : "Salin"}</Btn>
              </div>
              <a href={waHref} target="_blank" rel="noreferrer"
                onClick={() => { if (rab.status === "draft") void setRabStatus(rab.id, "terkirim"); }}
                className={`flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 ${!rab.share_enabled ? "pointer-events-none opacity-50" : ""}`}>
                <MessageCircle className="h-5 w-5" /> Kirim via WhatsApp
              </a>
              <WaCopyButtons waText={waText} pin={rab.sign_pin && !rab.signed_at ? rab.sign_pin : null} disabled={!rab.share_enabled} />
              <StatusPelangganShare kind="rab" shareToken={rab.share_token} pin={rab.sign_pin} disabled={!rab.share_enabled} />
              <SendDocumentEmail kind="rab" documentId={rab.id} documentLabel={`RAB ${rabNoLabel(rab.no)}`} clientEmail={client?.email} disabled={!rab.share_enabled}
                onSent={() => { if (rab.status === "draft") void setRabStatus(rab.id, "terkirim"); }} />
              <SignInfo kind="rab" id={rab.id} pin={rab.sign_pin}
                signedName={rab.signed_name} signedCompanyName={rab.signed_company_name} signedAt={rab.signed_at}
                signIp={rab.sign_ip} lockedUntil={rab.sign_locked_until} />
              <div className="flex flex-wrap gap-2">
                {rab.share_enabled ? (
                  <Btn variant="outline" disabled={busy} onClick={() => void act(() => setRabShare(rab.id, false))}><Link2Off className="h-4 w-4" /> Nonaktifkan Tautan</Btn>
                ) : (
                  <Btn variant="outline" disabled={busy} onClick={() => void act(() => setRabShare(rab.id, true))}><Link2 className="h-4 w-4" /> Aktifkan Tautan</Btn>
                )}
                <Btn variant="outline" disabled={busy} onClick={() => { if (confirm("Ganti tautan? Tautan lama berhenti berfungsi.")) void act(() => setRabShare(rab.id, true, true)); }}>
                  <RefreshCw className="h-4 w-4" /> Ganti Tautan
                </Btn>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Status & Tindakan" subtitle={`Total ${formatRp(sum.total)}${sum.dp > 0 ? ` · DP ${formatRp(sum.dp)} · sisa ${formatRp(sum.remaining)}` : ""}`} />
            <CardBody className="space-y-3">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Status RAB (internal, tidak tampil di dokumen)
                <select value={rab.status} disabled={busy}
                  onChange={(e) => void act(() => setRabStatus(rab.id, e.target.value as RabStatus))}
                  className={`${inputCls} mt-1.5`}>
                  {RAB_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <Link href={`/rab/edit/${rab.id}`}><Btn variant="navy"><Pencil className="h-4 w-4" /> Edit RAB</Btn></Link>
                {invoice ? (
                  <Link href={`/invoice/detail/${invoice.id}`}>
                    <Btn variant="outline"><FilePlus2 className="h-4 w-4" /> Lihat Invoice {invoiceNoLabel(invoice.no)}</Btn>
                  </Link>
                ) : (
                  <Btn disabled={busy} onClick={() => {
                    if (confirm("Jadikan RAB ini invoice? Item RAB disalin menjadi invoice baru dan status RAB menjadi Disetujui.")) {
                      void act(async () => {
                        const r = await convertRabToInvoice(rab.id);
                        if (r.ok && r.id) { if (r.warning) alert(r.warning); router.push(`/invoice/detail/${r.id}`); }
                        return r;
                      });
                    }
                  }}><FilePlus2 className="h-4 w-4" /> Jadikan Invoice</Btn>
                )}
                {user?.role === "admin" && (
                  <Btn variant="danger" disabled={busy} onClick={() => {
                    if (confirm("Hapus RAB ini permanen beserta itemnya?")) {
                      void act(async () => { const r = await deleteRab(rab.id); if (r.ok) router.push("/rab"); return r; });
                    }
                  }}><Trash2 className="h-4 w-4" /> Hapus RAB</Btn>
                )}
              </div>
              <ErrorBox text={error} />
              <Link href="/rab" className="inline-flex items-center rounded-xl px-2 py-1 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">Kembali ke daftar RAB</Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
