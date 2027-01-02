"use client";

/**
 * Panel Catatan Masalah & Hasil per case di kartu pekerjaan
 * (disetujui Diyan 2 Jan 2027). Banyak case per kartu, form cepat:
 * masalah wajib, Menunggu/Selesai wajib tindakan, Selesai wajib
 * hasil. Foto Sebelum/Proses Kerja/Sesudah per case (kompres browser,
 * bucket privat, signed URL), keterangan, Tampil Report/Internal.
 * Catatan internal terpisah dan tidak pernah tampil ke pelanggan.
 * Notice proses/berhasil/gagal+penyebab di samping tombol.
 */
import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Ban, Pencil, Plus, Trash2 } from "lucide-react";
import { Btn, ErrorBox, Field, inputCls } from "./ui";
import { useStore } from "../lib/store";
import {
  WORK_PHOTO_KIND_LABEL, WORK_PHOTO_KIND_OPTIONS, WORK_PROBLEM_STATUS_LABEL,
  WORK_PROBLEM_STATUS_OPTIONS,
  type WorkProblem, type WorkProblemPhoto, type WorkProblemPhotoKind,
  type WorkPhotoVisibility, type WorkProblemStatus, type WorkRecord,
} from "../lib/types";
import { problemsForWork, validateProblem } from "../lib/catatan-masalah";

type Notice = { ok: boolean; text: string } | null;

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p role="status" className={`mt-2 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold leading-relaxed ${notice.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"}`}>
      {notice.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Ban className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
      <span>{notice.text}</span>
    </p>
  );
}

const HASIL_CEPAT = [
  "Hanya Service, tanpa penggantian part. Perangkat berfungsi normal kembali.",
  "Perlu penggantian part sesuai RAB yang disetujui pelanggan.",
  "Gagal — tidak bisa diservice, perangkat dikembalikan dalam keadaan sama seperti saat diterima.",
];

interface CaseDraft {
  id?: string;
  complaint: string; problem_found: string; cause: string;
  action_taken: string; parts: string; result: string;
  recommendation: string; status: WorkProblemStatus; internal_note: string;
}

const emptyDraft = (work: WorkRecord): CaseDraft => ({
  complaint: work.complaint || "", problem_found: "", cause: "",
  action_taken: "", parts: "", result: "", recommendation: "",
  status: "terbuka", internal_note: "",
});

export function CatatanMasalahPanel({ work }: { work: WorkRecord }) {
  const {
    db, catatanError, saveWorkProblem, deleteWorkProblem,
    addWorkProblemPhoto, updateWorkProblemPhoto, deleteWorkProblemPhoto, getWorkPhotoUrl,
  } = useStore();
  const problems = problemsForWork(db.workProblems, work.id);
  const photos = (db.workProblemPhotos || []).filter((p) => p.work_record_id === work.id);
  const [draft, setDraft] = useState<CaseDraft | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [photoKind, setPhotoKind] = useState<Record<string, WorkProblemPhotoKind>>({});
  const [photoCaption, setPhotoCaption] = useState<Record<string, string>>({});
  const [photoVis, setPhotoVis] = useState<Record<string, WorkPhotoVisibility>>({});
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const photo of photos) {
        if (photoUrls[photo.id]) continue;
        const res = await getWorkPhotoUrl(photo);
        if (!cancelled && res.ok && res.url) {
          setPhotoUrls((prev) => ({ ...prev, [photo.id]: res.url as string }));
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.map((p) => p.id).join(",")]);

  async function submitCase(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const invalid = validateProblem(draft);
    if (invalid) { setNotice({ ok: false, text: `Gagal: ${invalid}` }); return; }
    setBusy("case");
    setNotice({ ok: true, text: "Memproses: menyimpan catatan masalah…" });
    const res = await saveWorkProblem({ ...draft, work_record_id: work.id });
    setBusy("");
    if (!res.ok) {
      setNotice({ ok: false, text: `Gagal: ${res.error || "catatan masalah tidak bisa disimpan."}` });
      return;
    }
    setNotice({
      ok: true,
      text: `Berhasil: case masalah tersimpan (${WORK_PROBLEM_STATUS_LABEL[draft.status]}). Jadwal, Riwayat, dan dokumen berikutnya membaca dari catatan ini.`,
    });
    setDraft(null);
  }

  async function removeCase(problem: WorkProblem) {
    if (!confirm(`Hapus case masalah "${problem.problem_found}" beserta fotonya? Laporan yang sudah dibuat tidak berubah (snapshot).`)) return;
    setBusy(`del-${problem.id}`);
    setNotice({ ok: true, text: "Memproses: menghapus case masalah…" });
    const res = await deleteWorkProblem(problem.id);
    setBusy("");
    setNotice(res.ok
      ? { ok: true, text: "Berhasil: case masalah dihapus." }
      : { ok: false, text: `Gagal: ${res.error || "case tidak bisa dihapus."}` });
  }

  async function uploadPhoto(problem: WorkProblem, file: File | null) {
    if (!file) return;
    const kind = photoKind[problem.id] || "sebelum";
    setBusy(`foto-${problem.id}`);
    setNotice({ ok: true, text: `Memproses: mengompres dan mengunggah ${WORK_PHOTO_KIND_LABEL[kind]} ke storage privat…` });
    const res = await addWorkProblemPhoto({
      problem_id: problem.id, work_record_id: work.id, kind,
      caption: photoCaption[problem.id] || "",
      visibility: photoVis[problem.id] || "report",
      file,
    });
    setBusy("");
    if (fileRefs.current[problem.id]) fileRefs.current[problem.id]!.value = "";
    setNotice(res.ok
      ? { ok: true, text: `Berhasil: ${WORK_PHOTO_KIND_LABEL[kind]} tersimpan privat (${(photoVis[problem.id] || "report") === "report" ? "Tampil Report" : "Internal saja"}).` }
      : { ok: false, text: `Gagal: ${res.error || "foto tidak bisa diunggah."}` });
    if (res.ok) setPhotoCaption((prev) => ({ ...prev, [problem.id]: "" }));
  }

  async function patchPhoto(photo: WorkProblemPhoto, patch: Partial<Pick<WorkProblemPhoto, "kind" | "caption" | "visibility">>, label: string) {
    setBusy(`photo-${photo.id}`);
    setNotice({ ok: true, text: `Memproses: ${label}…` });
    const res = await updateWorkProblemPhoto(photo.id, patch);
    setBusy("");
    setNotice(res.ok
      ? { ok: true, text: `Berhasil: ${label}.` }
      : { ok: false, text: `Gagal: ${res.error || "foto tidak bisa diubah."}` });
  }

  async function removePhoto(photo: WorkProblemPhoto) {
    if (!confirm(`Hapus ${WORK_PHOTO_KIND_LABEL[photo.kind]} ini? Laporan yang sudah dibuat tidak berubah (snapshot).`)) return;
    setBusy(`photo-${photo.id}`);
    setNotice({ ok: true, text: "Memproses: menghapus foto…" });
    const res = await deleteWorkProblemPhoto(photo.id);
    setBusy("");
    setNotice(res.ok
      ? { ok: true, text: "Berhasil: foto dihapus dari storage privat." }
      : { ok: false, text: `Gagal: ${res.error || "foto tidak bisa dihapus."}` });
  }

  const statusPill = (status: WorkProblemStatus) =>
    status === "selesai"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
      : status === "menunggu"
        ? "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200"
        : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200";

  const row = (label: string, value: string | null | undefined) =>
    value?.trim() ? (
      <div className="grid gap-0.5 py-1.5 sm:grid-cols-[170px_1fr] sm:gap-3">
        <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
        <span className="whitespace-pre-wrap break-words text-sm font-semibold leading-relaxed text-slate-800 dark:text-slate-100">{value}</span>
      </div>
    ) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-base font-extrabold text-navy-700 dark:text-slate-50">Catatan Masalah &amp; Hasil</h4>
          <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            Satu sumber cerita masalah kartu ini. Jadwal &amp; Riwayat membaca langsung;
            RAB, Invoice, Tanda Terima, dan Laporan Hasil mengambil snapshot saat dibuat.
          </p>
        </div>
        {!draft && (
          <Btn variant="navy" onClick={() => { setDraft(emptyDraft(work)); setNotice(null); }}>
            <Plus className="h-4 w-4" aria-hidden /> Tambah Masalah
          </Btn>
        )}
      </div>
      {catatanError && <div className="mt-3"><ErrorBox text={catatanError} /></div>}
      <NoticeLine notice={notice} />

      {problems.length === 0 && !draft && (
        <p className="mt-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          Belum ada case masalah. Tekan Tambah Masalah: cukup isi masalah ditemukan untuk mulai;
          tindakan wajib saat Menunggu/Selesai, hasil akhir wajib saat Selesai.
        </p>
      )}

      <div className="mt-3 space-y-3">
        {problems.map((problem, idx) => {
          const casePhotos = photos.filter((p) => p.problem_id === problem.id);
          return (
            <section key={problem.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900" aria-label={`Case masalah ${idx + 1}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 flex-1 break-words text-[15px] font-extrabold leading-snug text-navy-700 dark:text-slate-50">
                  Masalah {idx + 1}: {problem.problem_found}
                </p>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${statusPill(problem.status)}`}>
                  {WORK_PROBLEM_STATUS_LABEL[problem.status] || problem.status}
                </span>
              </div>
              <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                {row("Keluhan awal", problem.complaint)}
                {row("Penyebab", problem.cause)}
                {row("Tindakan dilakukan", problem.action_taken)}
                {row("Alat/part", problem.parts)}
                {row("Hasil akhir", problem.result)}
                {row("Rekomendasi", problem.recommendation)}
              </div>
              {problem.internal_note?.trim() && (
                <p className="mt-2 rounded-xl bg-slate-100 px-3 py-2 text-[13px] font-semibold leading-relaxed text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Catatan internal (tidak tampil ke pelanggan): {problem.internal_note}
                </p>
              )}

              {casePhotos.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {casePhotos.map((photo) => (
                    <figure key={photo.id} className="min-w-0 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                      {photoUrls[photo.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photoUrls[photo.id]} alt={`${WORK_PHOTO_KIND_LABEL[photo.kind]}${photo.caption ? `: ${photo.caption}` : ""}`}
                          className="aspect-[4/3] w-full rounded-lg object-cover" />
                      ) : (
                        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          Memuat foto privat…
                        </div>
                      )}
                      <figcaption className="mt-1.5 text-xs font-bold leading-snug text-slate-600 dark:text-slate-300">
                        {WORK_PHOTO_KIND_LABEL[photo.kind]}
                        {photo.caption ? ` — ${photo.caption}` : ""}
                        <span className="block font-semibold text-slate-400">
                          {photo.visibility === "report" ? "Tampil Report" : "Internal saja"}
                        </span>
                      </figcaption>
                      <div className="mt-1.5 grid gap-1.5">
                        <select aria-label={`Jenis foto ${photo.id}`} value={photo.kind} disabled={busy === `photo-${photo.id}`}
                          onChange={(e) => void patchPhoto(photo, { kind: e.target.value as WorkProblemPhotoKind }, "jenis foto diubah")}
                          className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-2 text-[13px] font-bold dark:border-slate-600 dark:bg-slate-900">
                          {WORK_PHOTO_KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        <select aria-label={`Tampil foto ${photo.id}`} value={photo.visibility} disabled={busy === `photo-${photo.id}`}
                          onChange={(e) => void patchPhoto(photo, { visibility: e.target.value as WorkPhotoVisibility }, e.target.value === "report" ? "foto jadi Tampil Report" : "foto jadi Internal saja")}
                          className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-2 text-[13px] font-bold dark:border-slate-600 dark:bg-slate-900">
                          <option value="report">Tampil Report</option>
                          <option value="internal">Internal saja</option>
                        </select>
                        <button type="button" disabled={busy === `photo-${photo.id}`} onClick={() => void removePhoto(photo)}
                          className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-lg border border-red-300 px-2 text-[13px] font-extrabold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40">
                          <Trash2 className="h-4 w-4" aria-hidden /> {busy === `photo-${photo.id}` ? "Memproses…" : "Hapus Foto"}
                        </button>
                      </div>
                    </figure>
                  ))}
                </div>
              )}

              <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Tambah foto case ini (privat, dikompres otomatis)
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <select aria-label="Jenis foto baru" value={photoKind[problem.id] || "sebelum"}
                    onChange={(e) => setPhotoKind((prev) => ({ ...prev, [problem.id]: e.target.value as WorkProblemPhotoKind }))}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold dark:border-slate-600 dark:bg-slate-900">
                    {WORK_PHOTO_KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <select aria-label="Tampil foto baru" value={photoVis[problem.id] || "report"}
                    onChange={(e) => setPhotoVis((prev) => ({ ...prev, [problem.id]: e.target.value as WorkPhotoVisibility }))}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold dark:border-slate-600 dark:bg-slate-900">
                    <option value="report">Tampil Report</option>
                    <option value="internal">Internal saja</option>
                  </select>
                  <input aria-label="Keterangan foto" value={photoCaption[problem.id] || ""}
                    onChange={(e) => setPhotoCaption((prev) => ({ ...prev, [problem.id]: e.target.value }))}
                    placeholder="Keterangan foto (opsional)" className={inputCls} />
                </div>
                <input ref={(el) => { fileRefs.current[problem.id] = el; }} type="file" accept="image/*" className="hidden"
                  aria-label={`Pilih berkas ${WORK_PHOTO_KIND_LABEL[photoKind[problem.id] || "sebelum"]}`}
                  onChange={(e) => void uploadPhoto(problem, e.target.files?.[0] || null)} />
                <Btn variant="outline" disabled={busy === `foto-${problem.id}`} className="mt-2 w-full sm:w-auto"
                  onClick={() => fileRefs.current[problem.id]?.click()}>
                  <Camera className="h-4 w-4" aria-hidden />
                  {busy === `foto-${problem.id}` ? "Mengunggah…" : `Unggah ${WORK_PHOTO_KIND_LABEL[photoKind[problem.id] || "sebelum"]}`}
                </Btn>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <Btn variant="outline" onClick={() => {
                  setDraft({
                    id: problem.id, complaint: problem.complaint || "",
                    problem_found: problem.problem_found, cause: problem.cause || "",
                    action_taken: problem.action_taken || "", parts: problem.parts || "",
                    result: problem.result || "", recommendation: problem.recommendation || "",
                    status: problem.status, internal_note: problem.internal_note || "",
                  });
                  setNotice(null);
                }}>
                  <Pencil className="h-4 w-4" aria-hidden /> Ubah Case
                </Btn>
                <Btn variant="danger" disabled={busy === `del-${problem.id}`} onClick={() => void removeCase(problem)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> {busy === `del-${problem.id}` ? "Menghapus…" : "Hapus Case"}
                </Btn>
              </div>
            </section>
          );
        })}
      </div>

      {draft && (
        <form onSubmit={submitCase} className="mt-3 space-y-3 rounded-2xl border-2 border-navy-100 bg-navy-50/60 p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
          <p className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
            {draft.id ? "Ubah case masalah" : "Case masalah baru"} — form cepat
          </p>
          <Field label="Keluhan awal pelanggan" optional>
            <textarea rows={2} value={draft.complaint} className={inputCls}
              onChange={(e) => setDraft({ ...draft, complaint: e.target.value })}
              placeholder="cth. Kamera 3 mati, kamera 4 berkedip" />
          </Field>
          <Field label="Masalah ditemukan (wajib)">
            <textarea required rows={2} value={draft.problem_found} className={inputCls}
              onChange={(e) => setDraft({ ...draft, problem_found: e.target.value })}
              placeholder="cth. Adaptor 12V kamera 3 rusak, konektor BNC kamera 4 longgar" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Penyebab" optional>
              <textarea rows={2} value={draft.cause} className={inputCls}
                onChange={(e) => setDraft({ ...draft, cause: e.target.value })}
                placeholder="Bila sudah diketahui pasti" />
            </Field>
            <Field label="Alat/part dibutuhkan/diganti" optional hint="Harga tetap dari katalog Produk & Jasa">
              <textarea rows={2} value={draft.parts} className={inputCls}
                onChange={(e) => setDraft({ ...draft, parts: e.target.value })}
                placeholder="cth. Adaptor 12V 2A" />
            </Field>
          </div>
          <Field label={`Tindakan dilakukan${draft.status !== "terbuka" ? " (wajib)" : ""}`} optional={draft.status === "terbuka"}>
            <textarea rows={2} value={draft.action_taken} className={inputCls}
              onChange={(e) => setDraft({ ...draft, action_taken: e.target.value })}
              placeholder="cth. BNC dikencangkan, kamera 4 normal; adaptor diganti" />
          </Field>
          <Field label={`Hasil akhir${draft.status === "selesai" ? " (wajib)" : ""}`} optional={draft.status !== "selesai"}
            hint="Pilihan cepat hasil pemeriksaan workshop bisa ditekan, lalu dirapikan">
            <textarea rows={2} value={draft.result} className={inputCls}
              onChange={(e) => setDraft({ ...draft, result: e.target.value })}
              placeholder="cth. 4 kamera tampil normal di monitor dan aplikasi HP" />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {HASIL_CEPAT.map((text) => (
              <button key={text} type="button" onClick={() => setDraft({ ...draft, result: text })}
                className="inline-flex min-h-[48px] items-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-[13px] font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
                {text.split(".")[0]}
              </button>
            ))}
          </div>
          <Field label="Rekomendasi tindak lanjut" optional>
            <textarea rows={2} value={draft.recommendation} className={inputCls}
              onChange={(e) => setDraft({ ...draft, recommendation: e.target.value })}
              placeholder="cth. Cek adaptor kamera lain pada kunjungan berikutnya" />
          </Field>
          <Field label="Status masalah">
            <select value={draft.status} className={inputCls}
              onChange={(e) => setDraft({ ...draft, status: e.target.value as WorkProblemStatus })}>
              {WORK_PROBLEM_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="Catatan internal teknisi" optional hint="Tidak pernah tampil ke pelanggan, dokumen, atau laporan">
            <textarea rows={2} value={draft.internal_note} className={inputCls}
              onChange={(e) => setDraft({ ...draft, internal_note: e.target.value })}
              placeholder="Dugaan awal / catatan sendiri" />
          </Field>
          <NoticeLine notice={notice} />
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" variant="navy" disabled={busy === "case"} className="flex-1">
              {busy === "case" ? "Menyimpan…" : draft.id ? "Simpan Perubahan Case" : "Simpan Case Masalah"}
            </Btn>
            <Btn variant="outline" onClick={() => setDraft(null)}>Batal</Btn>
          </div>
        </form>
      )}
    </div>
  );
}
