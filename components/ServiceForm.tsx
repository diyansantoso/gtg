"use client";

import { useMemo, useState } from "react";
import { Btn, ErrorBox, Field, FormActions, inputCls } from "./ui";
import { useStore } from "../lib/store";
import { SERVICE_CATEGORIES, SERVICE_UNITS, type Service } from "../lib/types";
import { formatRp, parseNum } from "../lib/utils";

/**
 * Formulir tambah/edit jasa. Nama sama persis dengan jasa yang sudah
 * ada memunculkan peringatan duplikat (pola ClientPicker): pakai/edit
 * yang sudah ada, atau tetap simpan sebagai jasa baru.
 */
export function ServiceForm({ initial, onClose, onUseExisting, onSaved }: {
  initial: Partial<Service>;
  onClose: () => void;
  onUseExisting?: (service: Service) => void;
  onSaved?: (service: Service) => void;
}) {
  const { db, saveService, serviceMasterError } = useStore();
  const [form, setForm] = useState<Partial<Service>>({ category: "Service", unit: "paket", is_active: true, ...initial });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const duplicate = duplicateId ? db.services.find((s) => s.id === duplicateId) : undefined;
  // Master kategori/satuan dari database (dikelola admin di halaman
  // Jasa). Sebelum SQL master dijalankan, form memakai daftar
  // bawaan lama agar simpan jasa tidak rusak.
  const masterReady = !serviceMasterError;
  const fallbackOptions = (defaults: string[], values: string[]) => {
    const custom = Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)))
      .filter((v) => !defaults.some((d) => d.toLowerCase() === v.toLowerCase()))
      .sort((a, b) => a.localeCompare(b, "id"));
    return [...defaults, ...custom];
  };
  const categorySuggestions = useMemo(
    () => fallbackOptions(SERVICE_CATEGORIES, db.services.map((x) => x.category)),
    [db.services]);
  const unitSuggestions = useMemo(
    () => fallbackOptions(SERVICE_UNITS, db.services.map((x) => x.unit)),
    [db.services]);
  const activeCategories = useMemo(
    () => (db.serviceCategories || []).filter((c) => c.is_active).map((c) => c.name),
    [db.serviceCategories]);
  const activeUnits = useMemo(
    () => (db.serviceUnits || []).filter((u) => u.is_active).map((u) => u.name),
    [db.serviceUnits]);
  // Nilai lama jasa tetap tampil walau master-nya sudah
  // dinonaktifkan/dihapus, agar data lama tidak rusak saat diedit.
  const withCurrent = (options: string[], current: string) =>
    current && !options.some((o) => o.toLowerCase() === current.toLowerCase())
      ? [...options, current] : options;
  const categoryOptions = withCurrent(activeCategories, (form.category || "").trim());
  const unitOptions = withCurrent(activeUnits, (form.unit || "paket").trim());

  async function save(force = false) {
    const cleanName = (form.name || "").trim();
    if (!cleanName) { setError("Nama jasa wajib diisi."); return; }
    if ((form.price ?? 0) < 0) { setError("Harga jasa tidak boleh negatif."); return; }
    if (!force) {
      const existing = db.services.find((s) => s.id !== form.id && s.name.trim().toLowerCase() === cleanName.toLowerCase());
      if (existing) { setDuplicateId(existing.id); setError(""); return; }
    }
    setBusy(true); setError("");
    const category = (form.category || "").trim() || "Lainnya";
    const unit = (form.unit || "paket").trim() || "paket";
    const res = await saveService({ ...form, name: cleanName, category, unit } as Partial<Service> & { name: string });
    setBusy(false);
    if (res.ok) {
      onSaved?.({
        id: res.id || form.id || "", name: cleanName, price: form.price ?? 0,
        description: form.description ?? null, warranty: form.warranty ?? null, category, unit,
        is_active: form.is_active ?? true, sort_order: form.sort_order ?? 0,
      });
      onClose();
    }
    else setError(res.error || "Gagal menyimpan jasa.");
  }

  function useExisting() {
    if (!duplicate) return;
    if (onUseExisting) onUseExisting(duplicate);
    else onClose();
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4">
      <Field label="Nama jasa *">
        <input autoFocus required value={form.name || ""}
          onChange={(e) => { setForm({ ...form, name: e.target.value }); setDuplicateId(null); }}
          className={inputCls} placeholder="cth. Service CCTV" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kategori">
          {masterReady ? (
            <>
              <select value={form.category || ""} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>{c}{activeCategories.includes(c) ? "" : " (lama/nonaktif)"}</option>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-400 dark:text-slate-500">Kategori dikelola admin lewat tombol Kelola Kategori &amp; Satuan.</span>
            </>
          ) : (
            <>
              <input value={form.category || ""} list="jasa-kategori"
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls} placeholder="cth. CCTV" />
              <datalist id="jasa-kategori">
                {categorySuggestions.map((c) => <option key={c} value={c} />)}
              </datalist>
              <span className="mt-1 block text-xs font-normal text-slate-400 dark:text-slate-500">Pilih saran atau ketik kategori baru.</span>
            </>
          )}
        </Field>
        <Field label="Satuan">
          {masterReady ? (
            <select value={form.unit || "paket"} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls}>
              {unitOptions.map((u) => (
                <option key={u} value={u}>{u}{activeUnits.includes(u) ? "" : " (lama/nonaktif)"}</option>
              ))}
            </select>
          ) : (
            <>
              <input value={form.unit || ""} list="jasa-satuan"
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className={inputCls} placeholder="cth. kunjungan" />
              <datalist id="jasa-satuan">
                {unitSuggestions.map((u) => <option key={u} value={u} />)}
              </datalist>
            </>
          )}
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Harga (Rp)">
          <input inputMode="numeric" value={form.price ?? ""}
            onChange={(e) => setForm({ ...form, price: parseNum(e.target.value) })}
            className={inputCls} placeholder="0" />
        </Field>
        <Field label="Status">
          <select value={form.is_active === false ? "nonaktif" : "aktif"}
            onChange={(e) => setForm({ ...form, is_active: e.target.value === "aktif" })} className={inputCls}>
            <option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
          </select>
        </Field>
      </div>
      <Field label="Deskripsi / detail (tampil di invoice)" optional>
        <textarea rows={8} value={form.description || ""}
          onChange={(e) => setForm({ ...form, description: e.target.value || null })}
          className={inputCls} placeholder="cth. Pengecekan DVR, kamera, dan kabel." />
      </Field>
      <Field label="Garansi" optional>
        <input value={form.warranty || ""} onChange={(e) => setForm({ ...form, warranty: e.target.value || null })} className={inputCls}
          placeholder="cth. Garansi pengerjaan 7 hari — kosong = tidak bergaransi" />
      </Field>

      {duplicate && (
        <div className="space-y-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          <p>Jasa bernama <b>“{duplicate.name}”</b> sudah ada ({formatRp(duplicate.price)}/{duplicate.unit}{duplicate.is_active ? "" : ", status nonaktif"}). Pakai yang sudah ada, atau tetap simpan sebagai jasa baru?</p>
          <div className="flex flex-wrap gap-2">
            <Btn variant="navy" onClick={useExisting} className="px-3 py-2">Pakai yang Sudah Ada</Btn>
            <Btn variant="outline" disabled={busy} onClick={() => void save(true)} className="px-3 py-2">{busy ? "Menyimpan…" : "Tetap Simpan Baru"}</Btn>
          </div>
        </div>
      )}

      <ErrorBox text={error} />
      <FormActions>
        <Btn type="submit" variant="navy" disabled={busy} className="flex-1">{busy ? "Menyimpan…" : "Simpan Jasa"}</Btn>
        <Btn variant="outline" onClick={onClose}>Batal</Btn>
      </FormActions>
    </form>
  );
}
