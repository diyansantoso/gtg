"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, PenLine, RefreshCw } from "lucide-react";
import { Btn, ErrorBox } from "./ui";
import { useStore } from "../lib/store";
import { formatDateTimeId } from "../lib/utils";

/**
 * Info PIN + status tanda tangan elektronik di halaman detail
 * (hanya pengguna login). PIN dikirim ke pelanggan via WhatsApp
 * bersama tautan publik; PIN hanya diminta saat tanda tangan,
 * melihat dokumen tidak perlu PIN.
 */
export function SignInfo({
  kind, id, pin, signedName, signedCompanyName, signedAt, signIp, lockedUntil,
}: {
  kind: "invoice" | "rab" | "receipt";
  id: string;
  pin?: string | null;
  signedName?: string | null;
  signedCompanyName?: string | null;
  signedAt?: string | null;
  signIp?: string | null;
  lockedUntil?: string | null;
}) {
  const { resetSignPin } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const locked = Boolean(lockedUntil && new Date(lockedUntil).getTime() > Date.now());

  if (signedAt) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
        <p className="flex items-center gap-2 font-bold">
          <PenLine className="h-4 w-4 shrink-0" /> Sudah ditandatangani pelanggan
        </p>
        <p className="mt-1">
          {signedName || "-"}{signedCompanyName ? ` — ${signedCompanyName}` : ""} · {formatDateTimeId(signedAt)}
          {signIp ? ` · IP ${signIp}` : ""}
        </p>
        <p className="mt-0.5 text-xs opacity-80">
          Tanda tangan terkunci dan tampil di dokumen
          {kind === "rab" ? "; status RAB otomatis Disetujui." : kind === "receipt" ? "; penyerahan barang tercatat." : "; invoice tercatat diterima pelanggan."}
        </p>
      </div>
    );
  }

  if (!pin) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="flex items-center gap-2 font-bold">
          <KeyRound className="h-4 w-4 shrink-0" /> PIN tanda tangan belum aktif
        </p>
        <p className="mt-1">
          Jalankan SQL <span className="font-mono text-xs">supabase/tanda-tangan-pin.sql</span> sekali
          di Supabase SQL Editor. Setelah itu setiap invoice/RAB/tanda terima punya PIN
          6 angka otomatis untuk tanda tangan elektronik pelanggan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-navy-700 dark:text-slate-50">
          <KeyRound className="h-4 w-4" /> PIN Tanda Tangan
        </p>
        <span className="font-mono text-xl font-extrabold tracking-[0.3em] text-navy-700 dark:text-slate-50">
          {pin}
        </span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Kirim PIN ini ke pelanggan via WhatsApp bersama tautan di atas
        (tombol WhatsApp sudah menyertakannya). PIN hanya diminta saat
        pelanggan tanda tangan; melihat dokumen tidak perlu PIN.
        {locked && (
          <> Saat ini terkunci sementara karena PIN salah 5 kali — ganti PIN untuk membuka.</>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Btn variant="outline" onClick={() => {
          void navigator.clipboard?.writeText(pin).then(() => {
            setCopied(true); setTimeout(() => setCopied(false), 2000);
          });
        }}>
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? "PIN Tersalin" : "Salin PIN"}
        </Btn>
        <Btn variant="outline" disabled={busy} onClick={() => {
          if (!confirm("Ganti PIN tanda tangan? PIN lama berhenti berlaku dan kunci percobaan dibuka.")) return;
          setBusy(true); setError("");
          void resetSignPin(kind, id).then((r) => {
            setBusy(false);
            if (!r.ok) setError(r.error || "Gagal mengganti PIN.");
          });
        }}>
          <RefreshCw className="h-4 w-4" /> Ganti PIN
        </Btn>
      </div>
      <ErrorBox text={error} />
    </div>
  );
}
