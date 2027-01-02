import {
  WORK_PROBLEM_STATUS_LABEL,
  type Client, type WorkProblem, type WorkProblemPhoto, type WorkRecord,
  type WorkReportSnapshot,
} from "./types";

/**
 * Catatan Masalah & Hasil (disetujui Diyan 2 Jan 2027): satu sumber
 * cerita masalah di kartu pekerjaan. Dokumen (RAB/Invoice/Tanda
 * Terima/Laporan Hasil) mengambil snapshot saat dibuat; kartu dan
 * Jadwal/Riwayat membaca live. Catatan internal tidak pernah masuk
 * snapshot pelanggan.
 */

export const CATATAN_SQL_MESSAGE =
  "Catatan Masalah & Laporan Hasil belum aktif di database. Jalankan SQL supabase/catatan-masalah-laporan-hasil.sql sekali di Supabase SQL Editor project gtg (satu paket termasuk Menunggu Generik), lalu muat ulang halaman. Sistem lama tetap jalan; catatan baru belum disimpan agar tidak hilang diam-diam.";

export function reportNoLabel(no: number): string {
  return `LH/${String(no).padStart(5, "0")}`;
}

export function problemsForWork(problems: WorkProblem[] | undefined, workId: string): WorkProblem[] {
  return (problems || [])
    .filter((p) => p.work_record_id === workId)
    .sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at).localeCompare(String(b.created_at)));
}

export function openProblems(problems: WorkProblem[] | undefined, workId: string): WorkProblem[] {
  return problemsForWork(problems, workId).filter((p) => p.status !== "selesai");
}

/** Masalah singkat 1 baris untuk kartu Jadwal/Pekerjaan. */
export function problemSummaryLine(problems: WorkProblem[] | undefined, workId: string): string {
  const list = problemsForWork(problems, workId);
  if (!list.length) return "";
  const open = list.filter((p) => p.status !== "selesai");
  const pick = open[0] || list[list.length - 1];
  const label = WORK_PROBLEM_STATUS_LABEL[pick.status] || pick.status;
  const more = list.length > 1 ? ` (+${list.length - 1} masalah lain)` : "";
  return `Masalah (${label}): ${pick.problem_found}${more}`;
}

/** Validasi form cepat: masalah wajib; Menunggu/Selesai wajib
 * tindakan; Selesai wajib hasil akhir. */
export function validateProblem(input: {
  problem_found: string; action_taken?: string | null;
  result?: string | null; status: string;
}): string | null {
  if (!input.problem_found.trim()) return "Masalah ditemukan wajib diisi. Tulis apa yang benar-benar ditemukan, lalu simpan lagi.";
  if ((input.status === "menunggu" || input.status === "selesai") && !(input.action_taken || "").trim()) {
    return "Tindakan dilakukan wajib diisi untuk status Menunggu/Selesai. Tulis tindakan sementara atau tindakan akhirnya, lalu simpan lagi.";
  }
  if (input.status === "selesai" && !(input.result || "").trim()) {
    return "Hasil akhir wajib diisi untuk status Selesai. Tulis keadaan akhir yang terverifikasi, lalu simpan lagi.";
  }
  return null;
}

const line = (label: string, value: string | null | undefined) =>
  value?.trim() ? `${label}: ${value.trim()}` : "";

/** Snapshot RAB: masalah + part dibutuhkan sebagai keterangan. */
export function rabSnapshotText(problems: WorkProblem[]): string {
  const parts = problems.map((p, i) => [
    problems.length > 1 ? `Masalah ${i + 1}` : "",
    line("Masalah ditemukan", p.problem_found),
    line("Alat/part dibutuhkan", p.parts),
  ].filter(Boolean).join("\n")).filter(Boolean);
  return parts.join("\n");
}

/** Snapshot Invoice: masalah, tindakan, hasil per case. */
export function invoiceSnapshotText(problems: WorkProblem[]): string {
  const parts = problems.map((p, i) => [
    problems.length > 1 ? `Masalah ${i + 1}` : "",
    line("Masalah ditemukan", p.problem_found),
    line("Tindakan dilakukan", p.action_taken),
    line("Hasil akhir", p.result),
  ].filter(Boolean).join("\n")).filter(Boolean);
  return parts.join("\n");
}

/** Isi awal Tanda Terima dari kartu + case (keluhan & kondisi saat diterima). */
export function receiptPrefillFromCase(work: WorkRecord, problems: WorkProblem[]): {
  complaint: string; condition: string; purpose: string;
} {
  const first = problems[0];
  return {
    complaint: first?.complaint?.trim() || work.complaint?.trim() || work.description || "",
    condition: first?.problem_found?.trim() || "",
    purpose: first?.action_taken?.trim()
      ? `Pemeriksaan / perbaikan — ${first.action_taken.trim()}`
      : "Pemeriksaan / perbaikan",
  };
}

/** Langkah proses ringkas untuk laporan (maks 5, dari data nyata). */
export function processSteps(problems: WorkProblem[]): string[] {
  const steps: string[] = [];
  for (const p of problems) {
    if (p.complaint?.trim()) steps.push(`Keluhan diterima: ${p.complaint.trim()}`);
    steps.push(`Pemeriksaan menemukan: ${p.problem_found.trim()}`);
    if (p.cause?.trim()) steps.push(`Penyebab: ${p.cause.trim()}`);
    if (p.action_taken?.trim()) steps.push(`Tindakan: ${p.action_taken.trim()}`);
    if (p.result?.trim()) steps.push(`Hasil akhir terverifikasi: ${p.result.trim()}`);
  }
  return steps.slice(0, 5);
}

/** Bekukan isi laporan hasil. Foto: foto Tampil Report pertama per
 * jenis (Sebelum/Proses Kerja/Sesudah) agar tepat 3 foto template. */
export function buildReportSnapshot(args: {
  work: WorkRecord;
  client: Client | null | undefined;
  problems: WorkProblem[];
  photos: WorkProblemPhoto[];
  technicianName: string;
  location?: string | null;
}): WorkReportSnapshot {
  const { work, client, problems, photos } = args;
  const chosen: WorkReportSnapshot["photos"] = [];
  for (const kind of ["sebelum", "proses", "sesudah"] as const) {
    const photo = photos
      .filter((p) => p.work_record_id === work.id && p.kind === kind && p.visibility === "report")
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0];
    if (photo) {
      chosen.push({
        photo_id: photo.id, kind: photo.kind,
        caption: photo.caption, storage_path: photo.storage_path,
      });
    }
  }
  const results = problems.map((p) => p.result?.trim()).filter(Boolean) as string[];
  return {
    client_name: client?.name?.trim() || "Pelanggan",
    client_company: client?.company_name?.trim() || null,
    client_address: client?.address?.trim() || null,
    client_whatsapp: client?.whatsapp?.trim() || null,
    location: args.location?.trim() || client?.address?.trim() || null,
    work_description: work.description,
    device: work.device?.trim() || null,
    job_type: work.job_type,
    work_date: work.work_date,
    technician_name: args.technicianName || "Teknisi GTG COMPUTER",
    summary: results.length
      ? `Pekerjaan selesai: ${results.join(" ")}`
      : "Pekerjaan selesai sesuai catatan masalah dan hasil di bawah ini.",
    process_steps: processSteps(problems),
    cases: problems.map((p) => ({
      complaint: p.complaint, problem_found: p.problem_found, cause: p.cause,
      action_taken: p.action_taken, parts: p.parts, result: p.result,
      recommendation: p.recommendation, status: p.status,
    })),
    photos: chosen,
  };
}
