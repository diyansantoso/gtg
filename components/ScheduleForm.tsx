"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Building2, MapPin } from "lucide-react";
import { Btn, ErrorBox, Field, FormActions, inputCls, Modal } from "./ui";
import { ClientPicker } from "./ClientPicker";
import { useStore } from "../lib/store";
import { clientDisplayName } from "../lib/client";
import { SCHEDULE_KIND_LABEL, SCHEDULE_KIND_OPTIONS, SCHEDULE_TITLE_SUGGESTIONS, type Schedule, type ScheduleKind } from "../lib/types";
import { linkedScheduleForWork } from "../lib/durasi-tahap";
import { defaultWorkshopMode, parseWorkshopMode, stripWorkshopMode, withWorkshopMode, type WorkshopMode } from "../lib/workshop-mode";
import { addDaysISO, formatDateId, formatDurationMinutes, todayISO } from "../lib/utils";
import {
  resolveScheduleGuest, scheduleGuestDisplayName, scheduleLocationRequired, WORKSHOP_LOCATION,
} from "../lib/schedule-guest";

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

export function ScheduleForm({ initial, reactivateOnSave = false, rescheduleFrom = null, onClose, onSaved }: {
  initial: Partial<Schedule>;
  reactivateOnSave?: boolean;
  /** Tanggal rencana lama bila form ini Jadwalkan Ulang (Tahap H). */
  rescheduleFrom?: string | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const { db, saveSchedule, saveClient } = useStore();
  // Pelanggan umum dibaca dari kolom resmi guest_name/guest_whatsapp,
  // label lama di catatan hanya fallback sebelum SQL migrasi (lihat
  // lib/schedule-guest.ts); catatan bebas tampil bersih tanpa label.
  const initialGuest = resolveScheduleGuest(initial);
  const [form, setForm] = useState<Partial<Schedule>>({
    scheduled_date: addDaysISO(todayISO(), 1),
    duration_minutes: 60,
    status: "terjadwal",
    ...initial,
    description: stripWorkshopMode(initialGuest.notes),
  });
  const [guestMode, setGuestMode] = useState(Boolean(initialGuest.guest) && !initial.client_id);
  const [workshopMode, setWorkshopMode] = useState<WorkshopMode>(
    parseWorkshopMode(initial.description)
    ?? defaultWorkshopMode(initial.scheduled_date, todayISO()));
  const [guestName, setGuestName] = useState(initialGuest.guest?.name || "");
  const [guestWhatsapp, setGuestWhatsapp] = useState(initialGuest.guest?.whatsapp || "");
  const [locationTouched, setLocationTouched] = useState(Boolean(initial.location));
  const [saveAddressToClient, setSaveAddressToClient] = useState(false);
  const [notice, setNotice] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showConflict, setShowConflict] = useState(false);
  const timeRef = useRef<HTMLInputElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);

  // Lokasi mengikuti alamat pelanggan sampai pengguna mengubahnya sendiri.
  useEffect(() => {
    if (locationTouched || guestMode) return;
    const client = db.clients.find((c) => c.id === form.client_id);
    setForm((prev) => ({ ...prev, location: client?.address || "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.client_id, db.clients, locationTouched, guestMode]);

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

  const scheduleClientName = (s: Schedule) => s.client_id
    ? clientDisplayName(db.clients.find((c) => c.id === s.client_id), "Tanpa pelanggan")
    : scheduleGuestDisplayName(s) || "Tanpa pelanggan";
  const selectedClient = !guestMode ? db.clients.find((c) => c.id === form.client_id) : undefined;
  const clientAddress = (selectedClient?.address || "").trim();
  const locationText = (form.location || "").trim();
  const isWorkshop = locationText.toLowerCase() === WORKSHOP_LOCATION.toLowerCase();
  // Centang simpan alamat hanya bila lokasi ketikan berbeda dari
  // alamat pelanggan tersimpan (termasuk alamat masih kosong).
  const showSaveAddress = Boolean(selectedClient) && locationText !== "" && !isWorkshop
    && locationText !== clientAddress;

  async function save(force = false) {
    const title = (form.title || "").trim();
    if (!title) { setError("Judul/jenis pekerjaan wajib diisi."); return; }
    if (!form.scheduled_date) { setError("Tanggal jadwal wajib diisi."); return; }
    if (guestMode && !guestName.trim()) {
      setError("Nama panggilan pelanggan umum wajib diisi, supaya kartu jadwal jelas untuk siapa.");
      return;
    }
    // Lokasi wajib untuk kunjungan keluar; workshop memakai lokasi
    // "Workshop GTG" sehingga tidak dipersulit.
    if (scheduleLocationRequired(form.kind ?? initial.kind ?? "keluar") && !locationText) {
      setError("Lokasi wajib diisi untuk jadwal kunjungan keluar. Ketik alamat/lokasi pekerjaan, atau klik Workshop GTG bila dikerjakan di workshop.");
      locationRef.current?.focus();
      return;
    }
    if (!force && conflicts.length > 0) { setShowConflict(true); setError(""); return; }
    setBusy(true); setError(""); setNotice("");
    const res = await saveSchedule({
      id: savedId || form.id,
      client_id: guestMode ? null : form.client_id || null,
      title,
      // Catatan bebas bersih; nama/WA pelanggan umum ke kolom resmi.
      // Sebelum SQL kolom itu, store menyimpan berlabel di catatan
      // dan mengembalikan warning (ditampilkan di dekat tombol).
      description: (form.kind ?? initial.kind) === "datang_workshop"
        ? withWorkshopMode(form.description, workshopMode)
        : (form.description || "").trim() || null,
      guest_name: guestMode ? guestName.trim() : null,
      guest_whatsapp: guestMode ? guestWhatsapp.trim() || null : null,
      scheduled_date: form.scheduled_date,
      start_time: form.start_time || null,
      duration_minutes: form.duration_minutes ?? null,
      location: locationText || null,
      status: reactivateOnSave ? "terjadwal" : form.status || initial.status || "terjadwal",
      work_record_id: form.work_record_id ?? initial.work_record_id ?? null,
      kind: form.kind ?? initial.kind ?? "keluar",
    });
    if (!res.ok || !res.id) {
      setBusy(false);
      setError(res.error || "Gagal menyimpan jadwal.");
      return;
    }
    setSavedId(res.id);
    if (res.warning) {
      // Tersimpan, tetapi ada yang belum permanen (kolom resmi belum
      // ada): notice jelas di dekat tombol, form tidak ditutup diam-diam.
      setBusy(false);
      setNotice(res.warning);
      onSaved?.(res.id);
      return;
    }
    // Alamat pelanggan hanya diperbarui bila centang dipilih; lokasi
    // jadwal sendiri adalah salinan saat itu.
    if (showSaveAddress && saveAddressToClient && selectedClient) {
      const clientRes = await saveClient({ ...selectedClient, address: locationText });
      setBusy(false);
      if (!clientRes.ok) {
        setNotice(`Jadwal berhasil tersimpan, tetapi alamat pelanggan gagal diperbarui: ${clientRes.error || "penyebab tidak diketahui"}. Alamat lama pelanggan tidak berubah.`);
        onSaved?.(res.id);
        return;
      }
      setNotice("Jadwal tersimpan dan alamat pelanggan ikut diperbarui.");
      onSaved?.(res.id);
      return;
    }
    setBusy(false);
    onSaved?.(res.id);
    onClose();
  }

  const title = rescheduleFrom || reactivateOnSave ? "Jadwalkan Ulang" : form.id ? "Edit Jadwal" : "Tambah Jadwal";
  const initialOverdue = Boolean(form.id && initial.scheduled_date && initial.scheduled_date < todayISO());

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4">
        {rescheduleFrom ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Rencana lama {formatDateId(rescheduleFrom)}. Pilih tanggal baru di bawah; rencana lama tidak berubah sampai kamu menekan Simpan.
          </p>
        ) : initialOverdue && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Tanggal rencana {formatDateId(initial.scheduled_date)} sudah lewat. Boleh disimpan apa adanya, atau ubah tanggalnya sendiri — tidak dipaksa besok.
          </p>
        )}
        <Field label="Judul / jenis pekerjaan *">
          <input required list="saran-judul-jadwal" value={form.title || ""}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={inputCls} placeholder="cth. Service CCTV" />
          <datalist id="saran-judul-jadwal">
            {SCHEDULE_TITLE_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
          </datalist>
        </Field>

        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Jenis pelanggan jadwal">
          <Btn type="button" variant={!guestMode ? "navy" : "outline"}
            onClick={() => setGuestMode(false)} className="px-3 py-2.5">
            Pelanggan Terdaftar
          </Btn>
          <Btn type="button" variant={guestMode ? "navy" : "outline"}
            onClick={() => setGuestMode(true)} className="px-3 py-2.5">
            Pelanggan Umum
          </Btn>
        </div>

        {guestMode ? (
          <div className="space-y-3 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-800/60 sm:p-4">
            <p className="text-sm font-semibold leading-relaxed text-slate-600 dark:text-slate-300">
              Untuk pelanggan yang belum dikenal atau sekali lewat. Tidak perlu dibuatkan data pelanggan dulu; nama ini tampil di kartu jadwal.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama panggilan *">
                <input value={guestName} onChange={(e) => setGuestName(e.target.value)}
                  className={inputCls} placeholder="cth. Pak Made" autoComplete="name" />
              </Field>
              <Field label="Nomor WA" optional>
                <input value={guestWhatsapp} onChange={(e) => setGuestWhatsapp(e.target.value)}
                  className={inputCls} placeholder="cth. 081234567890" inputMode="tel" autoComplete="tel" />
              </Field>
            </div>
          </div>
        ) : (
          <ClientPicker value={form.client_id || ""}
            onChange={(id) => { setSaveAddressToClient(false); setForm((prev) => ({ ...prev, client_id: id || null })); }} />
        )}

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
            <select value={form.kind || "keluar"} onChange={(e) => {
                const kind = e.target.value as ScheduleKind;
                setForm({ ...form, kind, ...(kind === "datang_workshop" ? { location: WORKSHOP_LOCATION } : {}) });
                if (kind === "datang_workshop") { setLocationTouched(true); setSaveAddressToClient(false); }
              }} className={inputCls}>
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

        {form.kind === "datang_workshop" && (
          <div className="space-y-2">
            <p className="rounded-2xl bg-teal-50 px-4 py-3 text-sm font-semibold leading-relaxed text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">
              Pelanggan datang sendiri ke <strong>Workshop GTG</strong> (lokasi terisi otomatis),
              tanpa Berangkat dan tanpa Antar Kembali. Pelanggannya menunggu atau device ditinggal?
            </p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Mode pelanggan datang ke workshop">
              {([
                ["ditunggu", "Ditunggu", "Pelanggan menunggu sampai selesai. Tanpa Tanda Terima, langsung Selesai lalu Invoice."],
                ["ditinggal", "Ditinggal", "Device ditinggal. Tanda Terima terhubung, lalu Siap Diambil dan Diambil Pelanggan."],
              ] as Array<[WorkshopMode, string, string]>).map(([value, label, hint]) => (
                <button key={value} type="button" role="radio" aria-checked={workshopMode === value}
                  onClick={() => setWorkshopMode(value)}
                  className={workshopMode === value
                    ? "min-h-[64px] rounded-2xl border-2 border-teal-600 bg-teal-50 px-3.5 py-3 text-left dark:bg-teal-950/40"
                    : "min-h-[64px] rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-left hover:border-slate-400 dark:border-slate-600 dark:bg-slate-900"}>
                  <span className="block text-sm font-extrabold text-navy-700 dark:text-slate-50">{label}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-slate-600 dark:text-slate-300">{hint}</span>
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Bawaan Ditunggu bila jadwalnya hari ini; bisa diganti satu ketuk.
            </p>
          </div>
        )}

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

        <div>
          <Field label="Lokasi *">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input ref={locationRef} value={form.location || ""}
                onChange={(e) => { setLocationTouched(true); setForm({ ...form, location: e.target.value }); }}
                className={`${inputCls} min-w-0 flex-1`}
                placeholder={selectedClient && !clientAddress
                  ? "Alamat pelanggan belum diisi — ketik lokasi pekerjaan ini"
                  : "Alamat/lokasi pekerjaan"} />
              <Btn type="button" variant={isWorkshop ? "navy" : "outline"}
                onClick={() => { setLocationTouched(true); setSaveAddressToClient(false); setForm({ ...form, location: WORKSHOP_LOCATION }); }}
                className="shrink-0 whitespace-nowrap px-3">
                <Building2 className="h-4 w-4" aria-hidden /> Workshop GTG
              </Btn>
            </div>
          </Field>
          {selectedClient && !clientAddress && !isWorkshop && (
            <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold leading-relaxed text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Alamat pelanggan belum diisi. Ketik lokasi pekerjaan ini.
            </p>
          )}
          {selectedClient && clientAddress && locationText === clientAddress && (
            <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Lokasi mengikuti alamat pelanggan. Boleh diubah khusus untuk jadwal ini.
            </p>
          )}
          {showSaveAddress && (
            <label className="mt-2.5 flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl bg-teal-50 px-3.5 py-2.5 text-sm font-bold text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">
              <input type="checkbox" checked={saveAddressToClient}
                onChange={(e) => setSaveAddressToClient(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-teal-700" />
              Simpan juga sebagai alamat pelanggan
            </label>
          )}
        </div>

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
                    • {s.start_time?.slice(0, 5)} — {s.title} ({scheduleClientName(s)})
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

        {(() => {
          const kind = form.kind || initial.kind || "keluar";
          const dup = linkedScheduleForWork(
            db.schedules, form.work_record_id ?? initial.work_record_id, kind, savedId || form.id);
          const willBeActive = (reactivateOnSave ? "terjadwal" : form.status || initial.status || "terjadwal") === "terjadwal";
          return dup && willBeActive ? (
            <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              Kartu pekerjaan ini sudah punya jadwal aktif {SCHEDULE_KIND_LABEL[kind]}:
              {" "}{dup.title}, {formatDateId(dup.scheduled_date)}. Satu kartu hanya
              satu jadwal aktif per jenis, jadi jadwal ini tidak akan tersimpan
              sebagai dobel. Ubah jadwal yang sudah ada, pilih jenis lain, atau
              batalkan jadwal lama dulu.
            </p>
          ) : null;
        })()}
        <ErrorBox text={error} />
        {notice && (
          <p role="status" className="rounded-xl bg-teal-50 px-4 py-3 text-sm font-bold leading-relaxed text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">
            {notice}
          </p>
        )}
        <FormActions>
          <Btn type="submit" variant="navy" disabled={busy} className="flex-1">
            {busy ? "Menyimpan…" : savedId ? "Simpan Lagi" : reactivateOnSave ? "Simpan Jadwal Baru" : "Simpan Jadwal"}
          </Btn>
          <Btn variant="outline" onClick={onClose}>{savedId ? "Tutup" : "Batal"}</Btn>
        </FormActions>
      </form>
    </Modal>
  );
}
