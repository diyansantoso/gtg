"use client";
/** Edit Riwayat Tahap khusus admin untuk kasus lewat/dicatat belakangan. */
import { useMemo, useState } from "react";
import { PencilLine, Plus, Trash2 } from "lucide-react";
import type { WorkRecord, WorkStageEvent, WorkStageKey } from "../lib/types";
import { STAGE_LABEL } from "../lib/durasi-tahap";
import { EDITABLE_STAGES, PATH_STAGE_LABEL, PATH_STAGE_ORDER, RIWAYAT_PATH_OPTIONS, sortRowsByPath, type RiwayatPath } from "../lib/edit-riwayat";
import { useStore } from "../lib/store";

type Row = { id?: string; stage: WorkStageKey; local: string };
const toLocal = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 8 * 3600000);
  return d.toISOString().slice(0, 16);
};
const fromLocal = (v: string) => new Date(`${v}:00+08:00`).toISOString();
function guessPath(work: WorkRecord, rows: Row[]): RiwayatPath {
  const s = new Set(rows.map((r) => r.stage));
  if (s.has("selesai_lokasi")) return "selesai_lokasi";
  if (s.has("barang_workshop") || s.has("siap_diantar") || s.has("antar_kembali")) return "workshop_antar";
  if (s.has("pelanggan_datang") || s.has("dikerjakan_workshop")) return s.has("siap_diambil") || s.has("diambil_pelanggan") ? "datang_ditinggal" : "datang_ditunggu";
  if (work.status === "selesai" && s.has("dikerjakan_lokasi")) return "selesai_lokasi";
  return "berjalan";
}
const INCOMPATIBLE: Record<RiwayatPath, WorkStageKey[]> = {
  selesai_lokasi: ["barang_workshop", "dikerjakan_workshop", "siap_diantar", "antar_kembali", "pelanggan_datang", "siap_diambil", "diambil_pelanggan"],
  workshop_antar: ["selesai_lokasi", "pelanggan_datang", "siap_diambil", "diambil_pelanggan"],
  datang_ditunggu: ["terjadwal", "berangkat", "dikerjakan_lokasi", "selesai_lokasi", "barang_workshop", "siap_diantar", "antar_kembali", "siap_diambil", "diambil_pelanggan"],
  datang_ditinggal: ["terjadwal", "berangkat", "dikerjakan_lokasi", "selesai_lokasi", "barang_workshop", "siap_diantar", "antar_kembali"],
  berjalan: [],
};

export function EditRiwayatTahap({ work, events, onNotice }: {
  work: WorkRecord; events: WorkStageEvent[];
  onNotice: (n: { ok: boolean; text: string }) => void;
}) {
  const { user, editWorkStageHistory } = useStore();
  const initial = useMemo<Row[]>(() => events
    .filter((e) => e.work_record_id === work.id && EDITABLE_STAGES.includes(e.stage))
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))
    .map((e) => ({ id: e.id, stage: e.stage, local: toLocal(e.occurred_at) })),
  [events, work.id]);
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<RiwayatPath>(() => guessPath(work, initial));
  const [rows, setRows] = useState<Row[]>(initial);
  const [backfilled, setBackfilled] = useState(Boolean(work.backfilled_at) || events.some((e) => e.work_record_id === work.id && e.is_backfilled));
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (user?.role !== "admin") return null;

  function choosePath(next: RiwayatPath) {
    setPath(next);
    setRows((rs) => sortRowsByPath(next, rs.filter((r) => PATH_STAGE_ORDER[next].includes(r.stage))));
  }
  const orderedRows = sortRowsByPath(path, rows);
  const usedStages = new Set(rows.map((r) => r.stage));
  const nextMissing = PATH_STAGE_ORDER[path].find((stage) => !usedStages.has(stage));
  const timeOutOfOrder = orderedRows.some((r, i) => i > 0 && r.local < orderedRows[i - 1].local);
  async function save() {
    if (!confirmed || busy) return;
    setBusy(true);
    onNotice({ ok: true, text: "Menyimpan koreksi riwayat tahap…" });
    const res = await editWorkStageHistory(work.id, {
      path, backfilled,
      rows: orderedRows.map((r) => ({ id: r.id, stage: r.stage, occurred_at: fromLocal(r.local) })),
    });
    setBusy(false);
    if (res.ok) {
      setOpen(false); setConfirmed(false);
      onNotice({ ok: true, text: "Berhasil: riwayat tahap terkoreksi, stepper dan Waktu Proses Inti mengikuti riwayat baru. Tercatat di Audit Log." });
    } else {
      onNotice({ ok: false, text: `Gagal: ${res.error || "riwayat belum berubah."}` });
    }
  }
  const inputCls = "min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
  if (!open) return (
    <button type="button" onClick={() => { const guessed = guessPath(work, initial); setRows(sortRowsByPath(guessed, initial)); setPath(guessed); setOpen(true); }}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-navy-600 bg-white px-3.5 py-2 text-sm font-extrabold text-navy-700 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-slate-900 dark:text-slate-100">
      <PencilLine className="h-4 w-4" aria-hidden /> Edit Riwayat Tahap
    </button>
  );
  return (
    <div className="rounded-2xl border-2 border-navy-600/40 bg-white p-3.5 text-sm dark:bg-slate-900" aria-label="Edit Riwayat Tahap">
      <p className="font-extrabold text-navy-700 dark:text-slate-50">Edit Riwayat Tahap — kasus yang sudah lewat</p>
      <p className="mt-0.5 font-semibold text-slate-600 dark:text-slate-300">Ubah jalur, tanggal jam WITA tiap tahap, atau hapus tahap yang salah. Invoice dan pembayaran tidak diubah.</p>
      <label className="mt-3 block font-extrabold text-slate-700 dark:text-slate-200">Jalur pekerjaan
        <select value={path} onChange={(e) => choosePath(e.target.value as RiwayatPath)} className={`${inputCls} mt-1`}>
          {RIWAYAT_PATH_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <div className="mt-3 space-y-2">
        {orderedRows.map((r, i) => (
          <div key={`${r.id || "baru"}-${i}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <select aria-label={`Tahap baris ${i + 1}`} value={r.stage} className={inputCls}
              onChange={(e) => setRows((rs) => sortRowsByPath(path, rs.map((x) => x === r ? { ...x, stage: e.target.value as WorkStageKey } : x)))}>
              {PATH_STAGE_ORDER[path].map((s) => <option key={s} value={s} disabled={s !== r.stage && usedStages.has(s)}>{PATH_STAGE_LABEL[s] || STAGE_LABEL[s]}{s !== r.stage && usedStages.has(s) ? " · sudah ada" : ""}</option>)}
            </select>
            <input aria-label={`Tanggal jam WITA ${PATH_STAGE_LABEL[r.stage] || STAGE_LABEL[r.stage]}`} type="datetime-local" value={r.local} className={inputCls}
              onChange={(e) => setRows((rs) => rs.map((x) => x === r ? { ...x, local: e.target.value } : x))} />
            <button type="button" aria-label={`Hapus tahap ${PATH_STAGE_LABEL[r.stage] || STAGE_LABEL[r.stage]}`} title="Hapus tahap yang salah"
              onClick={() => setRows((rs) => rs.filter((x) => x !== r))}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-red-300 px-3 font-extrabold text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40">
              <Trash2 className="h-4 w-4" aria-hidden /> Hapus
            </button>
          </div>
        ))}
      </div>
      {timeOutOfOrder && <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 font-bold text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">Tanggal jam belum kronologis mengikuti urutan tahap. Periksa tahap yang waktunya lebih awal dari tahap sebelumnya.</p>}
      <button type="button" disabled={!nextMissing} onClick={() => nextMissing && setRows((rs) => sortRowsByPath(path, [...rs, { stage: nextMissing, local: rs[rs.length - 1]?.local || toLocal(new Date().toISOString()) }]))}
        className="mt-2 inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 px-3 font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
        <Plus className="h-4 w-4" aria-hidden /> {nextMissing ? `Tambah Tahap Berikutnya: ${PATH_STAGE_LABEL[nextMissing] || STAGE_LABEL[nextMissing]}` : "Semua Tahap Jalur Ini Sudah Ada"}
      </button>
      <label className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
        <input type="checkbox" checked={backfilled} onChange={(e) => setBackfilled(e.target.checked)} className="h-5 w-5 accent-teal-700" />
        Dicatat belakangan (tidak ikut rata-rata durasi)
      </label>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-5 w-5 accent-teal-700" />
        Saya yakin riwayat ini yang benar; perubahan tercatat di Audit Log
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={!confirmed || busy || rows.length === 0 || timeOutOfOrder} onClick={() => void save()}
          className="min-h-[44px] flex-1 rounded-xl bg-teal-700 px-4 py-2 font-extrabold text-white hover:bg-teal-800 disabled:opacity-50 sm:flex-none">{busy ? "Menyimpan…" : "Simpan Riwayat Terkoreksi"}</button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)}
          className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Batal</button>
      </div>
    </div>
  );
}
