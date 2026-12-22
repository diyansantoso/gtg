"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { RabPreview, type RabViewData } from "../../../components/RabPreview";
import { SignPad } from "../../../components/SignPad";
import { Btn } from "../../../components/ui";
import { kopTagline } from "../../../components/Brand";
import { getSupabase, isSupabaseConfigured } from "../../../lib/supabase";
import { DEFAULT_SETTINGS, seedDB } from "../../../lib/demo";
import { documentClientCompanyName } from "../../../lib/client";
import type { DocumentSignature, Settings } from "../../../lib/types";

/** Halaman RAB publik — tanpa login, hanya membaca satu RAB via token. */
export default function RabPublikPage() {
  const params = useParams();
  const token = String(params.token || "");
  const [data, setData] = useState<RabViewData | null>(null);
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
        const rab = db.rabs?.find((r) => r.share_token === token && r.share_enabled);
        if (!rab) { if (!cancelled) setState("notfound"); return; }
        const client = db.clients.find((c) => c.id === rab.client_id);
        if (!cancelled) {
          setSettings(db.settings);
          if (rab.signed_at && rab.signature_data) {
            setSignature({ name: rab.signed_name || client?.name || "-", companyName: rab.signed_company_name ?? null, at: rab.signed_at, data: rab.signature_data });
          }
          setSignAvailable(Boolean(rab.sign_pin) && !rab.signed_at && rab.status !== "batal");
          setData({
            no: rab.no, title: rab.title, issueDate: rab.issue_date, validUntil: rab.valid_until,
            discount: rab.discount, taxPercent: rab.tax_percent, dpAmount: rab.dp_amount, notes: rab.notes,
            clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: documentClientCompanyName(rab, client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
            items: (db.rabItems || []).filter((i) => i.rab_id === rab.id),
          });
          setState("ok");
        }
        return;
      }
      const sb = getSupabase();
      if (!sb) { setState("notfound"); return; }
      const { data: rpc, error } = await sb.rpc("get_public_rab", { p_token: token });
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
        no: Number(r.no), title: String(r.title || "Penawaran"),
        issueDate: String(r.issue_date), validUntil: (r.valid_until as string) || null,
        discount: Number(r.discount || 0), taxPercent: Number(r.tax_percent || 0),
        dpAmount: Number(r.dp_amount || 0), notes: (r.notes as string) || null,
        clientName: String(r.client_name || "-"), clientSalutation: (r.client_salutation as string) || null,
        clientCompanyName: (r.client_company_name as string) || null,
        clientAddress: (r.client_address as string) || null,
        clientWhatsapp: (r.client_whatsapp as string) || null,
        items: (r.items as RabViewData["items"]) || [],
      });
      setState("ok");
    })();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {state === "loading" && <p className="py-16 text-center text-slate-500">Memuat RAB…</p>}
      {state === "notfound" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <h1 className="text-xl font-extrabold text-navy-700">RAB tidak ditemukan</h1>
          <p className="mt-2 text-sm text-slate-500">Tautan ini tidak valid atau sudah dinonaktifkan. Silakan hubungi GTG Computer untuk tautan terbaru.</p>
        </div>
      )}
      {state === "ok" && data && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="text-sm font-bold text-slate-500">GTG COMPUTER — RAB</span>
            <div className="flex flex-1 gap-2 sm:flex-none">
              <Btn variant="navy" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Printer className="h-4 w-4 shrink-0" /> Print</Btn>
              <Btn variant="outline" onClick={() => window.print()} className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4"><Download className="h-4 w-4 shrink-0" /> Unduh</Btn>
            </div>
          </div>
          <RabPreview data={{ ...data, signature }} settings={settings} />
          <SignPad kind="rab" token={token} clientName={data.clientName}
            signAvailable={signAvailable} signature={signature}
            onSigned={(sig) => { setSignature(sig); setSignAvailable(false); }} />
          <p className="mt-4 text-center text-xs text-slate-400 print:hidden">
            Penawaran resmi {settings.business_name || "GTG COMPUTER"} · {kopTagline(settings)}.
          </p>
        </>
      )}
    </div>
  );
}
