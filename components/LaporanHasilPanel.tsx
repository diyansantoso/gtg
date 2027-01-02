"use client";

/**
 * Tab Laporan Hasil di detail kartu: tombol Buat Laporan sesudah
 * Selesai, pratinjau template final, Kirim WhatsApp link+PIN (pola
 * dokumen existing), Print/Unduh, aktif/nonaktif tautan, tautan baru,
 * PIN baru. Isi laporan snapshot saat dibuat — tidak berubah
 * diam-diam. Notice di samping tombol yang diklik.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Ban, Download, FileText, KeyRound, Link2, MessageCircle, Printer } from "lucide-react";
import { Btn, ErrorBox } from "./ui";
import { WaCopyButtons } from "./WaCopyButtons";
import { LaporanHasilPreview } from "./LaporanHasilPreview";
import { useStore } from "../lib/store";
import { effectiveFlow, type WorkRecord } from "../lib/types";
import { openProblems, problemsForWork, reportNoLabel } from "../lib/catatan-masalah";
import { waHref, workReportWaText } from "../lib/whatsapp-template";

type Notice = { ok: boolean; text: string } | null;

export function LaporanHasilPanel({ work }: { work: WorkRecord }) {
  const {
    db, catatanError, createWorkReport, setWorkReportShare,
    resetWorkReportPin, getWorkPhotoUrl,
  } = useStore();
  const reports = useMemo(
    () => (db.workReports || [])
      .filter((r) => r.work_record_id === work.id)
      .sort((a, b) => b.no - a.no),
    [db.workReports, work.id],
  );
  const [selectedId, setSelectedId] = useState("");
  const report = reports.find((r) => r.id === selectedId) || reports[0] || null;
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const flow = effectiveFlow(work);
  const selesai = work.status === "selesai" || flow === "selesai" || flow === "invoice_dibuat";
  const problems = problemsForWork(db.workProblems, work.id);
  const open = openProblems(db.workProblems, work.id);
  const blockReason = !selesai
    ? "Laporan Hasil dibuat sesudah pekerjaan Selesai."
    : problems.length === 0
      ? "Isi Catatan Masalah & Hasil dulu (tab Masalah & Hasil), minimal satu case selesai."
      : open.length
        ? `Masih ada ${open.length} masalah Terbuka/Menunggu. Selesaikan semua case dulu.`
        : "";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!report) return;
      for (const photo of report.snapshot.photos || []) {
        if (photoUrls[photo.photo_id]) continue;
        const live = (db.workProblemPhotos || []).find((p) => p.id === photo.photo_id);
        const res = await getWorkPhotoUrl(
          live || {
            id: photo.photo_id, problem_id: "", work_record_id: work.id,
            kind: photo.kind, caption: photo.caption, visibility: "report",
            storage_path: photo.storage_path, file_name: null,
            created_by: null, created_at: "",
          },
        );
        if (!cancelled && res.ok && res.url) {
          setPhotoUrls((prev) => ({ ...prev, [photo.photo_id]: res.url as string }));
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.id]);

  async function run(key: string, processing: string, fn: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    setBusy(key);
    setNotice({ ok: true, text: `Memproses: ${processing}…` });
    const res = await fn();
    setBusy("");
    setNotice(res.ok
      ? { ok: true, text: `Berhasil: ${done}` }
      : { ok: false, text: `Gagal: ${res.error || "tidak bisa diproses. Muat ulang halaman lalu coba lagi."}` });
    return res;
  }

  const client = db.clients.find((c) => c.id === work.client_id);
  const shareUrl = report && typeof window !== "undefined"
    ? `${window.location.origin}/laporan-hasil/${report.share_token}` : "";
  const waText = report ? workReportWaText({
    clientName: client?.name, clientCompanyName: client?.company_name,
    clientSalutation: client?.salutation,
    reportNo: report.no, workDescription: work.description,
    shareUrl, signPin: report.sign_pin || null,
  }) : "";
  const waLink = report ? waHref(client?.whatsapp, waText) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Laporan Hasil Pekerjaan</h4>
          <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            Dibuat sesudah Selesai dari Catatan Masalah &amp; Hasil. Isinya dibekukan (snapshot);
            pelanggan membuka tautan lalu memasukkan PIN.
          </p>
        </div>
        <Btn variant="navy" disabled={!!busy || Boolean(blockReason)}
          onClick={() => void run("buat", "membuat Laporan Hasil", async () => {
            const res = await createWorkReport(work.id);
            if (res.ok && res.id) setSelectedId(res.id);
            return res;
          }, "Laporan Hasil dibuat. Kirim tautan + PIN ke pelanggan lewat WhatsApp di bawah.")}>
          <FileText className="h-4 w-4" aria-hidden />
          {busy === "buat" ? "Membuat…" : "Buat Laporan"}
        </Btn>
      </div>
      {blockReason && (
        <p className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-bold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {blockReason}
        </p>
      )}
      {catatanError && <div className="mt-3"><ErrorBox text={catatanError} /></div>}
      {notice && (
        <p role="status" className={`mt-2 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold leading-relaxed ${notice.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"}`}>
          {notice.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Ban className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          <span>{notice.text}</span>
        </p>
      )}

      {reports.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Pilih laporan hasil">
          {reports.map((r) => (
            <button key={r.id} type="button" role="tab" aria-selected={report?.id === r.id}
              onClick={() => setSelectedId(r.id)}
              className={`min-h-[48px] rounded-xl px-3.5 py-2 text-sm font-extrabold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${report?.id === r.id ? "bg-navy-700 text-white dark:bg-brand" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"}`}>
              {reportNoLabel(r.no)}
            </button>
          ))}
        </div>
      )}

      {report ? (
        <div className="mt-3">
          <p className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
            {reportNoLabel(report.no)} · {report.share_enabled ? "Tautan aktif" : "Tautan nonaktif"}
            {report.sign_pin ? ` · PIN ${report.sign_pin}` : ""}
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {waLink ? (
              <a href={waLink} target="_blank" rel="noreferrer"
                aria-disabled={!report.share_enabled}
                onClick={(e) => { if (!report.share_enabled) e.preventDefault(); }}
                className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[11px] bg-emerald-600 px-4 py-3 text-[15px] font-extrabold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${!report.share_enabled ? "pointer-events-none opacity-50" : ""}`}>
                <MessageCircle className="h-5 w-5" aria-hidden /> Kirim WhatsApp Link + PIN
              </a>
            ) : (
              <p className="flex min-h-[52px] items-center rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                Nomor WhatsApp pelanggan belum ada; salin pesan di bawah lalu kirim manual.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="navy" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden /> Print
              </Btn>
              <Btn variant="outline" onClick={() => window.print()}>
                <Download className="h-4 w-4" aria-hidden /> Unduh
              </Btn>
            </div>
          </div>
          <div className="mt-2">
            <WaCopyButtons waText={waText} pin={report.sign_pin || null} disabled={!report.share_enabled} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn variant="outline" disabled={!!busy}
              onClick={() => void run("share", report.share_enabled ? "menonaktifkan tautan" : "mengaktifkan tautan",
                () => setWorkReportShare(report.id, !report.share_enabled),
                report.share_enabled ? "tautan laporan dinonaktifkan." : "tautan laporan aktif lagi.")}>
              <Link2 className="h-4 w-4" aria-hidden />
              {busy === "share" ? "Memproses…" : report.share_enabled ? "Nonaktifkan Tautan" : "Aktifkan Tautan"}
            </Btn>
            <Btn variant="outline" disabled={!!busy}
              onClick={() => void run("regen", "membuat tautan baru",
                () => setWorkReportShare(report.id, true, true),
                "tautan baru dibuat; tautan lama tidak berlaku. Kirim ulang ke pelanggan.")}>
              <Link2 className="h-4 w-4" aria-hidden /> {busy === "regen" ? "Memproses…" : "Tautan Baru"}
            </Btn>
            <Btn variant="outline" disabled={!!busy}
              onClick={() => void run("pin", "membuat PIN baru", async () => {
                const res = await resetWorkReportPin(report.id);
                return res;
              }, "PIN baru dibuat; kirim PIN baru ke pelanggan (tampil di atas).")}>
              <KeyRound className="h-4 w-4" aria-hidden /> {busy === "pin" ? "Memproses…" : "PIN Baru"}
            </Btn>
          </div>
          <div className="mt-4 overflow-x-auto">
            <LaporanHasilPreview
              data={{ no: report.no, issueDate: report.issue_date, snapshot: report.snapshot, photoUrls }}
              settings={db.settings}
              printArea={false}
            />
          </div>
          {/* Salinan cetak di luar modal (modal print:hidden): hanya
              tampil saat Print/Unduh, tepat lembar A4 dokumen. */}
          {typeof document !== "undefined" && createPortal(
            <div className="hidden print:block">
              <LaporanHasilPreview
                data={{ no: report.no, issueDate: report.issue_date, snapshot: report.snapshot, photoUrls }}
                settings={db.settings}
              />
            </div>,
            document.body,
          )}
        </div>
      ) : (
        <p className="mt-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          Belum ada Laporan Hasil untuk kartu ini.
          {blockReason ? "" : " Tekan Buat Laporan untuk membuat laporan final dari case yang sudah selesai."}
        </p>
      )}
    </div>
  );
}
