"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, MessageCircle, AlertTriangle } from "lucide-react";
import { Btn } from "./ui";

/**
 * Tombol salin di kartu Bagikan halaman detail Invoice/RAB/Tanda
 * Terima (hanya pengguna login): menyalin seluruh pesan WhatsApp
 * final yang sama persis dengan tombol Kirim via WhatsApp, dan
 * menyalin PIN tanda tangan saja bila PIN ada dan dokumen belum
 * ditandatangani. PIN tidak pernah ditampilkan di halaman publik
 * dan tidak masuk subjek email.
 *
 * Setiap klik memberi notice di dekat tombol: label tombol berubah
 * sesaat dan baris notice di bawah tombol menyatakan berhasil atau
 * gagal beserta sebab dan langkah berikutnya. Notice bertahan
 * sampai klik berikutnya agar tidak terlewat.
 */

type CopyKind = "message" | "pin";
type Notice = { ok: boolean; text: string } | null;

/** Salin teks: Clipboard API dulu, cara lama textarea sebagai cadangan. */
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

export function WaCopyButtons({
  waText,
  pin,
  disabled,
}: {
  /** Pesan WhatsApp final, sama persis isi tombol Kirim via WhatsApp. */
  waText: string;
  /** PIN tanda tangan; kosong/sudah ditandatangani = tombol PIN tidak tampil. */
  pin?: string | null;
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState<CopyKind | null>(null);
  const [busy, setBusy] = useState<CopyKind | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy(kind: CopyKind, text: string) {
    setBusy(kind);
    setNotice(null);
    const ok = await copyText(text);
    setBusy(null);
    if (ok) {
      setCopied(kind);
      setNotice({
        ok: true,
        text: kind === "message"
          ? "Pesan WhatsApp tersalin. Tempel di chat pelanggan."
          : "PIN tersalin. Kirim terpisah dari tautan dokumen.",
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 2500);
    } else {
      setCopied(null);
      setNotice({
        ok: false,
        text: "Gagal menyalin: browser menolak akses clipboard. Izinkan clipboard untuk situs ini, atau pakai tombol Kirim via WhatsApp di atas.",
      });
    }
  }

  return (
    <div className="space-y-2">
      <div className={`grid gap-2 ${pin ? "grid-cols-2" : "grid-cols-1"}`}>
        <Btn variant="outline" disabled={disabled || busy !== null} className="px-2 text-[13px] leading-tight"
          onClick={() => void copy("message", waText)}>
          {copied === "message"
            ? <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            : <MessageCircle className="h-4 w-4 shrink-0" />}
          {busy === "message" ? "Menyalin…" : copied === "message" ? "Pesan Tersalin" : "Salin Pesan WhatsApp"}
        </Btn>
        {pin && (
          <Btn variant="navy" disabled={disabled || busy !== null} className="px-2 text-[13px] leading-tight"
            onClick={() => void copy("pin", pin)}>
            {copied === "pin"
              ? <Check className="h-4 w-4 shrink-0" />
              : <KeyRound className="h-4 w-4 shrink-0" />}
            {busy === "pin" ? "Menyalin…" : copied === "pin" ? "PIN Tersalin" : "Salin PIN"}
          </Btn>
        )}
      </div>
      {notice && (
        <p
          className={`flex items-start gap-1.5 text-xs font-semibold ${
            notice.ok
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-red-600 dark:text-red-400"
          }`}
          role="status"
        >
          {notice.ok
            ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {notice.text}
        </p>
      )}
      {disabled && (
        <p className="flex items-start gap-1.5 text-xs text-slate-400 dark:text-slate-500">
          <Copy className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Aktifkan tautan dulu agar pesan dan PIN bisa disalin.
        </p>
      )}
    </div>
  );
}
