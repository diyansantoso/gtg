"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { InvoicePreview, type InvoiceViewData } from "../../../components/InvoicePreview";
import { SignPad } from "../../../components/SignPad";
import { Btn } from "../../../components/ui";
import { getSupabase, isSupabaseConfigured } from "../../../lib/supabase";
import { DEFAULT_SETTINGS, seedDB } from "../../../lib/demo";
import { documentClientCompanyName } from "../../../lib/client";
import type { DocumentSignature, Settings } from "../../../lib/types";
import { deriveStatus, invoiceTotal, paidTotal } from "../../../lib/utils";

/** Halaman invoice publik — tanpa login, hanya membaca satu invoice via token. */
export default function NotaPublikPage() {
  const params = useParams();
  const token = String(params.token || "");
  const [data, setData] = useState<InvoiceViewData | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<"loading" | "ok" | "notfound">("loading");
  const [signature, setSignature] = useState<DocumentSignature | null>(null);
  const [signAvailable, setSignAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupabaseConfigured) {
        // Mode demo: cari di data contoh lokal; token "contoh-token" = INV/00090.
        let db = seedDB();
        try {
          const raw = localStorage.getItem("gtg-kerja-demo-db-v1");
          if (raw) db = { ...db, ...JSON.parse(raw) };
        } catch { /* abaikan */ }
        const inv = db.invoices.find((i) => i.share_token === token && i.share_enabled);
        if (!inv) { if (!cancelled) setState("notfound"); return; }
        const items = db.items.filter((i) => i.invoice_id === inv.id);
        const payments = db.payments.filter((p) => p.invoice_id === inv.id);
        const client = db.clients.find((c) => c.id === inv.client_id);
        const total = invoiceTotal(inv, items);
        const paid = paidTotal(payments);
        if (!cancelled) {
          setSettings(db.settings);
          if (inv.signed_at && inv.signature_data) {
            setSignature({ name: inv.signed_name || client?.name || "-", companyName: inv.signed_company_name ?? null, at: inv.signed_at, data: inv.signature_data });
          }
          setSignAvailable(Boolean(inv.sign_pin) && !inv.signed_at && inv.status !== "batal");
          setData({
            no: inv.no, issueDate: inv.issue_date, dueDate: inv.due_date, discount: inv.discount,
            status: deriveStatus(inv, items, payments), notes: inv.notes,
            clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: documentClientCompanyName(inv, client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
            items, total, paid, remaining: Math.max(total - paid, 0),
          });
          setState("ok");
        }
        return;
      }
      const sb = getSupabase();
      if (!sb) { setState("notfound"); return; }
      const { data: rpc, error } = await sb.rpc("get_public_invoice", { p_token: token });
      if (cancelled) return;
      if (error || !rpc) { setState("notfound"); return; }
      const r = rpc as Record<string, unknown>;
      const s = (r.settings || {}) as Settings;
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      if (r.signed_at && r.signature_data) {
        setSignature({ name: String(r.signed_name || r.client_name || "-"), companyName: (r.signed_company_name as string) || null, at: String(r.signed_at), data: String(r.signature_data) });
      }
      // RPC lama (SQL tanda tangan belum dijalankan) tidak punya
      // sign_available: tombol tanda tangan disembunyikan, dokumen
      // tetap bisa dilihat tanpa PIN.
      setSignAvailable(r.sign_available === true);
      setData({
        no: Number(r.no), issueDate: String(r.issue_date), dueDate: (r.due_date as string) || null,
        discount: Number(r.discount || 0), status: String(r.status), notes: (r.notes as string) || null,
        clientName: String(r.client_name || "-"), clientSalutation: (r.client_salutation as string) || null,
        clientCompanyName: (r.client_company_name as string) || null,
        clientAddress: (r.client_address as string) || null,
        clientWhatsapp: (r.client_whatsapp as string) || null,
        items: (r.items as InvoiceViewData["items"]) || [],
        total: Number(r.total || 0), paid: Number(r.paid || 0), remaining: Number(r.remaining || 0),
      });
      setState("ok");
    })();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      {state === "loading" && <p className="py-16 text-center text-slate-500">Memuat invoice…</p>}
      {state === "notfound" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <h1 className="text-xl font-extrabold text-navy-700">Invoice tidak ditemukan</h1>
          <p className="mt-2 text-sm text-slate-500">Tautan ini tidak valid atau sudah dinonaktifkan. Silakan hubungi GTG Computer untuk tautan terbaru.</p>
        </div>
      )}
      {state === "ok" && data && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="text-sm font-bold text-slate-500">GTG COMPUTER — Invoice</span>
            <div className="flex flex-1 gap-2 sm:flex-none">
              <Btn variant="navy" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Printer className="h-4 w-4 shrink-0" /> Print</Btn>
              <Btn variant="outline" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Download className="h-4 w-4 shrink-0" /> Unduh</Btn>
            </div>
          </div>
          <InvoicePreview data={{ ...data, signature }} settings={settings} paper="A4" />
          <SignPad kind="invoice" token={token} clientName={data.clientName}
            signAvailable={signAvailable} signature={signature}
            onSigned={(sig) => { setSignature(sig); setSignAvailable(false); }} />
          <p className="mt-4 text-center text-xs text-slate-400 print:hidden">
            Invoice digital resmi {settings.business_name || "GTG COMPUTER"} · status pembayaran selalu terkini.
          </p>
        </>
      )}
    </div>
  );
}
