"use client";

import { useMemo, useState } from "react";
import { Btn, ErrorBox, Field, FormActions, inputCls } from "./ui";
import { useStore } from "../lib/store";
import { PRODUCT_CATEGORIES, type Product } from "../lib/types";
import { parseNum } from "../lib/utils";

export function ProductForm({ initial, onClose, onSaved }: { initial: Partial<Product>; onClose: () => void; onSaved?: (product: Product) => void }) {
  const { db, saveProduct, productMasterError } = useStore();
  const [form, setForm] = useState<Partial<Product>>({ category: "Sparepart", unit: "pcs", track_stock: true, is_active: true, ...initial });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Master kategori/satuan dari database (dikelola admin di halaman
  // Produk). Sebelum SQL master dijalankan, form memakai daftar
  // bawaan lama agar simpan produk tidak rusak.
  const masterReady = !productMasterError;
  const categorySuggestions = useMemo(() => {
    const existing = Array.from(new Set(db.products.map((p) => p.category.trim()).filter(Boolean)));
    const custom = existing
      .filter((c) => !PRODUCT_CATEGORIES.some((d) => d.toLowerCase() === c.toLowerCase()))
      .sort((a, b) => a.localeCompare(b, "id"));
    return [...PRODUCT_CATEGORIES, ...custom];
  }, [db.products]);
  const activeCategories = useMemo(
    () => (db.productCategories || []).filter((c) => c.is_active).map((c) => c.name),
    [db.productCategories]);
  const activeUnits = useMemo(
    () => (db.productUnits || []).filter((u) => u.is_active).map((u) => u.name),
    [db.productUnits]);
  // Nilai lama produk tetap tampil walau master-nya sudah
  // dinonaktifkan/dihapus, agar data lama tidak rusak saat diedit.
  const withCurrent = (options: string[], current: string) =>
    current && !options.some((o) => o.toLowerCase() === current.toLowerCase())
      ? [...options, current] : options;
  const categoryOptions = withCurrent(activeCategories, (form.category || "").trim());
  const unitOptions = withCurrent(activeUnits, (form.unit || "pcs").trim());
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name) return;
    setBusy(true); setError("");
    const category = (form.category || "").trim() || "Lainnya";
    const unit = (form.unit || "pcs").trim() || "pcs";
    const res = await saveProduct({ ...form, category, unit } as Partial<Product> & { name: string });
    setBusy(false);
    if (res.ok) {
      onSaved?.({
        id: res.id || form.id || "", name: (form.name || "").trim(), sku: form.sku ?? null, category,
        sell_price: form.sell_price ?? 0, cost_price: form.cost_price ?? null, unit,
        track_stock: Boolean(form.track_stock), stock: form.stock ?? 0, min_stock: form.min_stock ?? 0,
        description: form.description ?? null, warranty: form.warranty ?? null,
        is_active: form.is_active ?? true, created_at: form.created_at || new Date().toISOString(),
      });
      onClose();
    }
    else setError(res.error || "Gagal menyimpan.");
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Nama produk"><input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kode / SKU" optional><input value={form.sku || ""} onChange={(e) => setForm({ ...form, sku: e.target.value || null })} className={inputCls} /></Field>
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
              <input value={form.category || ""} list="produk-kategori"
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls} placeholder="cth. CCTV" />
              <datalist id="produk-kategori">
                {categorySuggestions.map((c) => <option key={c} value={c} />)}
              </datalist>
              <span className="mt-1 block text-xs font-normal text-slate-400 dark:text-slate-500">Pilih saran atau ketik kategori baru.</span>
            </>
          )}
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Harga jual (Rp)"><input inputMode="numeric" value={form.sell_price ?? ""} onChange={(e) => setForm({ ...form, sell_price: parseNum(e.target.value) })} className={inputCls} /></Field>
        <Field label="Harga modal (Rp)" optional><input inputMode="numeric" value={form.cost_price ?? ""} onChange={(e) => setForm({ ...form, cost_price: e.target.value === "" ? null : parseNum(e.target.value) })} className={inputCls} /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Satuan">
          {masterReady ? (
            <select value={form.unit || "pcs"} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls}>
              {unitOptions.map((u) => (
                <option key={u} value={u}>{u}{activeUnits.includes(u) ? "" : " (lama/nonaktif)"}</option>
              ))}
            </select>
          ) : (
            <input value={form.unit || "pcs"} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls} />
          )}
        </Field>
        <Field label="Status">
          <select value={form.is_active === false ? "nonaktif" : "aktif"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "aktif" })} className={inputCls}>
            <option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
          </select>
        </Field>
      </div>
      <label className="flex min-h-12 items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/70 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
        Lacak stok
        <input type="checkbox" checked={Boolean(form.track_stock)} onChange={(e) => setForm({ ...form, track_stock: e.target.checked })} className="h-5 w-5" />
      </label>
      {form.track_stock && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Stok saat ini"><input inputMode="numeric" value={form.stock ?? ""} onChange={(e) => setForm({ ...form, stock: parseNum(e.target.value) })} className={inputCls} /></Field>
          <Field label="Stok minimum"><input inputMode="numeric" value={form.min_stock ?? ""} onChange={(e) => setForm({ ...form, min_stock: parseNum(e.target.value) })} className={inputCls} /></Field>
        </div>
      )}
      <Field label="Deskripsi / detail (spesifikasi)" optional>
        <textarea rows={8} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value || null })} className={inputCls} />
      </Field>
      <Field label="Garansi" optional>
        <input value={form.warranty || ""} onChange={(e) => setForm({ ...form, warranty: e.target.value || null })} className={inputCls}
          placeholder="cth. Garansi distributor 1 tahun — kosong = tidak bergaransi" />
      </Field>
      <ErrorBox text={error} />
      <FormActions>
        <Btn type="submit" variant="navy" disabled={busy} className="flex-1">{busy ? "Menyimpan…" : "Simpan Produk"}</Btn>
        <Btn variant="outline" onClick={onClose}>Batal</Btn>
      </FormActions>
    </form>
  );
}

