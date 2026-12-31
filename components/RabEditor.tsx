"use client";

import { useState } from "react";
import { Package, Plus, Trash2, Wrench } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls } from "./ui";
import { ClientPicker } from "./ClientPicker";
import { RabPreview, rabViewTotals, type RabViewItem } from "./RabPreview";
import { DocumentPreviewPane } from "./DocumentPreviewPane";
import { DocumentItemOrderControls, moveDocumentItem } from "./DocumentItemOrder";
import { DocumentCatalogQuickAdd } from "./DocumentCatalogQuickAdd";
import { useStore } from "../lib/store";
import { RAB_GROUP_OPTIONS, RAB_STATUS_OPTIONS, RAB_UNITS, type DocumentSignature, type Product, type RabGroup, type RabStatus, type Service } from "../lib/types";
import { formatRp, parseNum, splitWarranty } from "../lib/utils";
import { clientCompanyName } from "../lib/client";

export interface RabDraftItem {
  product_id: string | null;
  group_name: RabGroup;
  description: string;
  detail: string | null;
  warranty: string | null;
  volume: number;
  unit: string;
  unit_price: number;
}

export interface RabEditorValues {
  client_id: string | null;
  title: string;
  issue_date: string;
  valid_until: string | null;
  discount: number;
  tax_percent: number;
  dp_amount: number;
  status: RabStatus;
  notes: string | null;
  items: RabDraftItem[];
}

export interface RabEditorInitial {
  clientId: string;
  title: string;
  issueDate: string;
  validUntil: string;
  discount: number;
  taxPercent: number;
  dpAmount: number;
  status: RabStatus;
  notes: string;
  items: RabDraftItem[];
  signature?: DocumentSignature | null;
}

export function RabEditor({
  initial, previewNo, submitLabel, onSubmit,
}: {
  initial: RabEditorInitial;
  previewNo: number;
  submitLabel: string;
  onSubmit: (values: RabEditorValues) => Promise<{ ok: boolean; error?: string }>;
}) {
  const { db } = useStore();
  const [clientId, setClientId] = useState(initial.clientId);
  const [title, setTitle] = useState(initial.title);
  const [issueDate, setIssueDate] = useState(initial.issueDate);
  const [validUntil, setValidUntil] = useState(initial.validUntil);
  const [items, setItems] = useState<RabDraftItem[]>(initial.items);
  const [discount, setDiscount] = useState(initial.discount);
  const [taxPercent, setTaxPercent] = useState(initial.taxPercent);
  const [dpAmount, setDpAmount] = useState(initial.dpAmount);
  const [status, setStatus] = useState<RabStatus>(initial.status);
  const [notes, setNotes] = useState(initial.notes);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const client = db.clients.find((c) => c.id === clientId);
  const viewItems: RabViewItem[] = items.map((i) => ({ ...i, subtotal: Math.round(i.volume * i.unit_price) }));
  const totals = rabViewTotals({
    no: previewNo, title: title || "Penawaran", issueDate, validUntil: validUntil || null,
    discount, taxPercent, dpAmount, notes: notes || null,
    clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: initial.signature ? initial.signature.companyName ?? null : clientCompanyName(client), items: viewItems,
  });

  const patchItem = (idx: number, patch: Partial<RabDraftItem>) =>
    setItems(items.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  // Dokumen RAB tampil berkelompok Perangkat -> Jasa -> Lain-lain,
  // jadi urutan digeser di dalam kelompok yang sama. Nomor editor
  // mengikuti nomor dokumen: kelompok sebelumnya + posisi kelompok.
  const GROUP_ORDER: RabGroup[] = ["perangkat", "jasa", "lain"];
  const documentNumber = (idx: number) => {
    const group = items[idx]?.group_name;
    const before = GROUP_ORDER.slice(0, GROUP_ORDER.indexOf(group))
      .reduce((sum, g) => sum + items.filter((i) => i.group_name === g).length, 0);
    return before + items.slice(0, idx + 1).filter((i) => i.group_name === group).length;
  };
  const sameGroupTarget = (idx: number, direction: -1 | 1) => {
    for (let i = idx + direction; i >= 0 && i < items.length; i += direction) {
      if (items[i].group_name === items[idx].group_name) return i;
    }
    return -1;
  };
  const moveWithinGroup = (idx: number, direction: -1 | 1) => {
    const target = sameGroupTarget(idx, direction);
    if (target !== -1) setItems(moveDocumentItem(items, idx, target));
  };

  // Item yang belum diisi sama sekali (baris awal form / baris tambahan yang
  // dibiarkan kosong) bukan item sungguhan: abaikan saat simpan.
  const isBlankItem = (i: RabDraftItem) =>
    !i.description.trim() && !(i.detail || "").trim() && !(i.warranty || "").trim() && !i.product_id && i.unit_price === 0;

  function appendOrFill(item: RabDraftItem) {
    setItems((prev) => {
      const blankIdx = prev.findIndex((x) => x.group_name === item.group_name && isBlankItem(x));
      if (blankIdx === -1) return [...prev, item];
      return prev.map((x, i) => (i === blankIdx ? item : x));
    });
  }
  function addProductObject(p: Product) {
    const split = splitWarranty(p.description, p.warranty);
    appendOrFill({
      product_id: p.id, group_name: "perangkat", description: p.name, detail: split.detail, warranty: split.warranty,
      volume: 1, unit: p.unit || "unit", unit_price: p.sell_price,
    });
  }
  function addProduct(productId: string) {
    const p = db.products.find((x) => x.id === productId);
    if (p) addProductObject(p);
  }
  function addServiceObject(s: Service) {
    const split = splitWarranty(s.description, s.warranty);
    appendOrFill({
      product_id: null, group_name: "jasa", description: s.name, detail: split.detail, warranty: split.warranty,
      volume: 1, unit: s.unit || "paket", unit_price: s.price,
    });
  }
  function addService(serviceId: string) {
    const s = db.services.find((x) => x.id === serviceId);
    if (s) addServiceObject(s);
  }

  async function submit() {
    const cleaned = items.filter((i) => !isBlankItem(i));
    const groupLabel = (g: RabGroup) => RAB_GROUP_OPTIONS.find((o) => o.value === g)?.label || g;
    const partialIdx = cleaned.findIndex((i) => !i.description.trim());
    if (partialIdx !== -1) {
      setError(`Item ${groupLabel(cleaned[partialIdx].group_name)} ke-${partialIdx + 1} belum punya uraian. Isi uraiannya atau hapus item itu.`);
      return;
    }
    if (cleaned.length === 0) {
      setError("RAB harus punya minimal satu item. Isi uraian item perangkat atau jasa dulu.");
      return;
    }
    setItems(cleaned);
    setBusy(true); setError("");
    const res = await onSubmit({
      client_id: clientId || null, title, issue_date: issueDate,
      valid_until: validUntil || null, discount, tax_percent: taxPercent,
      dp_amount: dpAmount, status, notes: notes || null, items: cleaned,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan RAB.");
  }

  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <Card>
          <CardHeader title="Data RAB" subtitle="Penawaran harga untuk pelanggan, bukan tagihan." />
          <CardBody className="space-y-4">
            <ClientPicker value={clientId} onChange={setClientId} />
            <Field label="Perihal / judul pekerjaan">
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls}
                placeholder="cth. Penggantian harddisk 500GB" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal"><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={inputCls} /></Field>
              <Field label="Masa berlaku s.d."><input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className={inputCls} /></Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Status (internal)">
                <select value={status} onChange={(e) => setStatus(e.target.value as RabStatus)} className={inputCls}>
                  {RAB_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="Catatan" optional>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Catatan khusus RAB ini" />
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Item RAB" subtitle="Kelompok Perangkat / Jasa / Lain-lain. Seret pegangan item atau pakai panah untuk mengubah urutan di dalam kelompok." />
          <CardBody className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><Package className="h-4 w-4 text-brand" /> Tambah dari Produk</span>
                <select value="" onChange={(e) => { addProduct(e.target.value); e.target.value = ""; }} className={inputCls} aria-label="Tambah dari produk">
                  <option value="">— Pilih produk —</option>
                  {db.products.filter((p) => p.is_active).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} · {formatRp(p.sell_price)}</option>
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
                onDragOver={(e) => { if (draggingIdx !== null && items[draggingIdx]?.group_name === item.group_name) { e.preventDefault(); setDragOverIdx(idx); } }}
                onDrop={(e) => { e.preventDefault(); if (draggingIdx !== null && items[draggingIdx]?.group_name === item.group_name) setItems(moveDocumentItem(items, draggingIdx, idx)); setDraggingIdx(null); setDragOverIdx(null); }}
                className={`rounded-2xl border p-3.5 transition sm:p-3 ${dragOverIdx === idx && draggingIdx !== idx ? "border-brand bg-brand/5 ring-2 ring-brand/30" : "border-slate-200 dark:border-slate-700"} ${draggingIdx === idx ? "opacity-60" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <DocumentItemOrderControls number={documentNumber(idx)} index={idx}
                    canMoveUp={sameGroupTarget(idx, -1) !== -1} canMoveDown={sameGroupTarget(idx, 1) !== -1}
                    onMove={(dir) => moveWithinGroup(idx, dir)}
                    onDragStart={(e) => { setDraggingIdx(idx); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(idx)); }}
                    onDragEnd={() => { setDraggingIdx(null); setDragOverIdx(null); }} />
                  <span className="text-xs font-semibold text-slate-400">Urutan di kelompok {RAB_GROUP_OPTIONS.find((o) => o.value === item.group_name)?.label}</span>
                </div>
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs font-semibold sm:w-40 sm:flex-none text-slate-500 dark:text-slate-400">Kelompok
                    <select value={item.group_name} aria-label="Kelompok item"
                      onChange={(e) => patchItem(idx, { group_name: e.target.value as RabGroup })}
                      className={`${inputCls} mt-1`}>
                      {RAB_GROUP_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                  <button type="button" aria-label="Hapus item" onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    className="ml-auto shrink-0 rounded-lg border border-red-200 dark:border-red-900 px-2.5 py-3 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"><Trash2 className="h-4 w-4" /></button>
                </div>
                <label className="mt-2 block text-xs font-semibold text-slate-500 dark:text-slate-400">Uraian item
                  <input value={item.description} aria-label="Uraian item"
                    onChange={(e) => patchItem(idx, { description: e.target.value })}
                    className={`${inputCls} mt-1`} placeholder="cth. Harddisk CCTV 500GB" />
                </label>
                <label className="mt-2 block text-xs font-semibold text-slate-500 dark:text-slate-400">Detail (opsional)
                  <textarea rows={6} value={item.detail || ""} aria-label="Detail item (opsional)"
                    onChange={(e) => patchItem(idx, { detail: e.target.value || null })}
                    className={`${inputCls} mt-1 leading-relaxed`} placeholder="Ruang lingkup pekerjaan, satu baris per poin. Boleh dikosongkan." />
                </label>
                <label className="mt-2 block text-xs font-semibold text-slate-500 dark:text-slate-400">Garansi (opsional)
                  <input value={item.warranty || ""} aria-label="Garansi item (opsional)" list="rab-warranty"
                    onChange={(e) => patchItem(idx, { warranty: e.target.value || null })}
                    className={`${inputCls} mt-1`} placeholder="cth. Garansi pengerjaan 7 hari — kosong = tidak bergaransi" />
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,1.15fr)_minmax(0,1.15fr)]">
                  <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Volume
                    <input inputMode="decimal" value={item.volume} onChange={(e) => patchItem(idx, { volume: parseNum(e.target.value) })} className={`${inputCls} mt-1`} />
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Satuan
                    <input list="rab-units" value={item.unit} onChange={(e) => patchItem(idx, { unit: e.target.value })} className={`${inputCls} mt-1`} />
                  </label>
                  <label className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Harga (Rp)
                    <input inputMode="numeric" value={item.unit_price} onChange={(e) => patchItem(idx, { unit_price: parseNum(e.target.value) })} className={`${inputCls} mt-1`} />
                  </label>
                  <div className="min-w-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Jumlah
                    <p className="mt-1 flex min-h-12 items-center truncate rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 text-sm font-extrabold text-navy-700 dark:text-slate-50">
                      {formatRp(Math.round(item.volume * item.unit_price))}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            <datalist id="rab-warranty">
              <option value="Garansi pengerjaan 7 hari" />
              <option value="Garansi distributor 1 tahun" />
              <option value="Garansi toko 30 hari" />
            </datalist>
            <datalist id="rab-units">
              {RAB_UNITS.map((u) => <option key={u} value={u} />)}
            </datalist>
            <div className="flex flex-wrap gap-2">
              {RAB_GROUP_OPTIONS.map((o) => (
                <Btn key={o.value} variant="outline" onClick={() => setItems([...items, {
                  product_id: null, group_name: o.value, description: "", detail: null, warranty: null,
                  volume: 1, unit: o.value === "jasa" ? "paket" : "unit", unit_price: 0,
                }])}>
                  <Plus className="h-4 w-4" /> Item {o.label}
                </Btn>
              ))}
            </div>

            <div className="grid gap-3 border-t sm:grid-cols-3 border-slate-100 dark:border-slate-800 pt-4">
              <Field label="Diskon (Rp)"><input inputMode="numeric" value={discount || ""} onChange={(e) => setDiscount(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
              <Field label="PPN (%)"><input inputMode="decimal" value={taxPercent || ""} onChange={(e) => setTaxPercent(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
              <Field label="DP (Rp)"><input inputMode="numeric" value={dpAmount || ""} onChange={(e) => setDpAmount(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
            </div>
            <div className="space-y-1 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-4 py-3 text-sm">
              <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Subtotal</span><b>{formatRp(totals.subtotal)}</b></p>
              {discount > 0 && <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Diskon</span><b>-{formatRp(discount)}</b></p>}
              {totals.tax > 0 && <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">PPN {taxPercent}%</span><b>{formatRp(totals.tax)}</b></p>}
              <p className="flex justify-between gap-3 text-base font-extrabold text-navy-700 dark:text-slate-50"><span>Total</span><span className="whitespace-nowrap">{formatRp(totals.total)}</span></p>
              {totals.dp > 0 && (
                <>
                  <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">DP</span><b>{formatRp(totals.dp)}</b></p>
                  <p className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Sisa pembayaran</span><b>{formatRp(totals.remaining)}</b></p>
                </>
              )}
            </div>
            <ErrorBox text={error} />
            <div className="glass sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 -mx-2 rounded-3xl border border-slate-200/80 p-2 shadow-lift dark:border-slate-800 dark:shadow-card-dark lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none">
              <div className="mb-1.5 flex items-center justify-between px-2 text-sm lg:hidden">
                <span className="font-semibold text-slate-500 dark:text-slate-400">Total</span>
                <span className="font-extrabold text-navy-700 dark:text-slate-50">{formatRp(totals.total)}</span>
              </div>
              <Btn disabled={busy || items.length === 0} onClick={() => void submit()} className="w-full py-3.5 text-[15px]">
                {busy ? "Menyimpan…" : submitLabel}
              </Btn>
            </div>
          </CardBody>
        </Card>
      </div>

      <DocumentPreviewPane
        header={(
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold text-navy-700 dark:text-slate-50">Pratinjau RAB A4</h2>
            <span className="text-xs font-semibold text-slate-400">210 × 297 mm</span>
          </div>
        )}
      >
        <RabPreview settings={db.settings} data={{
          no: previewNo, title: title || "Penawaran", issueDate, validUntil: validUntil || null,
          discount, taxPercent, dpAmount, notes: notes || null,
          clientName: client?.name || "-", clientSalutation: client?.salutation, clientCompanyName: initial.signature ? initial.signature.companyName ?? null : clientCompanyName(client), clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
          signature: initial.signature ?? null, items: viewItems,
        }} />
      </DocumentPreviewPane>
    </div>
  );
}
