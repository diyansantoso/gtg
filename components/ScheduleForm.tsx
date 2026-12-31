"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Btn, ErrorBox, Field, FormActions, inputCls, Modal } from "./ui";
import { ClientPicker } from "./ClientPicker";
import { useStore } from "../lib/store";
import { clientDisplayName } from "../lib/client";
import { SCHEDULE_KIND_OPTIONS, SCHEDULE_TITLE_SUGGESTIONS, type Schedule, type ScheduleKind } from "../lib/types";
import { addDaysISO, formatDurationMinutes, todayISO } from "../lib/utils";

const DURATIONS = [
  { value: "", label: "Belum ditentukan" },
  { value: "30", label: "30 menit" },
  { value: "60", label: "1 jam" },
  { value: "120", label: "2 jam" },
  { value: "180", label: "3 jam" },
  { value: "240", label: "Setengah hari" },
  { value: "480", label: "Sehari penuh" },
];

function minutesOf(time: string | null | undefined): number | null {
  if (!time) return null;
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return Number.isNaN(h) || Number.isNaN(m) ? null : h * 60 + m;
}

export function ScheduleForm({ initial, reactivateOnSave = false, onClose, onSaved }: {
  initial: Partial<Schedule>;
  reactivateOnSave?: boolean;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const { db, saveSchedule } = useStore();
  const [form, setForm] = useState<Partial<Schedule>>({
    scheduled_date: addDaysISO(todayISO(), 1),
    duration_minutes: 60,
    status: "terjadwal",
    ...initial,
  });
  const [locationTouched, setLocationTouched] = useState(Boolean(initial.location));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showConflict, setShowConflict] = useState(false);
  const timeRef = useRef<HTMLInputElement>(null);

  // Lokasi mengikuti alamat pelanggan sampai pengguna mengubahnya sendiri.
  useEffect(() => {
    if (locationTouched) return;
    const client = db.clients.find((c) => c.id === form.client_id);
    setForm((prev) => ({ ...prev, location: client?.address || "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.client_id, db.clients, locationTouched]);

  const conflicts = useMemo(() => {
    const start = minutesOf(form.start_time);
    if (start == null || !form.scheduled_date) return [];
    const end = start + (form.duration_minutes || 60);
    return db.schedules.filter((s) => {
      if (s.id === form.id || s.status !== "terjadwal" || s.scheduled_date !== form.scheduled_date) return false;
      const otherStart = minutesOf(s.start_time);
      if (otherStart == null) return false;
      const otherEnd = otherStart + (s.duration_minutes || 60);
      return start < otherEnd && otherStart < end;
    });
  }, [db.schedules, form.id, form.scheduled_date, form.start_time, form.duration_minutes]);

  const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "Tanpa pelanggan");

  async function save(force = false) {
    const title = (form.title || "").trim();
    if (!title) { setError("Judul/jenis pekerjaan wajib diisi."); return; }
    if (!form.scheduled_date) { setError("Tanggal jadwal wajib diisi."); return; }
    if (!force && conflicts.length > 0) { setShowConflict(true); setError(""); return; }
    setBusy(true); setError("");
    const res = await saveSchedule({
      id: form.id,
      client_id: form.client_id || null,
      title,
      description: form.description?.trim() || null,
      scheduled_date: form.scheduled_date,
      start_time: form.start_time || null,
      duration_minutes: form.duration_minutes ?? null,
      location: form.location?.trim() || null,
      status: reactivateOnSave ? "terjadwal" : form.status || initial.status || "terjadwal",
      work_record_id: form.work_record_id ?? initial.work_record_id ?? null,
      kind: form.kind ?? initial.kind ?? "keluar",
    });
    setBusy(false);
    if (!res.ok || !res.id) { setError(res.error || "Gagal menyimpan jadwal."); return; }
    onSaved?.(res.id);
    onClose();
  }

  const title = reactivateOnSave ? "Jadwalkan Ulang" : form.id ? "Edit Jadwal" : "Tambah Jadwal";

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4">
        <Field label="Judul / jenis pekerjaan *">
          <input required list="saran-judul-jadwal" value={form.title || ""}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={inputCls} placeholder="cth. Service CCTV" />
          <datalist id="saran-judul-jadwal">
            {SCHEDULE_TITLE_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
          </datalist>
        </Field>

        <ClientPicker value={form.client_id || ""}
          onChange={(id) => setForm((prev) => ({ ...prev, client_id: id || null }))} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tanggal *">
            <input type="date" required value={form.scheduled_date || ""}
              onChange={(e) => { setForm({ ...form, scheduled_date: e.target.value }); setShowConflict(false); }}
              className={inputCls} />
          </Field>
          <Field label="Jam mulai" optional>
            <input ref={timeRef} type="time" value={form.start_time || ""}
              onChange={(e) => { setForm({ ...form, start_time: e.target.value || null }); setShowConflict(false); }}
              className={inputCls} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Jenis jadwal">
            <select value={form.kind || "keluar"} onChange={(e) => setForm({ ...form, kind: e.target.value as ScheduleKind })} className={inputCls}>
              {SCHEDULE_KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="Kartu pekerjaan" optional>
            <select value={form.work_record_id || ""} onChange={(e) => setForm({ ...form, work_record_id: e.target.value || null })} className={inputCls}>
              <option value="">Tidak terhubung</option>
              {db.work.filter((w) => w.status !== "batal").map((w) => <option key={w.id} value={w.id}>{w.description}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Perkiraan durasi">
          <select value={form.duration_minutes == null ? "" : String(form.duration_minutes)}
            onChange={(e) => { setForm({ ...form, duration_minutes: e.target.value ? Number(e.target.value) : null }); setShowConflict(false); }}
            className={inputCls}>
            {DURATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            {form.duration_minutes != null && !DURATIONS.some((d) => d.value === String(form.duration_minutes)) && (
              <option value={String(form.duration_minutes)}>{formatDurationMinutes(form.duration_minutes)}</option>
            )}
          </select>
        </Field>

        <Field label="Lokasi" optional>
          <input value={form.location || ""}
            onChange={(e) => { setLocationTouched(true); setForm({ ...form, location: e.target.value }); }}
            className={inputCls} placeholder="Alamat/lokasi pekerjaan" />
        </Field>

        <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">
          Jadwal tidak memasukkan harga. Harga diambil dari katalog Produk &amp; Jasa lewat RAB/Invoice pada kartu pekerjaan terhubung.
        </p>

        <Field label="Catatan" optional>
          <textarea rows={3} value={form.description || ""}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={inputCls} placeholder="Detail pekerjaan, perangkat, atau hal yang perlu disiapkan…" />
        </Field>

        {showConflict && conflicts.length > 0 && (
          <div className="space-y-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Jam ini tumpang tindih dengan jadwal lain pada tanggal yang sama:
                {conflicts.map((s) => (
                  <span key={s.id} className="mt-1 block font-semibold">
                    • {s.start_time?.slice(0, 5)} — {s.title} ({clientName(s.client_id)})
                    {s.duration_minutes ? ` · ${formatDurationMinutes(s.duration_minutes)}` : ""}
                  </span>
                ))}
                Tetap simpan, atau ubah jamnya?
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Btn variant="navy" disabled={busy} onClick={() => void save(true)} className="px-3 py-2">
                {busy ? "Menyimpan…" : "Tetap Simpan"}
              </Btn>
              <Btn variant="outline" onClick={() => { setShowConflict(false); timeRef.current?.focus(); }} className="px-3 py-2">
                Ubah Jam
              </Btn>
            </div>
          </div>
        )}

        <ErrorBox text={error} />
        <FormActions>
          <Btn type="submit" variant="navy" disabled={busy} className="flex-1">
            {busy ? "Menyimpan…" : reactivateOnSave ? "Simpan Jadwal Baru" : "Simpan Jadwal"}
          </Btn>
          <Btn variant="outline" onClick={onClose}>Batal</Btn>
        </FormActions>
      </form>
    </Modal>
  );
}
