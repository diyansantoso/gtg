"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, FileText, Paperclip, RefreshCw, Trash2, X } from "lucide-react";
import { paymentProofFileError, useStore } from "../lib/store";
import type { Payment } from "../lib/types";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

function isImageProof(payment: Payment): boolean {
  if (payment.proof_path?.startsWith("data:image/")) return true;
  return /\.(jpe?g|png|webp)$/i.test(payment.proof_name || payment.proof_path || "");
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Pemilih berkas bukti (opsional) untuk formulir catat pembayaran. */
export function ProofFilePicker({
  file, setFile, disabled,
}: {
  file: File | null;
  setFile: (f: File | null) => void;
  disabled?: boolean;
}) {
  const { isDemo } = useStore();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function onPick(picked: File | null) {
    setError("");
    if (!picked) { setFile(null); return; }
    const err = paymentProofFileError(picked, isDemo);
    if (err) { setError(err); setFile(null); if (inputRef.current) inputRef.current.value = ""; return; }
    setFile(picked);
  }

  return (
    <div>
      <p className="mb-1 text-sm font-semibold text-slate-700 dark:text-slate-200">Lampiran bukti pembayaran (opsional)</p>
      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Pratinjau bukti pembayaran" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400">
              <FileText className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{file.name}</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">{formatBytes(file.size)}</p>
          </div>
          <button
            type="button"
            aria-label="Batalkan lampiran bukti"
            disabled={disabled}
            onClick={() => { onPick(null); if (inputRef.current) inputRef.current.value = ""; }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 transition hover:border-brand hover:text-brand ${disabled ? "pointer-events-none opacity-50" : ""}`}>
          <Paperclip className="h-4 w-4" /> Lampirkan bukti (foto/PDF)
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            disabled={disabled}
            className="hidden"
            onChange={(e) => onPick(e.target.files?.[0] || null)}
          />
        </label>
      )}
      <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
        Foto JPG, PNG, atau WebP dikompres otomatis sebelum disimpan; PDF maks 5 MB.
        Bukti hanya terlihat oleh pengguna login, tidak tampil di tautan invoice publik.
      </p>
      {error && <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </div>
  );
}

/** Thumbnail + aksi bukti pada satu baris pembayaran di detail invoice. */
export function PaymentProofCell({
  payment, busy, act,
}: {
  payment: Payment;
  busy: boolean;
  act: (fn: () => Promise<{ ok: boolean; error?: string }>) => Promise<boolean>;
}) {
  const { isDemo, setPaymentProof, getPaymentProofUrl } = useStore();
  const [url, setUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const hasProof = Boolean(payment.proof_path);
  const image = hasProof && isImageProof(payment);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    if (!hasProof || !image) return;
    void getPaymentProofUrl(payment).then((res) => {
      if (!cancelled && res.ok && res.url) setUrl(res.url);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payment.id, payment.proof_path, image]);

  async function openProof() {
    setLocalError("");
    const res = await getPaymentProofUrl(payment);
    if (res.ok && res.url) window.open(res.url, "_blank", "noopener,noreferrer");
    else setLocalError(res.error || "Bukti gagal dibuka.");
  }

  function onPick(picked: File | null) {
    if (!picked) return;
    const err = paymentProofFileError(picked, isDemo);
    if (err) { setLocalError(err); return; }
    setLocalError("");
    void act(() => setPaymentProof(payment.id, picked));
  }

  const btnCls = "inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold text-slate-600 dark:text-slate-300 transition hover:border-brand hover:text-brand disabled:opacity-50";

  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {hasProof ? (
          <>
            <button type="button" disabled={busy} onClick={() => void openProof()} className={btnCls} title={payment.proof_name || "Lihat bukti"}>
              {image && url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="Bukti pembayaran" className="h-6 w-6 rounded object-cover" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <Eye className="h-3.5 w-3.5" /> Lihat Bukti
            </button>
            <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={btnCls}>
              <RefreshCw className="h-3.5 w-3.5" /> Ganti
            </button>
            <button
              type="button"
              disabled={busy}
              aria-label="Hapus bukti pembayaran"
              onClick={() => { if (confirm("Hapus bukti pembayaran ini? Catatan pembayarannya tetap ada.")) void act(() => setPaymentProof(payment.id, null)); }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-bold text-red-600 dark:text-red-400 transition hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Hapus Bukti
            </button>
            {payment.proof_name && <span className="max-w-[160px] truncate text-[11px] text-slate-400 dark:text-slate-500" title={payment.proof_name}>{payment.proof_name}</span>}
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={btnCls}>
            <Paperclip className="h-3.5 w-3.5" /> Lampirkan Bukti
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          aria-label="Pilih berkas bukti pembayaran"
          onChange={(e) => { onPick(e.target.files?.[0] || null); e.target.value = ""; }}
        />
      </div>
      {localError && <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400" role="alert">{localError}</p>}
    </div>
  );
}
