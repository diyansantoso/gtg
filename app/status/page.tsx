"use client";

/**
 * Halaman status pelanggan (Tahap E): publik, tanpa login.
 * Pelanggan memasukkan kode + PIN dokumen terhubung dari pesan
 * GTG Computer; server (app/api/status-pelanggan) yang memeriksa.
 * PIN tidak pernah masuk URL dan dikosongkan sesudah terkirim.
 * Yang tampil hanya tahap pekerjaan, estimasi, jadwal berikutnya,
 * dan dokumen terkait — tanpa data internal.
 */
import { useState } from "react";
import {
  AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Clock3,
  FileText, KeyRound, Loader2, MessageCircle, PackageCheck, Search, Wrench,
} from "lucide-react";
import { GtgLogo } from "../../components/Brand";
import { formatDateId } from "../../lib/utils";
import type { StatusPelanggan } from "../../lib/server/status-pelanggan";

type Notice = { ok: boolean; text: string } | null;

export default function StatusPelangganPage() {
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [result, setResult] = useState<StatusPelanggan | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!code.trim() || !pin.trim()) {
      setNotice({ ok: false, text: "Isi kode dan PIN dulu. Keduanya ada di pesan dari GTG Computer." });
      return;
    }
    setBusy(true);
    setNotice({ ok: true, text: "Memeriksa kode dan PIN…" });
    try {
      const res = await fetch("/api/status-pelanggan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), pin: pin.trim() }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok: true; status: StatusPelanggan }
        | { ok: false; message: string }
        | null;
      setPin("");
      if (data?.ok) {
        setResult(data.status);
        setNotice({ ok: true, text: "Berhasil. Status terbaru Anda tampil di bawah." });
      } else {
        setResult(null);
        setNotice({
          ok: false,
          text: data && "message" in data
            ? data.message
            : "Gagal memeriksa status. Periksa koneksi internet lalu coba lagi.",
        });
      }
    } catch {
      setPin("");
      setResult(null);
      setNotice({ ok: false, text: "Gagal memeriksa status: koneksi terputus. Coba lagi, atau hubungi GTG Computer lewat WhatsApp." });
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "min-h-[52px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-brand focus:ring-2 focus:ring-brand/30 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
      <div className="flex items-center gap-3">
        <GtgLogo size={44} />
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight tracking-tight text-navy-700 dark:text-slate-50">GTG COMPUTER</p>
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">IT Support Canggu, Bali</p>
        </div>
      </div>

      <h1 className="mt-8 text-2xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-3xl">
        Cek Status Pekerjaan
      </h1>
      <p className="mt-2 text-base leading-relaxed text-slate-600 dark:text-slate-300">
        Masukkan kode dan PIN dari pesan kami untuk melihat tahap pekerjaan,
        estimasi selesai, dan dokumen terkait. Tanpa login.
      </p>

      <form onSubmit={submit} className="mt-6 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark">
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-slate-700 dark:text-slate-200">Kode</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Contoh: tt_… atau tempel tautan dokumen"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={`${inputCls} font-mono text-sm`}
          />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-bold text-slate-700 dark:text-slate-200">PIN</span>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            placeholder="PIN 6 angka dari pesan kami"
            inputMode="numeric"
            autoComplete="off"
            type="password"
            className={inputCls}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-navy-700 px-4 py-3 text-base font-extrabold text-white transition hover:bg-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-60 dark:bg-brand dark:hover:bg-brand-dark"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Search className="h-5 w-5" aria-hidden />}
          {busy ? "Memeriksa…" : "Lihat Status"}
        </button>
        {notice && (
          <p
            role="status"
            className={`mt-3 flex items-start gap-1.5 text-sm font-semibold leading-relaxed ${
              notice.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-400"
            }`}
          >
            {notice.ok
              ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
            {notice.text}
          </p>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          PIN hanya dipakai memeriksa status di halaman ini dan tidak tampil di alamat halaman. Jangan bagikan PIN ke orang lain.
        </p>
      </form>

      {result && (
        <section aria-label="Hasil status pekerjaan" className="mt-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark">
          <p className="text-xs font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {result.dokumen.label} · {result.dokumen.statusLabel}
          </p>
          {result.pekerjaan ? (
            <>
              <h2 className="mt-1.5 break-words text-xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50">
                {result.pekerjaan.tahapLabel}
              </h2>
              <p className="mt-1 break-words text-sm font-semibold text-slate-600 dark:text-slate-300">
                {result.pekerjaan.jenis}
                {result.pekerjaan.perangkat ? ` · ${result.pekerjaan.perangkat}` : ""}
              </p>
              <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="Tahap pekerjaan">
                {result.pekerjaan.tahapBesar.map((label, i) => (
                  <li key={label} className="min-w-0">
                    <span
                      aria-hidden
                      className={`block h-1.5 rounded-full ${i <= result.pekerjaan!.tahapBesarIndex ? "bg-teal-600 dark:bg-teal-400" : "bg-slate-200 dark:bg-slate-700"}`}
                    />
                    <span className={`mt-1.5 block break-words text-[11px] font-bold leading-tight ${i === result.pekerjaan!.tahapBesarIndex ? "text-teal-700 dark:text-teal-300" : "text-slate-400 dark:text-slate-500"}`}>
                      {label}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50">
              {result.dokumen.statusLabel}
            </h2>
          )}

          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <div>
                <dt className="font-bold text-slate-700 dark:text-slate-200">Estimasi selesai</dt>
                <dd className="font-semibold text-slate-600 dark:text-slate-300">
                  {result.estimasiSelesai ? formatDateId(result.estimasiSelesai) : "Belum ditentukan — kami kabari lewat WhatsApp."}
                </dd>
              </div>
            </div>
            {result.pekerjaan?.sparepart && (
              <div className="flex items-start gap-2.5">
                <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <div>
                  <dt className="font-bold text-slate-700 dark:text-slate-200">Sparepart</dt>
                  <dd className="font-semibold text-slate-600 dark:text-slate-300">
                    {result.pekerjaan.sparepart.nama} · {result.pekerjaan.sparepart.statusLabel}
                    {result.pekerjaan.sparepart.estimasiDatang
                      ? ` · estimasi datang ${formatDateId(result.pekerjaan.sparepart.estimasiDatang)}`
                      : ""}
                  </dd>
                </div>
              </div>
            )}
            {result.pekerjaan?.jadwalBerikutnya && (
              <div className="flex items-start gap-2.5">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <div>
                  <dt className="font-bold text-slate-700 dark:text-slate-200">{result.pekerjaan.jadwalBerikutnya.jenisLabel}</dt>
                  <dd className="font-semibold text-slate-600 dark:text-slate-300">
                    {formatDateId(result.pekerjaan.jadwalBerikutnya.tanggal)}
                    {result.pekerjaan.jadwalBerikutnya.jam ? ` · ${result.pekerjaan.jadwalBerikutnya.jam} WITA` : ""}
                  </dd>
                </div>
              </div>
            )}
            {result.beritaTerakhir && (
              <div className="flex items-start gap-2.5">
                <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <div>
                  <dt className="font-bold text-slate-700 dark:text-slate-200">Berita terakhir</dt>
                  <dd className="break-words font-semibold text-slate-600 dark:text-slate-300">{result.beritaTerakhir}</dd>
                </div>
              </div>
            )}
          </dl>

          {result.dokumenTerkait.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-navy-700 dark:text-slate-50">Dokumen Terkait</h3>
              <div className="mt-2 space-y-1">
                {result.dokumenTerkait.map((doc) => (
                  <a
                    key={`${doc.kind}-${doc.label}`}
                    href={doc.url}
                    className="flex min-h-[56px] items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:hover:bg-slate-800/60"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                      <FileText className="h-[18px] w-[18px]" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block break-words text-sm font-bold text-slate-800 dark:text-slate-100">
                        {doc.label} · {doc.statusLabel}
                      </span>
                      <span className="mt-0.5 block break-words text-xs font-semibold text-slate-500 dark:text-slate-400">{doc.ringkasan}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          )}

          {result.whatsappUrl && (
            <a
              href={result.whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-5 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-base font-extrabold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <MessageCircle className="h-5 w-5" aria-hidden /> Hubungi via WhatsApp
            </a>
          )}
        </section>
      )}

      <p className="mt-6 text-center text-xs font-semibold text-slate-400 dark:text-slate-500">
        Belum punya kode dan PIN? Minta ke GTG Computer lewat WhatsApp.
      </p>
    </main>
  );
}
