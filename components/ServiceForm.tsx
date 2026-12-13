"use client";

import { useState } from "react";
import { Btn, ErrorBox, Field, FormActions, inputCls } from "./ui";
import { useStore } from "../lib/store";
import { SERVICE_CATEGORIES, SERVICE_UNITS, type Service } from "../lib/types";
import { formatRp, parseNum } from "../lib/utils";

/**
 * Formulir tambah/edit jasa. Nama sama persis dengan jasa yang sudah
 * ada memunculkan peringatan duplikat (pola ClientPicker): pakai/edit
 * yang sudah ada, atau tetap simpan sebagai jasa baru.
 */
export function ServiceForm({ initial, onClose, onUseExisting }: {
  initial: Partial<Service>;
  onClose: () => void;
  onUseExisting?: (service: Service) => void;
}) {
  const { db, saveService } = useStore();
  const [form, setForm] = useState<Partial<Service>>({ category: "Service", unit: "paket", is_active: true, ...initial });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const duplicate = duplicateId ? db.services.find((s) => s.id === duplicateId) : undefined;

  async function save(force = false) {
    const cleanName = (form.name || "").trim();
    if (!cleanName) { setError("Nama jasa wajib diisi."); return; }
    if ((form.price ?? 0) < 0) { setError("Harga jasa tidak boleh negatif."); return; }
    if (!force) {
      const existing = db.services.find((s) => s.id !== form.id && s.name.trim().toLowerCase() === cleanName.toLowerCase());
      if (existing) { setDuplicateId(existing.id); setError(""); return; }
    }
    setBusy(true); setError("");
    const res = await saveService({ ...form, name: cleanName } as Partial<Service> & { name: string });
    setBusy(false);
    if (res.ok) onClose();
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
          <input value={form.category || ""} list="jasa-kategori"
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className={inputCls} placeholder="cth. CCTV" />
          <datalist id="jasa-kategori">
            {SERVICE_CATEGORIES.map((c) => <option key={c} value={c} />)}
          </datalist>
        </Field>
        <Field label="Satuan">
          <input value={form.unit || ""} list="jasa-satuan"
            onChange={(e) => setForm({ ...form, unit: e.target.value })}
            className={inputCls} placeholder="cth. kunjungan" />
          <datalist id="jasa-satuan">
            {SERVICE_UNITS.map((u) => <option key={u} value={u} />)}
          </datalist>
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
        <textarea rows={3} value={form.description || ""}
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
