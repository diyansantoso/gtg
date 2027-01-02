"use client";

import { useState } from "react";
import { Ban, CheckCircle2 } from "lucide-react";
import { Btn, ErrorBox, Field, FormActions, inputCls, Modal } from "./ui";
import {
  SPAREPART_STATUS_OPTIONS, WAITING_KIND_OPTIONS,
  type SparepartOrderStatus, type WaitingKind, type WorkRecord,
} from "../lib/types";
import { todayISO } from "../lib/utils";

/**
 * Form Menunggu generik (workflow simple 2 Jan 2027), dipakai bersama
 * halaman Pekerjaan dan Jadwal. Jenis menentukan flow kartu:
 * sparepart -> menunggu_sparepart, persetujuan RAB ->
 * menunggu_persetujuan_rab, lainnya -> ditunda (substatus dari
 * waiting_kind). Keterangan, pihak, follow-up, dan langkah
 * berikutnya wajib supaya kartu ringkas selalu jelas.
 */
export function MenungguForm({ contextLine, work, initialKind, onSave, onDone, onClose }: {
  contextLine: string;
  work?: WorkRecord | null;
  initialKind?: WaitingKind;
  onSave: (patch: Partial<WorkRecord>) => Promise<{ ok: boolean; error?: string }>;
  onDone: (text: string) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<WaitingKind>(initialKind || work?.waiting_kind || "konfirmasi_owner");
  const [party, setParty] = useState(work?.waiting_party || "");
  const [note, setNote] = useState(work?.waiting_note || "");
  const [tool, setTool] = useState(work?.waiting_tool || work?.sparepart_name || "");
  const [followUp, setFollowUp] = useState(work?.waiting_follow_up || work?.sparepart_eta || "");
  const [nextStep, setNextStep] = useState(work?.waiting_next_step || "");
  const [spareStatus, setSpareStatus] = useState<SparepartOrderStatus>(work?.sparepart_status || "sudah_dipesan");
  const [estimatedDone, setEstimatedDone] = useState(work?.estimated_done || "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const toolRequired = kind === "sparepart" || kind === "alat_tidak_dibawa";
  const kindLabel = WAITING_KIND_OPTIONS.find((o) => o.value === kind)?.label || kind;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing = [
      !party.trim() && "pihak yang ditunggu",
      !note.trim() && "keterangan",
      toolRequired && !tool.trim() && "alat/part",
      !followUp && "estimasi follow-up",
      !nextStep.trim() && "langkah berikutnya",
    ].filter(Boolean);
    if (missing.length) {
      setNotice({ ok: false, text: `Gagal: wajib diisi dulu — ${missing.join(", ")}.` });
      return;
    }
    setBusy(true);
    setNotice({ ok: true, text: `Memproses: menyimpan Menunggu ${kindLabel}…` });
    const patch: Partial<WorkRecord> = {
      flow_status: kind === "sparepart" ? "menunggu_sparepart"
        : kind === "persetujuan_rab" ? "menunggu_persetujuan_rab" : "ditunda",
      status: kind === "sparepart" ? "proses" : "menunggu",
      waiting_kind: kind,
      waiting_party: party.trim(),
      waiting_note: note.trim(),
      waiting_tool: tool.trim() || null,
      waiting_follow_up: followUp,
      waiting_next_step: nextStep.trim(),
      waiting_since: work?.waiting_since || new Date().toISOString(),
      estimated_done: estimatedDone || work?.estimated_done || null,
      ...(kind === "sparepart" ? {
        sparepart_name: tool.trim(),
        sparepart_status: spareStatus,
        sparepart_eta: followUp,
      } : {}),
    };
    const res = await onSave(patch);
    setBusy(false);
    if (!res.ok) {
      setNotice({ ok: false, text: `Gagal: ${res.error || "status Menunggu tidak bisa disimpan."}` });
      return;
    }
    const text = `Berhasil: Menunggu • ${kindLabel}. ${note.trim()} Langkah berikutnya: ${nextStep.trim()}`;
    setNotice({ ok: true, text });
    onDone(text);
  }

  return (
    <Modal title={`Menunggu • ${kindLabel}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {contextLine}. Pekerjaan berhenti dulu karena menunggu pihak atau barang tertentu — isi lengkap supaya kartu ringkas dan pengingat follow-up jelas.
        </p>
        <Field label="Jenis tunggu">
          <select value={kind} onChange={(e) => setKind(e.target.value as WaitingKind)} className={inputCls}>
            {WAITING_KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="Pihak yang ditunggu" hint="cth. Owner, pelanggan, supplier, teknisi">
          <input required value={party} onChange={(e) => setParty(e.target.value)} className={inputCls} placeholder="Siapa yang ditunggu" />
        </Field>
        <Field label="Keterangan" hint="Satu-dua kalimat, tampil di kartu ringkas">
          <textarea required rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls}
            placeholder="cth. Perlu penggantian alat, alat pengganti tidak dibawa" />
        </Field>
        <Field label={kind === "sparepart" ? "Sparepart apa" : "Alat / part"} optional={!toolRequired}>
          <input required={toolRequired} value={tool} onChange={(e) => setTool(e.target.value)} className={inputCls}
            placeholder="cth. Router pengganti / Maintenance box Epson L6490" />
        </Field>
        {kind === "sparepart" && (
          <Field label="Status pesan sparepart">
            <select value={spareStatus} onChange={(e) => setSpareStatus(e.target.value as SparepartOrderStatus)} className={inputCls}>
              {SPAREPART_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={kind === "sparepart" ? "Estimasi datang / follow-up" : "Estimasi follow-up"}>
            <input type="date" required min={todayISO()} value={followUp} onChange={(e) => setFollowUp(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Estimasi selesai" optional>
            <input type="date" value={estimatedDone} onChange={(e) => setEstimatedDone(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label="Langkah berikutnya" hint="Sesudah yang ditunggu selesai, apa yang dilakukan">
          <input required value={nextStep} onChange={(e) => setNextStep(e.target.value)} className={inputCls}
            placeholder="cth. Owner setuju → jadwalkan kunjungan lagi dan bawa alat pengganti" />
        </Field>
        {notice && (
          <p role="status" className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold leading-relaxed ${notice.ok ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"}`}>
            {notice.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Ban className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
            <span>{notice.text}</span>
          </p>
        )}
        <ErrorBox text="" />
        <FormActions>
          <Btn type="submit" variant="navy" disabled={busy} className="flex-1">
            {busy ? "Menyimpan…" : `Simpan Menunggu ${kindLabel}`}
          </Btn>
          <Btn variant="outline" onClick={onClose}>Batal</Btn>
        </FormActions>
      </form>
    </Modal>
  );
}
