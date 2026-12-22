"use client";

import { useEffect, useState } from "react";
import { Check, Mail } from "lucide-react";
import { Btn, ErrorBox, Field, FormActions, Modal, inputCls } from "./ui";
import { getSupabase } from "../lib/supabase";
import { isValidEmail, type DocumentEmailKind } from "../lib/email-template";
import { formatDateTimeId } from "../lib/utils";

/**
 * Tombol Kirim via Email + modal tujuan + riwayat kirim sederhana
 * di kartu Bagikan halaman detail RAB/Invoice/Tanda Terima.
 * Pengiriman sesungguhnya di server
 * (app/api/admin/send-document-email) dari it@gtg.my.id; browser
 * hanya mengirim jenis + id dokumen + email tujuan, isi email
 * disusun server dari database.
 */

type SendRecord = {
  id: string;
  to_email: string;
  subject: string;
  status: "terkirim" | "gagal";
  error: string | null;
  created_at: string;
};

async function api(path: string, body?: Record<string, unknown>) {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Mode demo: kirim email hanya aktif dengan Supabase asli.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof json.error === "string" ? json.error : "Gagal mengirim email.");
  return json;
}

export function SendDocumentEmail({
  kind,
  documentId,
  documentLabel,
  clientEmail,
  disabled,
  onSent,
}: {
  kind: DocumentEmailKind;
  documentId: string;
  /** Cth. "Invoice INV/00101" untuk judul modal. */
  documentLabel: string;
  /** Email pelanggan tersimpan; tujuan awal modal, bisa diubah. */
  clientEmail?: string | null;
  disabled?: boolean;
  onSent?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [sends, setSends] = useState<SendRecord[]>([]);
  const [historySetup, setHistorySetup] = useState(false);

  async function loadHistory() {
    try {
      const json = await api(
        `/api/admin/send-document-email?kind=${kind}&id=${documentId}`,
      );
      setSends(Array.isArray(json.sends) ? (json.sends as SendRecord[]) : []);
      setHistorySetup(Boolean(json.setup));
    } catch {
      // Riwayat gagal dimuat tidak menghalangi pengiriman.
      setSends([]);
    }
  }

  useEffect(() => {
    void loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, documentId]);

  function openModal() {
    setTo(clientEmail?.trim() || "");
    setError("");
    setDone("");
    setOpen(true);
  }

  async function send() {
    const target = to.trim();
    if (!isValidEmail(target)) {
      setError("Alamat email tujuan belum benar. Isi email pelanggan yang valid.");
      return;
    }
    setBusy(true);
    setError("");
    setDone("");
    try {
      const json = await api("/api/admin/send-document-email", {
        kind,
        id: documentId,
        to: target,
      });
      const warning = typeof json.warning === "string" ? ` ${json.warning}` : "";
      setDone(`Email terkirim ke ${target} dari it@gtg.my.id.${warning}`);
      onSent?.();
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim email.");
      await loadHistory();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Btn variant="navy" disabled={disabled} className="w-full" onClick={openModal}>
        <Mail className="h-4 w-4 shrink-0" /> Kirim via Email
      </Btn>
      {done && !open && (
        <p className="flex items-start gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400" role="status">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {done}
        </p>
      )}
      {sends.length > 0 && (
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70">
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Riwayat kirim email</p>
          <ul className="mt-1 space-y-1">
            {sends.slice(0, 3).map((s) => (
              <li key={s.id} className="text-xs text-slate-500 dark:text-slate-400">
                {formatDateTimeId(s.created_at)} · {s.to_email} ·{" "}
                <span className={s.status === "terkirim"
                  ? "font-semibold text-emerald-600 dark:text-emerald-400"
                  : "font-semibold text-red-600 dark:text-red-400"}>
                  {s.status === "terkirim" ? "Terkirim" : "Gagal"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {historySetup && sends.length === 0 && (
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Riwayat kirim email belum aktif (SQL pelanggan-email belum dijalankan); email tetap bisa dikirim.
        </p>
      )}

      {open && (
        <Modal title={`Kirim ${documentLabel} via Email`} onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <Field label="Email tujuan" hint="Terisi dari data pelanggan bila ada, bisa diubah sebelum dikirim.">
              <input
                autoFocus
                type="email"
                inputMode="email"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={inputCls}
                placeholder="cth. owner@villa.com"
                onKeyDown={(e) => { if (e.key === "Enter") void send(); }}
              />
            </Field>
            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Email dikirim dari <b>it@gtg.my.id</b> berisi salam, ringkasan dokumen,
              tautan dokumen, dan PIN tanda tangan terpisah bila belum ditandatangani.
              Tahap ini tanpa lampiran PDF.
            </p>
            <ErrorBox text={error} />
            {done && (
              <p className="flex items-start gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400" role="status">
                <Check className="mt-0.5 h-4 w-4 shrink-0" /> {done}
              </p>
            )}
            <FormActions>
              <Btn variant="navy" disabled={busy} onClick={() => void send()} className="flex-1">
                <Mail className="h-4 w-4 shrink-0" /> {busy ? "Mengirim…" : "Kirim Email"}
              </Btn>
              <Btn variant="outline" disabled={busy} onClick={() => setOpen(false)}>
                {done ? "Tutup" : "Batal"}
              </Btn>
            </FormActions>
          </div>
        </Modal>
      )}
    </div>
  );
}
