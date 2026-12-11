"use client";

import { useState } from "react";
import { Btn, ErrorBox, Field, inputCls } from "./ui";
import { useStore } from "../lib/store";
import { PRODUCT_CATEGORIES, type Product } from "../lib/types";
import { parseNum } from "../lib/utils";

export function ProductForm({ initial, onClose }: { initial: Partial<Product>; onClose: () => void }) {
  const { saveProduct } = useStore();
  const [form, setForm] = useState<Partial<Product>>({ category: "Sparepart", unit: "pcs", track_stock: true, is_active: true, ...initial });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name) return;
    setBusy(true); setError("");
    const res = await saveProduct(form as Partial<Product> & { name: string });
    setBusy(false);
    if (res.ok) onClose();
    else setError(res.error || "Gagal menyimpan.");
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Nama produk"><input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kode / SKU"><input value={form.sku || ""} onChange={(e) => setForm({ ...form, sku: e.target.value || null })} className={inputCls} /></Field>
        <Field label="Kategori">
          <select value={form.category || "Sparepart"} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
            {PRODUCT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Harga jual (Rp)"><input inputMode="numeric" value={form.sell_price ?? ""} onChange={(e) => setForm({ ...form, sell_price: parseNum(e.target.value) })} className={inputCls} /></Field>
        <Field label="Harga modal (Rp, opsional)"><input inputMode="numeric" value={form.cost_price ?? ""} onChange={(e) => setForm({ ...form, cost_price: e.target.value === "" ? null : parseNum(e.target.value) })} className={inputCls} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Satuan"><input value={form.unit || "pcs"} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls} /></Field>
        <Field label="Status">
          <select value={form.is_active === false ? "nonaktif" : "aktif"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "aktif" })} className={inputCls}>
            <option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
          </select>
        </Field>
      </div>
      <label className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
        Lacak stok
        <input type="checkbox" checked={Boolean(form.track_stock)} onChange={(e) => setForm({ ...form, track_stock: e.target.checked })} className="h-5 w-5" />
      </label>
      {form.track_stock && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Stok saat ini"><input inputMode="numeric" value={form.stock ?? ""} onChange={(e) => setForm({ ...form, stock: parseNum(e.target.value) })} className={inputCls} /></Field>
          <Field label="Stok minimum"><input inputMode="numeric" value={form.min_stock ?? ""} onChange={(e) => setForm({ ...form, min_stock: parseNum(e.target.value) })} className={inputCls} /></Field>
        </div>
      )}
      <Field label="Deskripsi / detail (spesifikasi, garansi)">
        <textarea rows={3} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value || null })} className={inputCls} />
      </Field>
      <ErrorBox text={error} />
      <div className="flex gap-2">
        <Btn type="submit" variant="navy" disabled={busy} className="flex-1 py-3">{busy ? "Menyimpan…" : "Simpan Produk"}</Btn>
        <Btn variant="outline" onClick={onClose}>Batal</Btn>
      </div>
    </form>
  );
}

