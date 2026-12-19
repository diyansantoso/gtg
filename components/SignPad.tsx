"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Eraser, KeyRound, PenLine } from "lucide-react";
import { Btn, ErrorBox, Field, inputCls } from "./ui";
import { getSupabase, isSupabaseConfigured } from "../lib/supabase";
import { seedDB } from "../lib/demo";
import type { DocumentSignature } from "../lib/types";
import { formatDateTimeId } from "../lib/utils";

type SignResult = { ok: boolean; message?: string; signed_name?: string; signed_company_name?: string | null; signed_at?: string };

/**
 * Tanda tangan elektronik pelanggan di halaman publik invoice/RAB.
 * Melihat dokumen tidak perlu PIN; PIN 6 angka hanya diminta saat
 * mau tanda tangan. Verifikasi PIN dan penyimpanan dilakukan di
 * server (RPC verify_sign_pin / sign_document) dengan batas
 * percobaan; mode demo memakai data lokal.
 */
export function SignPad({
  kind, token, clientName, signAvailable, signature, onSigned,
}: {
  kind: "invoice" | "rab" | "receipt";
  token: string;
  clientName: string;
  /** false bila SQL tanda tangan belum dijalankan / dokumen batal. */
  signAvailable: boolean;
  signature: DocumentSignature | null;
  onSigned: (sig: DocumentSignature) => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"pin" | "sign">("pin");
  const [pin, setPin] = useState("");
  const [name, setName] = useState(clientName === "-" ? "" : clientName);
  const [agree, setAgree] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);

  const docLabel = kind === "rab" ? "penawaran RAB ini" : kind === "receipt" ? "tanda terima barang ini" : "invoice ini";

  // Siapkan canvas tajam (retina) saat langkah tanda tangan tampil.
  useEffect(() => {
    if (step !== "sign") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#142B4A";
    }
    setHasInk(false);
  }, [step, open]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function startDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = pos(e);
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && lastRef.current) {
      ctx.beginPath();
      ctx.moveTo(lastRef.current.x, lastRef.current.y);
      ctx.lineTo(lastRef.current.x + 0.1, lastRef.current.y + 0.1);
      ctx.stroke();
    }
    setHasInk(true);
  }
  function moveDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    const p = pos(e);
    if (ctx && lastRef.current) {
      ctx.beginPath();
      ctx.moveTo(lastRef.current.x, lastRef.current.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    lastRef.current = p;
  }
  function endDraw() {
    drawingRef.current = false;
    lastRef.current = null;
  }
  function clearPad() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setHasInk(false);
  }

  /** Mode demo: verifikasi + simpan di localStorage, aturan sama. */
  function demoAttempt(doSign: boolean, signatureData?: string): SignResult {
    let db = seedDB();
    try {
      const raw = localStorage.getItem("gtg-kerja-demo-db-v1");
      if (raw) db = { ...db, ...JSON.parse(raw) };
    } catch { /* abaikan */ }
    const list = kind === "invoice" ? db.invoices : kind === "rab" ? db.rabs : db.receipts;
    const doc = list.find((d) => d.share_token === token && d.share_enabled);
    if (!doc) return { ok: false, message: "Dokumen tidak ditemukan atau tautan sudah dinonaktifkan." };
    if (doc.signed_at) return { ok: false, message: "Dokumen ini sudah ditandatangani dan tidak bisa diubah lagi." };
    if ((doc as { status?: string }).status === "batal") return { ok: false, message: "Dokumen ini sudah dibatalkan, tidak bisa ditandatangani." };
    const now = Date.now();
    if (doc.sign_locked_until && new Date(doc.sign_locked_until).getTime() > now) {
      return { ok: false, message: "Terlalu banyak PIN salah. Coba lagi nanti, atau hubungi GTG Computer untuk PIN baru." };
    }
    let attempts = doc.sign_locked_until ? 0 : doc.sign_attempts || 0;
    const save = () => { try { localStorage.setItem("gtg-kerja-demo-db-v1", JSON.stringify(db)); } catch { /* abaikan */ } };
    if (pin !== doc.sign_pin) {
      attempts += 1;
      doc.sign_attempts = attempts;
      doc.sign_locked_until = attempts >= 5 ? new Date(now + 15 * 60 * 1000).toISOString() : null;
      save();
      return {
        ok: false,
        message: attempts >= 5
          ? "PIN salah 5 kali. Tanda tangan terkunci 15 menit. Hubungi GTG Computer bila lupa PIN."
          : `PIN salah. Sisa percobaan: ${5 - attempts} kali.`,
      };
    }
    doc.sign_attempts = 0;
    doc.sign_locked_until = null;
    if (!doSign) { save(); return { ok: true }; }
    doc.signed_name = name.trim();
    doc.signed_company_name = db.clients.find((c) => c.id === doc.client_id)?.company_name?.trim() || null;
    doc.signed_at = new Date().toISOString();
    doc.signature_data = signatureData || null;
    if (kind === "rab") (doc as { status: string }).status = "disetujui";
    save();
    return { ok: true, signed_name: doc.signed_name, signed_company_name: doc.signed_company_name, signed_at: doc.signed_at };
  }

  async function rpcAttempt(doSign: boolean, signatureData?: string): Promise<SignResult> {
    if (!isSupabaseConfigured) return demoAttempt(doSign, signatureData);
    const sb = getSupabase();
    if (!sb) return { ok: false, message: "Layanan tanda tangan belum tersedia. Hubungi GTG Computer." };
    const { data, error: rpcError } = doSign
      ? await sb.rpc("sign_document", {
          p_kind: kind, p_token: token, p_pin: pin,
          p_name: name.trim(), p_signature: signatureData,
        })
      : await sb.rpc("verify_sign_pin", { p_kind: kind, p_token: token, p_pin: pin });
    if (rpcError) {
      if (/function|does not exist|schema cache|PGRST202/i.test(rpcError.message)) {
        return { ok: false, message: "Fitur tanda tangan belum diaktifkan. Hubungi GTG Computer." };
      }
      return { ok: false, message: "Gagal menghubungi server. Periksa koneksi lalu coba lagi." };
    }
    return (data || { ok: false, message: "Gagal. Coba lagi." }) as SignResult;
  }

  async function submitPin() {
    if (!/^\d{6}$/.test(pin)) { setError("PIN harus 6 angka, sesuai yang dikirim GTG Computer via WhatsApp."); return; }
    setBusy(true); setError("");
    const res = await rpcAttempt(false);
    setBusy(false);
    if (!res.ok) { setError(res.message || "PIN salah."); return; }
    setStep("sign");
  }

  async function submitSign() {
    if (!hasInk) { setError("Silakan coret tanda tangan Anda di kotak yang disediakan."); return; }
    if (name.trim().length < 2) { setError("Nama terang wajib diisi."); return; }
    if (!agree) { setError("Centang persetujuan dulu sebelum menandatangani."); return; }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const signatureData = canvas.toDataURL("image/png");
    setBusy(true); setError("");
    const res = await rpcAttempt(true, signatureData);
    setBusy(false);
    if (!res.ok) {
      setError(res.message || "Tanda tangan gagal disimpan. Coba lagi.");
      if (/PIN salah|terkunci/i.test(res.message || "")) setStep("pin");
      return;
    }
    onSigned({
      name: res.signed_name || name.trim(),
      companyName: res.signed_company_name ?? null,
      at: res.signed_at || new Date().toISOString(),
      data: signatureData,
    });
    setOpen(false);
  }

  if (signature) {
    return (
      <div className="mx-auto mt-4 flex max-w-3xl items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 print:hidden">
        <Check className="h-5 w-5 shrink-0 text-emerald-600" />
        <p>
          Sudah ditandatangani oleh <strong>{signature.name}{signature.companyName ? ` — ${signature.companyName}` : ""}</strong> pada{" "}
          {formatDateTimeId(signature.at)}. Tanda tangan tampil di dokumen dan terkunci.
        </p>
      </div>
    );
  }
  if (!signAvailable) return null;

  return (
    <div className="mx-auto mt-4 max-w-3xl print:hidden">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3.5 text-sm font-bold text-white shadow-card transition hover:bg-navy-800">
          <PenLine className="h-5 w-5" />
          {kind === "rab" ? "Setujui & Tanda Tangan" : kind === "receipt" ? "Tanda Tangan Penyerah" : "Tanda Tangan Penerimaan"}
        </button>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
          {step === "pin" ? (
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-navy-700">
                <KeyRound className="h-5 w-5" /> Masukkan PIN Tanda Tangan
              </h2>
              <p className="text-sm text-slate-500">
                PIN 6 angka dikirim GTG Computer via WhatsApp bersama tautan ini.
                PIN hanya untuk tanda tangan; melihat dokumen tidak perlu PIN.
              </p>
              <Field label="PIN 6 angka">
                <input
                  inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  onKeyDown={(e) => { if (e.key === "Enter") void submitPin(); }}
                  className={`${inputCls} text-center font-mono text-2xl tracking-[0.5em]`}
                  placeholder="••••••" aria-label="PIN tanda tangan 6 angka"
                />
              </Field>
              <ErrorBox text={error} />
              <div className="flex gap-2">
                <Btn variant="navy" disabled={busy} className="flex-1" onClick={() => void submitPin()}>
                  {busy ? "Memeriksa…" : "Lanjut Tanda Tangan"}
                </Btn>
                <Btn variant="outline" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>Batal</Btn>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-navy-700">
                <PenLine className="h-5 w-5" /> Tanda Tangan Anda
              </h2>
              <p className="text-sm text-slate-500">
                Coret tanda tangan dengan jari atau mouse di kotak di bawah.
              </p>
              <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50">
                <canvas
                  ref={canvasRef}
                  className="block h-44 w-full touch-none"
                  onPointerDown={startDraw}
                  onPointerMove={moveDraw}
                  onPointerUp={endDraw}
                  onPointerCancel={endDraw}
                  onPointerLeave={endDraw}
                  aria-label="Kotak tanda tangan"
                />
                {!hasInk && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold text-slate-400">
                    Tanda tangan di sini
                  </span>
                )}
              </div>
              <div className="flex justify-end">
                <Btn variant="outline" disabled={busy || !hasInk} onClick={clearPad}>
                  <Eraser className="h-4 w-4" /> Hapus / Ulang
                </Btn>
              </div>
              <Field label="Nama terang">
                <input value={name} onChange={(e) => setName(e.target.value)}
                  className={inputCls} placeholder="Nama lengkap penanda tangan" maxLength={80} />
              </Field>
              <label className="flex items-start gap-2.5 text-sm text-slate-600">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-navy-700" />
                <span>
                  Saya menyetujui {docLabel} dan tanda tangan elektronik ini
                  sah sebagai tanda tangan saya. Setelah disimpan, tanda
                  tangan terkunci dan tidak bisa diubah.
                </span>
              </label>
              <ErrorBox text={error} />
              <div className="flex gap-2">
                <Btn variant="navy" disabled={busy} className="flex-1" onClick={() => void submitSign()}>
                  {busy ? "Menyimpan…" : "Simpan Tanda Tangan"}
                </Btn>
                <Btn variant="outline" disabled={busy} onClick={() => { setOpen(false); setStep("pin"); setError(""); }}>Batal</Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
