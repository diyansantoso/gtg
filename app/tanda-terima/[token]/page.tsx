"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { ReceiptPreview, type ReceiptViewData } from "../../../components/ReceiptPreview";
import { SignPad } from "../../../components/SignPad";
import { Btn } from "../../../components/ui";
import { kopTagline } from "../../../components/Brand";
import { getSupabase, isSupabaseConfigured } from "../../../lib/supabase";
import { DEFAULT_SETTINGS, seedDB } from "../../../lib/demo";
import { documentClientCompanyName } from "../../../lib/client";
import type { DocumentSignature, ReceiptStatus, Settings } from "../../../lib/types";
import { normalizeEstimateHistory, normalizeStatusHistory, receiptHistoryForDisplay } from "../../../lib/receipt-flow";

/** Halaman tanda terima publik — tanpa login, via token. */
export default function TandaTerimaPublikPage() {
  const params = useParams();
  const token = String(params.token || "");
  const [data, setData] = useState<ReceiptViewData | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<"loading" | "ok" | "notfound">("loading");
  const [signature, setSignature] = useState<DocumentSignature | null>(null);
  const [signAvailable, setSignAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupabaseConfigured) {
        let db = seedDB();
        try {
          const raw = localStorage.getItem("gtg-kerja-demo-db-v1");
          if (raw) db = { ...db, ...JSON.parse(raw) };
        } catch { /* abaikan */ }
        const receipt = db.receipts?.find((r) => r.share_token === token && r.share_enabled);
        if (!receipt) { if (!cancelled) setState("notfound"); return; }
        const client = db.clients.find((c) => c.id === receipt.client_id);
        if (!cancelled) {
          setSettings(db.settings);
          if (receipt.signed_at && receipt.signature_data) {
            setSignature({ name: receipt.signed_name || client?.name || "-", companyName: receipt.signed_company_name ?? null, at: receipt.signed_at, data: receipt.signature_data });
          }
          setSignAvailable(Boolean(receipt.sign_pin) && !receipt.signed_at);
          setData({
            no: receipt.no, itemName: receipt.item_name, accessories: receipt.accessories,
            condition: receipt.condition, complaint: receipt.complaint, purpose: receipt.purpose,
            receivedDate: receipt.received_date, estimatedDone: receipt.estimated_done,
            photoData: receipt.photo_data, status: receipt.status, notes: receipt.notes,
            statusHistory: receiptHistoryForDisplay(receipt),
            estimateHistory: normalizeEstimateHistory(receipt.estimate_history),
            clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: documentClientCompanyName(receipt, client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
          });
          setState("ok");
        }
        return;
      }
      const sb = getSupabase();
      if (!sb) { setState("notfound"); return; }
      const { data: rpc, error } = await sb.rpc("get_public_receipt", { p_token: token });
      if (cancelled) return;
      if (error || !rpc) { setState("notfound"); return; }
      const r = rpc as Record<string, unknown>;
      const s = (r.settings || {}) as Settings;
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      if (r.signed_at && r.signature_data) {
        setSignature({ name: String(r.signed_name || r.client_name || "-"), companyName: (r.signed_company_name as string) || null, at: String(r.signed_at), data: String(r.signature_data) });
      }
      setSignAvailable(r.sign_available === true);
      setData({
        no: Number(r.no), itemName: String(r.item_name || "Barang"),
        accessories: (r.accessories as string) || null,
        condition: (r.condition as string) || null,
        complaint: (r.complaint as string) || null,
        purpose: (r.purpose as string) || null,
        receivedDate: String(r.received_date),
        estimatedDone: (r.estimated_done as string) || null,
        photoData: (r.photo_data as string) || null,
        status: (r.status as ReceiptStatus) || "diterima",
        statusHistory: normalizeStatusHistory(r.status_history),
        estimateHistory: normalizeEstimateHistory(r.estimate_history),
        notes: (r.notes as string) || null,
        clientName: String(r.client_name || "-"), clientSalutation: (r.client_salutation as string) || null,
        clientCompanyName: (r.client_company_name as string) || null,
        clientAddress: (r.client_address as string) || null,
        clientWhatsapp: (r.client_whatsapp as string) || null,
      });
      setState("ok");
    })();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {state === "loading" && <p className="py-16 text-center text-slate-500">Memuat tanda terima…</p>}
      {state === "notfound" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <h1 className="text-xl font-extrabold text-navy-700">Tanda terima tidak ditemukan</h1>
          <p className="mt-2 text-sm text-slate-500">Tautan ini tidak valid atau sudah dinonaktifkan. Silakan hubungi GTG Computer untuk tautan terbaru.</p>
        </div>
      )}
      {state === "ok" && data && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="text-sm font-bold text-slate-500">GTG COMPUTER — Tanda Terima</span>
            <div className="flex flex-1 gap-2 sm:flex-none">
              <Btn variant="navy" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Printer className="h-4 w-4 shrink-0" /> Print</Btn>
              <Btn variant="outline" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Download className="h-4 w-4 shrink-0" /> Unduh</Btn>
            </div>
          </div>
          <ReceiptPreview data={{ ...data, signature }} settings={settings} />
          <SignPad kind="receipt" token={token} clientName={data.clientName}
            signAvailable={signAvailable} signature={signature}
            onSigned={(sig) => { setSignature(sig); setSignAvailable(false); }} />
          <p className="mt-4 text-center text-xs text-slate-400 print:hidden">
            Tanda terima resmi {settings.business_name || "GTG COMPUTER"} · {kopTagline(settings)}.
          </p>
        </>
      )}
    </div>
  );
}
