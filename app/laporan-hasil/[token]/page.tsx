"use client";

/**
 * Halaman publik Laporan Hasil Pekerjaan — tanpa login, token + PIN
 * seperti dokumen GTG lain. PIN dimasukkan di halaman ini (tidak di
 * URL), diverifikasi server, foto tampil lewat signed URL privat.
 * HP: isi 16px, tombol >= 48px.
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import { Download, KeyRound, Printer } from "lucide-react";
import { Btn } from "../../../components/ui";
import { LaporanHasilPreview, type LaporanHasilViewData } from "../../../components/LaporanHasilPreview";
import { isSupabaseConfigured } from "../../../lib/supabase";
import { DEFAULT_SETTINGS, seedDB, type DB } from "../../../lib/demo";
import type { Settings } from "../../../lib/types";

export default function LaporanHasilPublikPage() {
  const params = useParams();
  const token = String(params.token || "");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [data, setData] = useState<LaporanHasilViewData | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim()) {
      setNotice("Isi PIN dari pesan WhatsApp kami dulu, lalu tekan Buka Laporan.");
      return;
    }
    setBusy(true);
    setNotice("Memproses: memeriksa PIN…");
    try {
      if (!isSupabaseConfigured) {
        let db: DB = seedDB();
        try {
          const raw = localStorage.getItem("gtg-kerja-demo-db-v1");
          if (raw) db = { ...db, ...JSON.parse(raw) };
        } catch { /* abaikan */ }
        const report = (db.workReports || []).find(
          (r) => r.share_token === token && r.share_enabled,
        );
        if (!report || pin.trim() !== report.sign_pin) {
          setNotice("Tautan atau PIN belum cocok. Periksa lagi PIN dari pesan WhatsApp kami.");
          return;
        }
        const photoUrls: Record<string, string> = {};
        for (const photo of report.snapshot.photos || []) {
          if (photo.storage_path?.startsWith("data:")) photoUrls[photo.photo_id] = photo.storage_path;
        }
        setSettings(db.settings);
        setData({ no: report.no, issueDate: report.issue_date, snapshot: report.snapshot, photoUrls });
        setNotice("");
        return;
      }
      const res = await fetch("/api/laporan-hasil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, pin: pin.trim() }),
      });
      const body = await res.json().catch(() => null) as {
        ok?: boolean; message?: string;
        report?: LaporanHasilViewData; settings?: Settings;
      } | null;
      if (!res.ok || !body?.ok || !body.report) {
        setNotice(body?.message || "Laporan belum bisa dibuka. Coba lagi, atau hubungi GTG Computer lewat WhatsApp.");
        return;
      }
      setSettings({ ...DEFAULT_SETTINGS, ...(body.settings || {}) });
      setData(body.report);
      setNotice("");
    } catch {
      setNotice("Koneksi bermasalah, laporan belum terbuka. Periksa internet lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      {!data ? (
        <form onSubmit={open} className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h1 className="text-xl font-extrabold text-navy-700">Laporan Hasil Pekerjaan</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-600">
            Masukkan PIN dari pesan WhatsApp GTG COMPUTER untuk membuka laporan ini.
          </p>
          <label className="mt-4 block text-sm font-extrabold text-slate-700" htmlFor="pin-laporan">
            PIN laporan
          </label>
          <input
            id="pin-laporan" inputMode="numeric" autoComplete="one-time-code"
            value={pin} onChange={(e) => setPin(e.target.value)}
            placeholder="6 digit PIN"
            className="mt-1.5 min-h-[52px] w-full rounded-xl border border-slate-300 px-4 py-3 text-base font-bold tracking-[0.3em] outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
          />
          {notice && (
            <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-base font-bold leading-relaxed text-amber-900">
              {notice}
            </p>
          )}
          <Btn type="submit" variant="navy" disabled={busy} className="mt-4 min-h-[52px] w-full text-base">
            <KeyRound className="h-5 w-5" aria-hidden /> {busy ? "Memeriksa PIN…" : "Buka Laporan"}
          </Btn>
          <p className="mt-3 text-center text-xs text-slate-400">
            Laporan digital resmi GTG COMPUTER · IT Support Canggu, Bali
          </p>
        </form>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="text-sm font-bold text-slate-500">GTG COMPUTER — Laporan Hasil Pekerjaan</span>
            <div className="flex flex-1 gap-2 sm:flex-none">
              <Btn variant="navy" onClick={() => window.print()} className="min-h-[52px] flex-1 whitespace-nowrap px-2 text-base sm:flex-none sm:px-4">
                <Printer className="h-4 w-4 shrink-0" /> Print
              </Btn>
              <Btn variant="outline" onClick={() => window.print()} className="min-h-[52px] flex-1 whitespace-nowrap px-2 text-base sm:flex-none sm:px-4">
                <Download className="h-4 w-4 shrink-0" /> Unduh
              </Btn>
            </div>
          </div>
          <LaporanHasilPreview data={data} settings={settings} />
          <p className="mt-4 text-center text-xs text-slate-400 print:hidden">
            Laporan digital resmi {settings.business_name || "GTG COMPUTER"} · garansi termasuk sesuai ketentuan layanan.
          </p>
        </>
      )}
    </div>
  );
}
