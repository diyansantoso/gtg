"use client";

import { useEffect, useRef, useState } from "react";
import { Package, Plus, Trash2, Wrench } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls } from "./ui";
import { ClientPicker } from "./ClientPicker";
import { InvoicePreview } from "./InvoicePreview";
import { DocumentPreviewPane } from "./DocumentPreviewPane";
import { DocumentItemOrderControls, moveDocumentItem } from "./DocumentItemOrder";
import { DocumentCatalogQuickAdd } from "./DocumentCatalogQuickAdd";
import { useStore } from "../lib/store";
import { DEFAULT_PRODUCT_UNITS, DEFAULT_SERVICE_UNITS, PAYMENT_METHODS, type DocumentSignature, type Product, type Service } from "../lib/types";
import { formatRp, parseNum, splitWarranty } from "../lib/utils";
import { clientCompanyName } from "../lib/client";

export interface InvoiceDraftItem {
  product_id: string | null;
  description: string;
  detail: string | null;
  warranty: string | null;
  qty: number;
  /** Satuan item: mengikuti katalog Produk/Jasa, bisa diubah manual. */
  unit: string;
  unit_price: number;
  /** Modal per unit transaksi ini (internal admin). null = belum diisi. */
  cost_price: number | null;
  item_kind: "produk" | "jasa";
}

export interface InvoiceEditorValues {
  client_id: string | null;
  issue_date: string;
  due_date: string | null;
  discount: number;
  notes: string | null;
  items: InvoiceDraftItem[];
  initialPayment: number;
  paymentMethod: string;
}

export interface InvoiceEditorInitial {
  clientId: string;
  issueDate: string;
  dueDate: string;
  discount: number;
  notes: string;
  items: InvoiceDraftItem[];
  /** Tanda tangan terkunci pada dokumen edit; pratinjau memakai salinan beku. */
  signature?: DocumentSignature | null;
}

/** Item invoice dari katalog jasa: nama + deskripsi (detail kecil di invoice) + harga. */
export function serviceDraft(s: Service): InvoiceDraftItem {
  const split = splitWarranty(s.description, s.warranty);
  return { product_id: null, description: s.name, detail: split.detail, warranty: split.warranty, qty: 1, unit: (s.unit || "").trim() || "paket", unit_price: s.price, cost_price: null, item_kind: "jasa" };
}

export function InvoiceEditor({
  mode,
  initial,
  prefill,
  previewNo,
  paidAmount = 0,
  submitLabel,
  previewNote,
  onSubmit,
}: {
  mode: "create" | "edit";
  initial: InvoiceEditorInitial;
  /** Prefill async untuk invoice baru (dari catatan pekerjaan / katalog jasa), diterapkan sekali. */
  prefill?: { clientId?: string; items: InvoiceDraftItem[] } | null;
  previewNo: number;
  /** Pembayaran yang sudah tercatat (mode edit); tidak diubah oleh editor. */
  paidAmount?: number;
  submitLabel: string;
  previewNote?: string;
  onSubmit: (values: InvoiceEditorValues) => Promise<{ ok: boolean; error?: string }>;
}) {
  const { db, user } = useStore();
  const isAdmin = user?.role === "admin";
  const [clientId, setClientId] = useState(initial.clientId);
  const [issueDate, setIssueDate] = useState(initial.issueDate);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [items, setItems] = useState<InvoiceDraftItem[]>(initial.items);
  const [discount, setDiscount] = useState(initial.discount);
  const [initialPayment, setInitialPayment] = useState(0);
  const [method, setMethod] = useState("Tunai");
  const [notes, setNotes] = useState(initial.notes);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const prefilledRef = useRef(false);

  useEffect(() => {
    if (prefilledRef.current || !prefill) return;
    prefilledRef.current = true;
    if (prefill.clientId !== undefined) setClientId(prefill.clientId);
    setItems(prefill.items);
  }, [prefill]);

  const itemsTotal = items.reduce((s, i) => s + Math.round(i.qty * i.unit_price), 0);
  const profitKnown = items.filter((i) => i.cost_price != null || i.item_kind === "jasa");
  const profitTotal = profitKnown.reduce((s, i) => s + Math.round((i.unit_price - (i.cost_price ?? 0)) * i.qty), 0) - discount;
  const modalBelumDiisi = items.filter((i) => i.item_kind === "produk" && i.cost_price == null).length;
  const total = Math.max(itemsTotal - discount, 0);
  const client = db.clients.find((c) => c.id === clientId);
  // Pilihan satuan item: gabungan master satuan Produk + Jasa yang
  // aktif (tanpa duplikat beda huruf besar/kecil). Master belum ada
  // (SQL master belum dijalankan) -> daftar bawaan seed.
  const unitOptions = (() => {
    const fromMaster = [...(db.productUnits || []), ...(db.serviceUnits || [])]
      .filter((u) => u.is_active).map((u) => u.name.trim()).filter(Boolean);
    const source = fromMaster.length ? fromMaster : [...DEFAULT_PRODUCT_UNITS, ...DEFAULT_SERVICE_UNITS];
    const seen = new Set<string>(); const out: string[] = [];
    for (const name of source) {
      const key = name.toLowerCase();
      if (!seen.has(key)) { seen.add(key); out.push(name); }
    }
    return out;
  })();
  const isEdit = mode === "edit";
  // Stok produk terlacak tidak boleh minus (Tahap B): hitung pemakaian
  // invoice ini vs stok tersedia. Edit: pemakaian item lama kembali
  // dulu. Jasa dan produk tidak terlacak tidak dipaksa stok.
  const stockIssues = (() => {
    const usageOf = (list: InvoiceDraftItem[]) => {
      const usage = new Map<string, number>();
      for (const item of list) {
        if (!item.product_id) continue;
        usage.set(item.product_id, (usage.get(item.product_id) || 0) + Math.round(item.qty));
      }
      return usage;
    };
    const needed = usageOf(items);
    const returned = isEdit ? usageOf(initial.items) : new Map<string, number>();
    const issues: Array<{ name: string; needed: number; available: number; unit: string }> = [];
    for (const [productId, qty] of needed) {
      const product = db.products.find((x) => x.id === productId);
      if (!product || !product.track_stock) continue;
      const available = product.stock + (returned.get(productId) || 0);
      if (qty > available) issues.push({ name: product.name, needed: qty, available, unit: product.unit });
    }
    return issues;
  })();
  const previewPaid = isEdit ? paidAmount : Math.min(initialPayment, total);
  const overpaid = isEdit ? Math.max(paidAmount - total, 0) : 0;
  const previewStatus = previewPaid > 0 && previewPaid >= total ? "lunas" : previewPaid > 0 ? "dp" : "belum_lunas";

  function addProductObject(p: Product) {
    const split = splitWarranty(p.description, p.warranty);
    setItems((prev) => [...prev, { product_id: p.id, description: p.name, detail: split.detail, warranty: split.warranty, qty: 1, unit: (p.unit || "").trim() || "unit", unit_price: p.sell_price, cost_price: p.cost_price ?? null, item_kind: "produk" }]);
  }
  function addProduct(productId: string) {
    const p = db.products.find((x) => x.id === productId);
    if (p) addProductObject(p);
  }
  function addServiceObject(s: Service) {
    setItems((prev) => [...prev, serviceDraft(s)]);
  }
  function addService(serviceId: string) {
    const s = db.services.find((x) => x.id === serviceId);
    if (s) addServiceObject(s);
  }

  async function submit() {
    if (overpaid > 0) {
      const ok = confirm(
        `Total invoice baru ${formatRp(total)} lebih kecil dari jumlah yang sudah dibayar ${formatRp(paidAmount)}. ` +
        `Terjadi kelebihan bayar sebesar ${formatRp(overpaid)}. Pembayaran yang sudah tercatat tidak diubah, sisa akan tampil Rp0 dan status menjadi Lunas. Tetap simpan perubahan?`
      );
      if (!ok) return;
    }
    setBusy(true); setError("");
    const res = await onSubmit({
      client_id: clientId || null,
      issue_date: issueDate,
      due_date: dueDate || null,
      discount,
      notes: notes || null,
      items,
      initialPayment,
      paymentMethod: method,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan invoice.");
  }

  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <Card>
          <CardHeader title="Data Invoice" />
          <CardBody className="space-y-4">
            <ClientPicker value={clientId} onChange={setClientId} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal terbit"><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={inputCls} /></Field>
              <Field label="Jatuh tempo"><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} /></Field>
            </div>
            <Field label="Catatan invoice" optional>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Catatan khusus untuk invoice ini" />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Item Invoice" subtitle="Pilih dari katalog produk / jasa, atau tambah manual. Seret pegangan item atau pakai panah untuk mengubah urutan." />
          <CardBody className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><Package className="h-4 w-4 text-brand" /> Tambah dari Produk</span>
                <select value="" onChange={(e) => { addProduct(e.target.value); e.target.value = ""; }} className={inputCls} aria-label="Tambah dari produk">
                  <option value="">— Pilih produk —</option>
                  {db.products.filter((p) => p.is_active).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} · {formatRp(p.sell_price)}/{p.unit}{p.track_stock ? ` · stok ${p.stock}` : ""}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><Wrench className="h-4 w-4 text-brand" /> Tambah Jasa</span>
                <select value="" onChange={(e) => { addService(e.target.value); e.target.value = ""; }} className={inputCls} aria-label="Tambah jasa">
                  <option value="">— Pilih jasa —</option>
                  {db.services.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name} · {formatRp(s.price)}/{s.unit}</option>)}
                </select>
              </label>
            </div>

            <DocumentCatalogQuickAdd onProductCreated={addProductObject} onServiceCreated={addServiceObject} />

            {items.map((item, idx) => (
              <div key={idx}
                onDragOver={(e) => { if (draggingIdx !== null) { e.preventDefault(); setDragOverIdx(idx); } }}
                onDrop={(e) => { e.preventDefault(); if (draggingIdx !== null) setItems(moveDocumentItem(items, draggingIdx, idx)); setDraggingIdx(null); setDragOverIdx(null); }}
                className={`rounded-2xl border p-3.5 transition sm:p-3 ${dragOverIdx === idx && draggingIdx !== idx ? "border-brand bg-brand/5 ring-2 ring-brand/30" : "border-slate-200 dark:border-slate-700"} ${draggingIdx === idx ? "opacity-60" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <DocumentItemOrderControls number={idx + 1} index={idx} canMoveUp={idx > 0} canMoveDown={idx < items.length - 1}
                    onMove={(dir) => setItems(moveDocumentItem(items, idx, idx + dir))}
                    onDragStart={(e) => { setDraggingIdx(idx); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(idx)); }}
                    onDragEnd={() => { setDraggingIdx(null); setDragOverIdx(null); }} />
                  <span className="text-xs font-semibold text-slate-400">Item {idx + 1} dari {items.length}</span>
                </div>
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Uraian item
                    <input value={item.description} aria-label="Uraian item"
                      onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))}
                      className={`${inputCls} mt-1`} placeholder="cth. Jasa penggantian harddisk CCTV" />
                  </label>
                  <button type="button" aria-label="Hapus item" onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-red-200 dark:border-red-900 px-2.5 py-3 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"><Trash2 className="h-4 w-4" /></button>
                </div>
                <label className="mt-2 block text-xs font-semibold text-slate-500 dark:text-slate-400">Detail (opsional)
                  <textarea rows={6} value={item.detail || ""} aria-label="Detail item (opsional)"
                    onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, detail: e.target.value || null } : x))}
                    className={`${inputCls} mt-1 leading-relaxed`} placeholder="Ruang lingkup pekerjaan, satu baris per poin. Boleh dikosongkan." />
                </label>
                <label className="mt-2 block text-xs font-semibold text-slate-500 dark:text-slate-400">Garansi (opsional)
                  <input value={item.warranty || ""} aria-label="Garansi item (opsional)" list="invoice-warranty"
                    onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, warranty: e.target.value || null } : x))}
                    className={`${inputCls} mt-1`} placeholder="cth. Garansi pengerjaan 7 hari — kosong = tidak bergaransi" />
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,0.65fr)_minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1.1fr)]">
                  <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Qty
                    <input inputMode="decimal" value={item.qty} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, qty: parseNum(e.target.value) } : x))} className={`${inputCls} mt-1`} />
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Satuan
                    <select value={item.unit || "unit"} aria-label="Satuan item"
                      onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x))}
                      className={`${inputCls} mt-1`}>
                      {unitOptions.map((u) => <option key={u} value={u}>{u}</option>)}
                      {item.unit && !unitOptions.some((u) => u.toLowerCase() === item.unit.toLowerCase()) && (
                        <option value={item.unit}>{item.unit} (lama/nonaktif)</option>
                      )}
                    </select>
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Harga (Rp)
                    <input inputMode="numeric" value={item.unit_price} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, unit_price: parseNum(e.target.value) } : x))} className={`${inputCls} mt-1`} />
                  </label>
                  <div className="col-span-2 min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:col-span-1">Subtotal
                    <p className="mt-1 flex min-h-12 items-center truncate rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 text-sm font-extrabold text-navy-700 dark:text-slate-50" title={formatRp(Math.round(item.qty * item.unit_price))}>{formatRp(Math.round(item.qty * item.unit_price))}</p>
                  </div>
                </div>
                {(() => {
                  const product = item.product_id ? db.products.find((x) => x.id === item.product_id) : undefined;
                  if (!product || !product.track_stock) return null;
                  const issue = stockIssues.find((x) => x.name === product.name);
                  return (
                    <p className={`mt-2 text-xs font-semibold ${issue ? "text-red-600 dark:text-red-400" : "text-slate-400 dark:text-slate-500"}`}>
                      Stok terlacak tercatat {product.stock} {product.unit}
                      {issue ? ` — tidak cukup untuk invoice ini (butuh ${issue.needed}, tersedia ${issue.available}).` : " — berkurang otomatis saat invoice disimpan, tercatat di Persediaan."}
                    </p>
                  );
                })()}
                {isAdmin && (
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-dashed border-teal-300/70 bg-teal-50/60 px-3 py-2.5 dark:border-teal-800 dark:bg-teal-950/30 sm:grid-cols-3">
                    <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Jenis item
                      <select value={item.item_kind} aria-label="Jenis item"
                        onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, item_kind: e.target.value as "produk" | "jasa" } : x))}
                        className={`${inputCls} mt-1`}>
                        <option value="produk">Produk</option>
                        <option value="jasa">Jasa</option>
                      </select>
                    </label>
                    <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Modal per {item.unit || "unit"} (Rp) · internal
                      <input inputMode="numeric" value={item.cost_price ?? ""} placeholder={item.item_kind === "jasa" ? "0 (opsional)" : "Harga beli transaksi ini"}
                        aria-label="Modal per unit (internal)"
                        onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, cost_price: e.target.value === "" ? null : parseNum(e.target.value) } : x))}
                        className={`${inputCls} mt-1`} />
                    </label>
                    <div className="col-span-2 min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:col-span-1">Keuntungan item
                      <p className="mt-1 flex min-h-12 items-center rounded-xl bg-white/70 px-3 py-2.5 text-sm font-extrabold text-teal-700 dark:bg-slate-900/60 dark:text-teal-300">
                        {item.cost_price == null && item.item_kind === "produk" ? "Modal belum diisi" : formatRp(Math.round((item.unit_price - (item.cost_price ?? 0)) * item.qty))}
                      </p>
                    </div>
                    <p className="col-span-2 text-[11px] font-medium text-slate-400 dark:text-slate-500 sm:col-span-3">Modal hanya untuk admin, tidak tampil di invoice pelanggan, Print, WhatsApp, atau email. Isi harga beli aktual transaksi ini.</p>
                  </div>
                )}
              </div>
            ))}
            <datalist id="invoice-warranty">
              <option value="Garansi pengerjaan 7 hari" />
              <option value="Garansi distributor 1 tahun" />
              <option value="Garansi toko 30 hari" />
            </datalist>
            <Btn variant="outline" onClick={() => setItems([...items, { product_id: null, description: "", detail: null, warranty: null, qty: 1, unit: "unit", unit_price: 0, cost_price: null, item_kind: "produk" }])}>
              <Plus className="h-4 w-4" /> Item Manual
            </Btn>

            <div className={`grid gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 ${isEdit ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
              <Field label="Diskon (Rp)"><input inputMode="numeric" value={discount || ""} onChange={(e) => setDiscount(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
              {!isEdit && (
                <Field label="Dibayar sekarang / DP (Rp)"><input inputMode="numeric" value={initialPayment || ""} onChange={(e) => setInitialPayment(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
              )}
            </div>
            {!isEdit && (
              <Field label="Metode pembayaran awal">
                <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
                  {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
            )}
            <div className="space-y-1 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-4 py-3 text-sm">
              <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Subtotal</span><b>{formatRp(itemsTotal)}</b></p>
              {discount > 0 && <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Diskon</span><b>-{formatRp(discount)}</b></p>}
              <p className="flex justify-between gap-3 text-base font-extrabold text-navy-700 dark:text-slate-50"><span>Total</span><span className="whitespace-nowrap">{formatRp(total)}</span></p>
              {isAdmin && (
                <p className="flex justify-between gap-3 border-t border-dashed border-teal-300/70 pt-1.5 text-teal-700 dark:text-teal-300">
                  <span>Keuntungan nyata (internal){modalBelumDiisi ? ` · ${modalBelumDiisi} item modal belum diisi` : ""}</span>
                  <b className="whitespace-nowrap">{formatRp(profitTotal)}</b>
                </p>
              )}
              {isEdit ? (
                <>
                  <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Sudah dibayar</span><b>{formatRp(paidAmount)}</b></p>
                  <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Sisa</span><b>{formatRp(Math.max(total - paidAmount, 0))}</b></p>
                </>
              ) : (
                <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Sisa setelah pembayaran awal</span><b>{formatRp(Math.max(total - Math.min(initialPayment, total), 0))}</b></p>
              )}
            </div>
            {overpaid > 0 && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm font-semibold text-amber-800 dark:text-amber-200" role="alert">
                Perhatian: total baru {formatRp(total)} lebih kecil dari yang sudah dibayar {formatRp(paidAmount)} — kelebihan bayar {formatRp(overpaid)}.
                Pembayaran tercatat tidak diubah; setelah disimpan sisa tampil Rp0 dan status menjadi Lunas. Anda akan diminta konfirmasi sebelum menyimpan.
              </p>
            )}
            {stockIssues.length > 0 && (
              <p className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm font-semibold text-red-800 dark:text-red-200" role="alert">
                Stok tidak cukup, invoice belum bisa disimpan:{" "}
                {stockIssues.map((x) => `${x.name} butuh ${x.needed} ${x.unit}, tersedia ${x.available} ${x.unit}`).join("; ")}.
                Kurangi qty, tambah stok di menu Persediaan, atau matikan Lacak Stok produk ini bila memang beli per penjualan.
              </p>
            )}
            <ErrorBox text={error} />
            <div className="glass sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 -mx-2 rounded-3xl border border-slate-200/80 p-2 shadow-lift dark:border-slate-800 dark:shadow-card-dark lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none">
              <div className="mb-1.5 flex items-center justify-between px-2 text-sm lg:hidden">
                <span className="font-semibold text-slate-500 dark:text-slate-400">Total</span>
                <span className="font-extrabold text-navy-700 dark:text-slate-50">{formatRp(total)}</span>
              </div>
              <Btn disabled={busy || items.length === 0 || stockIssues.length > 0} onClick={() => void submit()} className="w-full py-3.5 text-[15px]">
                {busy ? "Menyimpan…" : stockIssues.length > 0 ? "Stok Tidak Cukup — Periksa di Atas" : submitLabel}
              </Btn>
            </div>
          </CardBody>
        </Card>
      </div>

      <DocumentPreviewPane
        header={(
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-navy-700 dark:text-slate-50">Pratinjau Invoice</h2>
          </div>
        )}
        footer={previewNote ? <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-500">{previewNote}</p> : undefined}
      >
        <InvoicePreview paper="A4" settings={db.settings} data={{
          no: previewNo, issueDate, dueDate: dueDate || null, discount,
          status: previewStatus,
          notes: notes || null, clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: initial.signature ? initial.signature.companyName ?? null : clientCompanyName(client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp, signature: initial.signature ?? null,
          items: items.map((i) => ({ ...i, subtotal: Math.round(i.qty * i.unit_price) })),
          total, paid: previewPaid, remaining: Math.max(total - previewPaid, 0),
        }} />
      </DocumentPreviewPane>
    </div>
  );
}
