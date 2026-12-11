"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Package, Plus, Trash2, Wrench } from "lucide-react";
import { Shell } from "../../../components/Shell";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls, PageTitle } from "../../../components/ui";
import { ClientPicker } from "../../../components/ClientPicker";
import { InvoicePreview, PaperToggle } from "../../../components/InvoicePreview";
import { useStore } from "../../../lib/store";
import { PAYMENT_METHODS, type Paper, type Service } from "../../../lib/types";
import { addDaysISO, formatRp, parseNum, todayISO } from "../../../lib/utils";

interface DraftItem { product_id: string | null; description: string; detail: string | null; qty: number; unit_price: number; }

/** Item nota dari katalog jasa: nama + deskripsi (detail kecil di nota) + harga. */
function serviceDraft(s: Service): DraftItem {
  const parts = [s.description?.trim() || null, s.unit && s.unit !== "paket" ? `Harga per ${s.unit}` : null].filter(Boolean);
  return { product_id: null, description: s.name, detail: parts.length ? parts.join(" · ") : null, qty: 1, unit_price: s.price };
}

function NotaBaruInner() {
  const { db, createInvoice } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const workId = params.get("work");
  const serviceId = params.get("service");
  const [clientId, setClientId] = useState("");
  const [issueDate, setIssueDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(addDaysISO(todayISO(), 7));
  const [items, setItems] = useState<DraftItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [initialPayment, setInitialPayment] = useState(0);
  const [method, setMethod] = useState("Tunai");
  const [notes, setNotes] = useState("");
  const [paper, setPaper] = useState<Paper>("A5");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    if (db.settings.default_paper === "A4" || db.settings.default_paper === "A5") setPaper(db.settings.default_paper);
    const saved = localStorage.getItem("gtg-kerja-paper");
    if (saved === "A4" || saved === "A5") setPaper(saved);
  }, [db.settings.default_paper]);

  useEffect(() => {
    if (prefilled || !workId) return;
    const w = db.work.find((x) => x.id === workId);
    if (!w) return;
    setPrefilled(true);
    setClientId(w.client_id || "");
    const draft: DraftItem[] = [{ product_id: null, description: w.description, detail: w.device, qty: 1, unit_price: w.service_fee }];
    if (w.parts_cost > 0) draft.push({ product_id: null, description: "Sparepart / bahan", detail: null, qty: 1, unit_price: w.parts_cost });
    setItems(draft);
  }, [db.work, workId, prefilled]);

  useEffect(() => {
    if (prefilled || !serviceId) return;
    const s = db.services.find((x) => x.id === serviceId);
    if (!s) return;
    setPrefilled(true);
    setItems([serviceDraft(s)]);
  }, [db.services, serviceId, prefilled]);

  const itemsTotal = items.reduce((s, i) => s + Math.round(i.qty * i.unit_price), 0);
  const total = Math.max(itemsTotal - discount, 0);
  const client = db.clients.find((c) => c.id === clientId);
  const nextNo = useMemo(() => Math.max(90, ...db.invoices.map((i) => i.no)) + 1, [db.invoices]);

  function addProduct(productId: string) {
    const p = db.products.find((x) => x.id === productId);
    if (!p) return;
    setItems((prev) => [...prev, { product_id: p.id, description: p.name, detail: p.description, qty: 1, unit_price: p.sell_price }]);
  }
  function addService(serviceId: string) {
    const s = db.services.find((x) => x.id === serviceId);
    if (!s) return;
    setItems((prev) => [...prev, serviceDraft(s)]);
  }

  async function submit() {
    setBusy(true); setError("");
    const res = await createInvoice({
      client_id: clientId || null, work_record_id: workId, issue_date: issueDate,
      due_date: dueDate || null, discount, notes: notes || null, items,
      initialPayment, paymentMethod: method,
    });
    setBusy(false);
    if (res.ok && res.id) router.push(`/nota/detail/${res.id}`);
    else setError(res.error || "Gagal membuat nota.");
  }

  return (
    <Shell>
      <PageTitle title="Buat Nota" subtitle={workId ? "Data terisi dari catatan pekerjaan — periksa lalu simpan." : serviceId ? "Item terisi dari katalog jasa — pilih pelanggan lalu simpan." : "Isi pelanggan dan item, lalu simpan untuk mendapatkan tautan berbagi."} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Data Nota" />
            <CardBody className="space-y-4">
              <ClientPicker value={clientId} onChange={setClientId} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tanggal terbit"><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Jatuh tempo"><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Catatan nota (opsional)">
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Catatan khusus untuk nota ini" />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Item Nota" subtitle="Pilih dari katalog produk / jasa, atau tambah manual." />
            <CardBody className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Package className="h-4 w-4 text-brand" /> Tambah dari Produk</span>
                  <select value="" onChange={(e) => { addProduct(e.target.value); e.target.value = ""; }} className={inputCls} aria-label="Tambah dari produk">
                    <option value="">— Pilih produk —</option>
                    {db.products.filter((p) => p.is_active).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} · {formatRp(p.sell_price)}{p.track_stock ? ` · stok ${p.stock}` : ""}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Wrench className="h-4 w-4 text-brand" /> Tambah Jasa</span>
                  <select value="" onChange={(e) => { addService(e.target.value); e.target.value = ""; }} className={inputCls} aria-label="Tambah jasa">
                    <option value="">— Pilih jasa —</option>
                    {db.services.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name} · {formatRp(s.price)}/{s.unit}</option>)}
                  </select>
                </label>
              </div>

              {items.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex gap-2">
                    <input value={item.description} aria-label="Deskripsi item"
                      onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))}
                      className={inputCls} placeholder="Deskripsi item" />
                    <button type="button" aria-label="Hapus item" onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="shrink-0 rounded-lg border border-red-200 px-2.5 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <input value={item.detail || ""} aria-label="Detail item"
                    onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, detail: e.target.value || null } : x))}
                    className={`${inputCls} mt-2`} placeholder="Detail (spesifikasi/garansi, opsional)" />
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <label className="text-xs font-semibold text-slate-500">Qty
                      <input inputMode="decimal" value={item.qty} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, qty: parseNum(e.target.value) } : x))} className={`${inputCls} mt-1`} />
                    </label>
                    <label className="text-xs font-semibold text-slate-500">Harga (Rp)
                      <input inputMode="numeric" value={item.unit_price} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, unit_price: parseNum(e.target.value) } : x))} className={`${inputCls} mt-1`} />
                    </label>
                    <div className="text-xs font-semibold text-slate-500">Subtotal
                      <p className="mt-1 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-extrabold text-navy-700">{formatRp(Math.round(item.qty * item.unit_price))}</p>
                    </div>
                  </div>
                </div>
              ))}
              <Btn variant="outline" onClick={() => setItems([...items, { product_id: null, description: "", detail: null, qty: 1, unit_price: 0 }])}>
                <Plus className="h-4 w-4" /> Item Manual
              </Btn>

              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                <Field label="Diskon (Rp)"><input inputMode="numeric" value={discount || ""} onChange={(e) => setDiscount(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
                <Field label="Dibayar sekarang / DP (Rp)"><input inputMode="numeric" value={initialPayment || ""} onChange={(e) => setInitialPayment(parseNum(e.target.value))} className={inputCls} placeholder="0" /></Field>
              </div>
              <Field label="Metode pembayaran awal">
                <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
                  {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <div className="space-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <p className="flex justify-between"><span className="text-slate-500">Subtotal</span><b>{formatRp(itemsTotal)}</b></p>
                <p className="flex justify-between text-base font-extrabold text-navy-700"><span>Total</span><span>{formatRp(total)}</span></p>
                <p className="flex justify-between"><span className="text-slate-500">Sisa setelah pembayaran awal</span><b>{formatRp(Math.max(total - Math.min(initialPayment, total), 0))}</b></p>
              </div>
              <ErrorBox text={error} />
              <Btn variant="navy" disabled={busy || items.length === 0} onClick={() => void submit()} className="w-full py-3.5">
                {busy ? "Menyimpan…" : "Simpan Nota"}
              </Btn>
            </CardBody>
          </Card>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-extrabold text-navy-700">Pratinjau Nota</h2>
            <PaperToggle paper={paper} setPaper={(p) => { setPaper(p); localStorage.setItem("gtg-kerja-paper", p); }} />
          </div>
          <InvoicePreview paper={paper} settings={db.settings} data={{
            no: nextNo, issueDate, dueDate: dueDate || null, discount,
            status: total > 0 && initialPayment >= total ? "lunas" : initialPayment > 0 ? "dp" : "belum_lunas",
            notes: notes || null, clientName: client?.name || "-", clientAddress: client?.address, clientWhatsapp: client?.whatsapp,
            items: items.map((i) => ({ ...i, subtotal: Math.round(i.qty * i.unit_price) })),
            total, paid: Math.min(initialPayment, total), remaining: Math.max(total - Math.min(initialPayment, total), 0),
          }} />
          <p className="mt-2 text-center text-xs text-slate-400">Nomor nota final ditentukan saat disimpan.</p>
        </div>
      </div>
    </Shell>
  );
}

export default function NotaBaruPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500">Memuat…</div>}><NotaBaruInner /></Suspense>;
}
