"use client";

/**
 * Blok "Status Pelanggan" di kartu Bagikan detail Invoice/RAB/
 * Tanda Terima (pengguna login saja, Tahap E).
 *
 * Cara Diyan membagikan: ketuk Salin Kode + PIN Status, tempel di
 * chat pelanggan. Pelanggan membuka /status lalu memasukkan kode
 * dan PIN dokumen yang sama (PIN tanda tangan/bot yang sudah ada,
 * tetap berlaku untuk cek status sesudah dokumen ditandatangani).
 * Notice sukses/gagal tampil di dekat tombol dan bertahan sampai
 * klik berikutnya.
 */
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ClipboardList } from "lucide-react";
import { Btn, inputCls } from "./ui";
import {
  statusCustomerCode,
  statusCustomerShareText,
  type StatusDocKind,
} from "../lib/status-pelanggan-link";

type Notice = { ok: boolean; text: string } | null;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    throw new Error("Clipboard API tidak tersedia");
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }
}

export function StatusPelangganShare({
  kind,
  shareToken,
  pin,
  disabled,
}: {
  kind: StatusDocKind;
  shareToken: string;
  /** PIN dokumen yang sama; kosong = PIN belum tersedia. */
  pin?: string | null;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const code = statusCustomerCode(kind, shareToken);
  const canCopy = Boolean(pin) && !disabled;

  async function copy() {
    if (!pin || busy) return;
    setBusy(true);
    setNotice(null);
    const origin = typeof window !== "undefined" ? window.location.origin : "https://it.gtg.my.id";
    const ok = await copyText(statusCustomerShareText({ kind, shareToken, pin, origin }));
    setBusy(false);
    if (ok) {
      setCopied(true);
      setNotice({
        ok: true,
        text: "Kode + PIN status tersalin. Tempel di chat pelanggan; pelanggan membuka halaman /status lalu memasukkan kode dan PIN itu.",
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
      setNotice({
        ok: false,
        text: "Gagal menyalin: browser menolak akses clipboard. Izinkan clipboard untuk situs ini, atau salin kode di atas dan PIN dari kartu ini secara manual.",
      });
    }
  }

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
      <p className="flex items-center gap-1.5 text-sm font-extrabold text-navy-700 dark:text-slate-50">
        <ClipboardList className="h-4 w-4 shrink-0" aria-hidden /> Status Pelanggan
      </p>
      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Pelanggan bisa cek tahap pekerjaan sendiri di halaman /status dengan kode ini
        dan PIN dokumen yang sama. Tanpa modal dan catatan internal.
      </p>
      <input
        readOnly
        value={code}
        aria-label="Kode status pelanggan"
        className={`${inputCls} min-w-0 font-mono text-xs`}
        onFocus={(e) => e.target.select()}
      />
      <Btn
        variant="outline"
        disabled={!canCopy || busy}
        className="w-full px-2 text-[13px] leading-tight"
        onClick={() => void copy()}
      >
        {copied
          ? <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          : <ClipboardList className="h-4 w-4 shrink-0" aria-hidden />}
        {busy ? "Menyalin…" : copied ? "Kode + PIN Tersalin" : "Salin Kode + PIN Status"}
      </Btn>
      {notice && (
        <p
          role="status"
          className={`flex items-start gap-1.5 text-xs font-semibold leading-relaxed ${
            notice.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
          }`}
        >
          {notice.ok
            ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
          {notice.text}
        </p>
      )}
      {disabled && (
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Aktifkan tautan dulu agar kode + PIN status bisa dibagikan.
        </p>
      )}
      {!disabled && !pin && (
        <p className="text-xs text-slate-400 dark:text-slate-500">
          PIN dokumen belum tersedia, jadi cek status belum bisa dibagikan untuk dokumen ini.
        </p>
      )}
    </div>
  );
}
