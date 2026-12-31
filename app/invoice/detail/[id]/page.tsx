"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Ban, Check, Copy, Download, Link2, Link2Off, MessageCircle, Pencil, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Shell } from "../../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, inputCls, PageTitle, StatusBadge } from "../../../../components/ui";
import { InvoicePreview, toViewData } from "../../../../components/InvoicePreview";
import { DocumentPreviewPane } from "../../../../components/DocumentPreviewPane";
import { PaymentProofCell, ProofFilePicker } from "../../../../components/PaymentProof";
import { SignInfo } from "../../../../components/SignInfo";
import { WaCopyButtons } from "../../../../components/WaCopyButtons";
import { StatusPelangganShare } from "../../../../components/StatusPelangganShare";
import { SendDocumentEmail } from "../../../../components/SendDocumentEmail";
import { LengkapiRiwayatInvoice } from "../../../../components/LengkapiRiwayatInvoice";
import { LinkedWorkNav, linkedNavItems } from "../../../../components/LinkedWorkNav";
import { StepperProgres } from "../../../../components/StepperProgres";
import { linkedRabForWork, linkedScheduleForWork } from "../../../../lib/durasi-tahap";
import { parseWorkshopMode } from "../../../../lib/workshop-mode";
import { isBackfilledWork } from "../../../../lib/lengkapi-riwayat";
import { invoiceSummary, useStore } from "../../../../lib/store";
import { clientDisplayName, documentClientCompanyName } from "../../../../lib/client";
import { invoiceWaText, waHref as buildWaHref } from "../../../../lib/whatsapp-template";
import { PAYMENT_METHODS } from "../../../../lib/types";
import { formatDateId, formatRp, invoiceNoLabel, isRefund, parseNum, todayISO } from "../../../../lib/utils";
import { telegramWaSentence } from "../../../../lib/telegram-link";
import { itemKind, itemProfit, summarizeProfit } from "../../../../lib/profit";
import { selesaiTuntasInfo } from "../../../../lib/selesai-tuntas";
import { SelesaiTuntasLabel } from "../../../../components/SelesaiTuntasLabel";

export default function NotaDetailPage() {
  const { db, user, addPayment, updatePayment, voidPayment, setInvoiceStatus, deleteInvoice, setShare } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const inv = db.invoices.find((i) => i.id === id);
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState("Tunai");
  const [paidAt, setPaidAt] = useState(todayISO());
  const [note, setNote] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editedNotice, setEditedNotice] = useState(false);
  const [payNotice, setPayNotice] = useState("");
  const [editPayId, setEditPayId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState(0);
  const [editMethod, setEditMethod] = useState("Tunai");
  const [editPaidAt, setEditPaidAt] = useState(todayISO());
  const [editNote, setEditNote] = useState("");
  const [editReason, setEditReason] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("edited") === "1") {
      setEditedNotice(true);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  if (!inv) {
    return <Shell><PageTitle title="Invoice tidak ditemukan" /><Card><Empty text="Invoice ini tidak ada atau sudah dihapus." /></Card></Shell>;
  }
  const sum = invoiceSummary(db, inv);
  const client = db.clients.find((c) => c.id === inv.client_id) || null;
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/invoice/${inv.share_token}` : `/invoice/${inv.share_token}`;
  const work = inv.work_record_id ? db.work.find((w) => w.id === inv.work_record_id) : null;
  // Template bersama lib/whatsapp-template.ts: nama pelanggan +
  // perusahaan/tempat, tanpa status pembayaran.
  const waText = invoiceWaText({
    clientName: client?.name,
    clientCompanyName: documentClientCompanyName(inv, client),
    clientSalutation: client?.salutation,
    invoiceNo: inv.no,
    // Kartu hasil Lengkapi Riwayat tidak mengubah pesan WhatsApp
    // pelanggan yang sudah berjalan sebelum riwayat dilengkapi.
    workTitle: work && !isBackfilledWork(work) ? work.job_type : null,
    total: sum.total,
    dueDate: inv.due_date,
    shareUrl,
    signPin: inv.sign_pin && !inv.signed_at ? inv.sign_pin : null,
    telegramSentence: telegramWaSentence("invoice", inv.share_token),
  });
  const waHref = buildWaHref(client?.whatsapp, waText);

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal.");
    return res.ok;
  }

  return (
    <Shell>
      <PageTitle title={`Invoice ${invoiceNoLabel(inv.no)}`} subtitle={`${clientDisplayName(client)} · ${formatDateId(inv.issue_date)}`}
        action={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={sum.status} /><SelesaiTuntasLabel info={selesaiTuntasInfo({
          work: db.work.find((w) => w.id === inv.work_record_id), invoice: inv,
          items: db.items, payments: db.payments, schedules: db.schedules, receipts: db.receipts,
        })} /></span>} />
      {work && (
        <div className="mb-4 print:hidden">
          <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">Terhubung ke kartu pekerjaan</p>
          <LinkedWorkNav items={linkedNavItems(db, work, "invoice")} label={`Dokumen terhubung invoice ${invoiceNoLabel(inv.no)}`} />
          <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-800/50">
            <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Progres Pekerjaan sampai Invoice
            </p>
            <StepperProgres work={work} events={db.workStageEvents || []}
              invoice={inv} payments={db.payments} invoiceTotal={sum.total}
              rab={linkedRabForWork(db.rabs, work)} workshopMode={parseWorkshopMode(linkedScheduleForWork(db.schedules, work.id, "datang_workshop")?.description)} locationLabel={linkedScheduleForWork(db.schedules, work.id, "keluar")?.location || null} />
          </div>
        </div>
      )}
      {editedNotice && (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-200 print:hidden" role="status">
          <Check className="h-4 w-4 shrink-0" /> Perubahan invoice berhasil disimpan. Nomor invoice dan tautan publik tetap sama.
        </p>
      )}
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <DocumentPreviewPane
          header={(
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex flex-1 gap-2 sm:flex-none">
                <Btn variant="navy" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Printer className="h-4 w-4 shrink-0" /> Print</Btn>
                <Btn variant="outline" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Download className="h-4 w-4 shrink-0" /> Unduh</Btn>
              </div>
            </div>
          )}>
          <InvoicePreview paper="A4" settings={db.settings}
            data={toViewData(inv, sum.items, sum.total, sum.paid, sum.remaining, sum.status, client)} />
          <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-500 print:hidden">Unduh: pada dialog cetak pilih tujuan "Simpan sebagai PDF", ukuran kertas A4, matikan "Headers and footers" dan nyalakan "Background graphics" agar hanya invoice yang tampil.</p>
        </DocumentPreviewPane>

        <div className="grid min-w-0 items-start gap-5 print:hidden md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <CardHeader title="Bagikan ke Pelanggan" subtitle={inv.share_enabled ? "Tautan aktif — pelanggan bisa membuka tanpa login." : "Tautan nonaktif."} />
            <CardBody className="space-y-3">
              <div className="flex gap-2">
                <input readOnly value={shareUrl} className={`${inputCls} min-w-0 flex-1 font-mono text-xs`} aria-label="Tautan invoice" />
                <Btn variant="outline" disabled={!inv.share_enabled} onClick={() => {
                  void navigator.clipboard?.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
                }}>{copied ? <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-4 w-4" />} {copied ? "Tersalin" : "Salin"}</Btn>
              </div>
              <a href={waHref} target="_blank" rel="noreferrer"
                className={`flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 ${!inv.share_enabled ? "pointer-events-none opacity-50" : ""}`}>
                <MessageCircle className="h-5 w-5" /> Kirim via WhatsApp
              </a>
              <WaCopyButtons waText={waText} pin={inv.sign_pin && !inv.signed_at ? inv.sign_pin : null} disabled={!inv.share_enabled} />
              <StatusPelangganShare kind="invoice" shareToken={inv.share_token} pin={inv.sign_pin} disabled={!inv.share_enabled} />
              <SendDocumentEmail kind="invoice" documentId={inv.id} documentLabel={`Invoice ${invoiceNoLabel(inv.no)}`} clientEmail={client?.email} disabled={!inv.share_enabled} />
              <SignInfo kind="invoice" id={inv.id} pin={inv.sign_pin}
                signedName={inv.signed_name} signedCompanyName={inv.signed_company_name} signedAt={inv.signed_at}
                signIp={inv.sign_ip} lockedUntil={inv.sign_locked_until} />
              <div className="flex flex-wrap gap-2">
                {inv.share_enabled ? (
                  <Btn variant="outline" disabled={busy} onClick={() => void act(() => setShare(inv.id, false))}><Link2Off className="h-4 w-4" /> Nonaktifkan Tautan</Btn>
                ) : (
                  <Btn variant="outline" disabled={busy} onClick={() => void act(() => setShare(inv.id, true))}><Link2 className="h-4 w-4" /> Aktifkan Tautan</Btn>
                )}
                <Btn variant="outline" disabled={busy} onClick={() => { if (confirm("Ganti tautan? Tautan lama berhenti berfungsi.")) void act(() => setShare(inv.id, true, true)); }}>
                  <RefreshCw className="h-4 w-4" /> Ganti Tautan
                </Btn>
              </div>
            </CardBody>
          </Card>

          <LengkapiRiwayatInvoice invoice={inv} items={sum.items} client={client} />

          {user?.role === "admin" && (() => {
            const pf = summarizeProfit(sum.items);
            const profitNet = pf.profit - inv.discount;
            return (
              <Card>
                <CardHeader title="Keuntungan Nyata (Internal Admin)" subtitle="Modal per item transaksi ini. Tidak tampil ke pelanggan, Print, WhatsApp, atau email." />
                <CardBody className="space-y-2 text-sm">
                  {sum.items.map((i) => {
                    const p = itemProfit(i);
                    return (
                      <div key={i.id} className="flex items-start justify-between gap-3 border-b border-slate-50 pb-2 last:border-0 dark:border-slate-800/70">
                        <div className="min-w-0">
                          <p className="break-words font-bold text-navy-700 dark:text-slate-50">{i.description}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {itemKind(i) === "produk" ? "Produk" : "Jasa"} · jual {formatRp(i.unit_price)} × {i.qty}
                            {i.cost_price != null ? ` · modal ${formatRp(i.cost_price)}/${i.unit || "unit"}` : itemKind(i) === "jasa" ? " · modal Rp0" : " · modal belum diisi"}
                          </p>
                        </div>
                        <p className={`shrink-0 whitespace-nowrap font-extrabold ${p == null ? "text-amber-600 dark:text-amber-400" : p < 0 ? "text-red-600 dark:text-red-400" : "text-teal-700 dark:text-teal-300"}`}>
                          {p == null ? "belum dihitung" : formatRp(p)}
                        </p>
                      </div>
                    );
                  })}
                  <div className="space-y-1 rounded-xl bg-teal-50/70 px-3 py-2.5 dark:bg-teal-950/30">
                    <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Keuntungan produk</span><b>{formatRp(pf.profitProduk)}</b></p>
                    <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Keuntungan jasa</span><b>{formatRp(pf.profitJasa)}</b></p>
                    {inv.discount > 0 && <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Diskon invoice</span><b>-{formatRp(inv.discount)}</b></p>}
                    <p className="flex justify-between text-base font-extrabold text-teal-700 dark:text-teal-300"><span>Keuntungan nyata invoice</span><span>{formatRp(profitNet)}</span></p>
                    <p className="flex justify-between text-xs"><span className="text-slate-500 dark:text-slate-400">Uang masuk (dibayar)</span><b>{formatRp(sum.paid)}</b></p>
                    {pf.itemModalBelumDiisi > 0 && (
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{pf.itemModalBelumDiisi} item produk modalnya belum diisi ({formatRp(pf.nilaiModalBelumDiisi)} nilai jual) — keuntungan di atas belum termasuk item itu. Edit invoice untuk mengisi modalnya.</p>
                    )}
                  </div>
                </CardBody>
              </Card>
            );
          })()}

          <Card>
            <CardHeader title="Pembayaran" subtitle={`Total ${formatRp(sum.total)} · dibayar ${formatRp(sum.paid)} · sisa ${formatRp(sum.remaining)}`} />
            <CardBody className="space-y-3">
              {payNotice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" role="status">{payNotice}</p>}
              {sum.payments.map((p) => (
                <div key={p.id} className={`border-b border-slate-50 dark:border-slate-800/70 pb-2 text-sm last:border-0 ${p.voided_at ? "opacity-60" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className={`font-bold ${isRefund(p) ? "text-red-600 dark:text-red-400" : "text-navy-700 dark:text-slate-50"} ${p.voided_at ? "line-through" : ""}`}>{isRefund(p) ? "Refund -" : ""}{formatRp(p.amount)}{p.voided_at ? " · DIBATALKAN" : ""}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateId(p.paid_at)} · {p.method}{p.note ? ` · ${p.note}` : ""}{p.verified_at ? " · Terverifikasi" : ""}</p>
                      {isRefund(p) && p.refund_reason && <p className="text-xs font-semibold text-red-600 dark:text-red-400">Pengembalian tercatat: {p.refund_reason}. Mengurangi kas dan membuka lagi sisa invoice.</p>}
                      {p.correction_reason && <p className="text-xs text-amber-700 dark:text-amber-300">Koreksi admin: {p.correction_reason}</p>}
                      {p.voided_at && <p className="text-xs font-semibold text-red-600 dark:text-red-400">Dibatalkan admin{p.void_reason ? `: ${p.void_reason}` : ""}. Tidak dihitung uang masuk.</p>}
                      {!p.voided_at && <PaymentProofCell payment={p} busy={busy} act={act} />}
                    </div>
                    {user?.role === "admin" && !p.voided_at && (
                      <div className="flex shrink-0 gap-1.5">
                        {!isRefund(p) && <button type="button" className="min-h-[40px] rounded-lg border border-slate-200 px-2.5 text-xs font-bold dark:border-slate-700" onClick={() => { setEditPayId(editPayId === p.id ? null : p.id); setEditAmount(p.amount); setEditMethod(PAYMENT_METHODS.includes(p.method) ? p.method : "Lainnya"); setEditPaidAt(p.paid_at.slice(0, 10)); setEditNote(p.note || ""); setEditReason(""); }}>Koreksi</button>}
                        <button type="button" className="min-h-[40px] rounded-lg border border-red-200 px-2.5 text-xs font-bold text-red-600 dark:border-red-900 dark:text-red-400" onClick={() => { const r = prompt(isRefund(p) ? "Alasan membatalkan refund ini (wajib, tercatat audit):" : "Alasan membatalkan pembayaran ini (wajib, tercatat audit):"); if (r && r.trim()) void act(async () => { const res = await voidPayment(p.id, r); if (res.ok) setPayNotice(isRefund(p) ? "Refund dibatalkan. Kas dan sisa invoice diperbarui." : "Pembayaran dibatalkan. Sisa dan status invoice diperbarui, uang masuk laporan tidak lagi menghitungnya."); return res; }); }}>Batalkan</button>
                      </div>
                    )}
                  </div>
                  {editPayId === p.id && (
                    <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                      <div className="grid grid-cols-2 gap-2">
                        <Field label="Jumlah (Rp)"><input inputMode="numeric" value={editAmount || ""} onChange={(e) => setEditAmount(parseNum(e.target.value))} className={inputCls} /></Field>
                        <Field label="Tanggal"><input type="date" value={editPaidAt} onChange={(e) => setEditPaidAt(e.target.value)} className={inputCls} /></Field>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Field label="Metode"><select value={editMethod} onChange={(e) => setEditMethod(e.target.value)} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
                        <Field label="Catatan"><input value={editNote} onChange={(e) => setEditNote(e.target.value)} className={inputCls} /></Field>
                      </div>
                      <Field label="Alasan koreksi (wajib)"><input value={editReason} onChange={(e) => setEditReason(e.target.value)} className={inputCls} placeholder="cth. salah ketik jumlah" /></Field>
                      <div className="flex gap-2">
                        <Btn variant="navy" disabled={busy} className="flex-1" onClick={() => void act(async () => { const res = await updatePayment(p.id, { amount: editAmount, method: editMethod, paid_at: editPaidAt, note: editNote }, editReason); if (res.ok) { setEditPayId(null); setPayNotice("Koreksi pembayaran tersimpan. Sisa, status, dan uang masuk diperbarui."); } return res; })}>Simpan Koreksi</Btn>
                        <Btn variant="outline" disabled={busy} onClick={() => setEditPayId(null)}>Tutup</Btn>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {sum.payments.length === 0 && <p className="text-sm text-slate-400 dark:text-slate-500">Belum ada pembayaran.</p>}
              <p className="text-xs text-slate-400 dark:text-slate-500">Bukti pembayaran hanya untuk pengguna login dan tidak tampil di tautan invoice publik.</p>
              {sum.status !== "batal" && sum.remaining > 0 && (
                <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Jumlah (Rp)"><input inputMode="numeric" value={amount || ""} onChange={(e) => setAmount(parseNum(e.target.value))} className={inputCls} placeholder={String(sum.remaining)} /></Field>
                    <Field label="Tanggal"><input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className={inputCls} /></Field>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Metode">
                      <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
                        {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                      </select>
                    </Field>
                    <Field label="Catatan"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="cth. Pelunasan" /></Field>
                  </div>
                  <ProofFilePicker file={proofFile} setFile={setProofFile} disabled={busy} />
                  <div className="flex gap-2">
                    <Btn variant="navy" disabled={busy} className="flex-1"
                      onClick={() => void act(async () => { const r = await addPayment(inv.id, amount, method, paidAt, note, proofFile); if (r.ok) { setAmount(0); setNote(""); setProofFile(null); setPayNotice("Pembayaran tercatat. Sisa dan status invoice diperbarui."); } return r; })}>
                      Catat Pembayaran
                    </Btn>
                    <Btn variant="outline" disabled={busy} onClick={() => setAmount(sum.remaining)} className="whitespace-nowrap px-2.5">Lunasi {formatRp(sum.remaining)}</Btn>
                  </div>
                </div>
              )}
              <ErrorBox text={error} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Tindakan Invoice" />
            <CardBody className="flex flex-wrap items-center gap-2">
              {sum.status !== "batal" ? (
                <Link href={`/invoice/edit/${inv.id}`}>
                  <Btn variant="navy"><Pencil className="h-4 w-4" /> Edit Invoice</Btn>
                </Link>
              ) : (
                <>
                  <span title="Aktifkan invoice dulu untuk mengedit">
                    <Btn variant="navy" disabled><Pencil className="h-4 w-4" /> Edit Invoice</Btn>
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Aktifkan invoice dulu untuk mengedit.</span>
                </>
              )}
              {sum.status !== "batal" ? (
                <Btn variant="outline" disabled={busy} onClick={() => { if (confirm("Batalkan invoice ini? Stok produk terlacak akan dikembalikan.")) void act(() => setInvoiceStatus(inv.id, "batal")); }}>
                  <Ban className="h-4 w-4" /> Batalkan Invoice
                </Btn>
              ) : (
                <Btn variant="outline" disabled={busy} onClick={() => void act(() => setInvoiceStatus(inv.id, "belum_lunas"))}>
                  <RefreshCw className="h-4 w-4" /> Aktifkan Lagi
                </Btn>
              )}
              {user?.role === "admin" && (
                <Btn variant="danger" disabled={busy} onClick={() => {
                  if (confirm("Hapus invoice ini permanen beserta item dan pembayarannya?")) {
                    void act(async () => { const r = await deleteInvoice(inv.id); if (r.ok) router.push("/invoice"); return r; });
                  }
                }}><Trash2 className="h-4 w-4" /> Hapus Invoice</Btn>
              )}
              <Link href="/invoice" className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">Kembali ke daftar</Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
