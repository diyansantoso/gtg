"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { Btn, Card, PageTitle } from "../../../components/ui";
import { InvoiceEditor, serviceDraft, type InvoiceDraftItem } from "../../../components/InvoiceEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, invoiceNoLabel, todayISO } from "../../../lib/utils";
import { linkedInvoiceForWork } from "../../../lib/durasi-tahap";
import { hasilInvoiceDetail } from "../../../lib/hasil-pemeriksaan";
import { invoiceSnapshotText, problemsForWork } from "../../../lib/catatan-masalah";

function NotaBaruInner() {
  const { db, createInvoice } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const workId = params.get("work");
  const serviceId = params.get("service");

  const prefill = useMemo(() => {
    if (workId) {
      const w = db.work.find((x) => x.id === workId);
      if (!w) return null;
      // Harga tidak diambil dari biaya manual kartu pekerjaan. Urutan:
      // 1) item RAB terhubung (harga disepakati, asal katalog),
      // 2) jasa katalog yang namanya cocok dengan deskripsi pekerjaan,
      // 3) kosong: pengguna memilih item Produk & Jasa di editor.
      // Komplain garansi berlaku: invoice Rp0 layanan garansi.
      // Luar garansi/perlu cek: item tambahan dipilih dari katalog.
      if (w.origin_work_id && w.warranty_status === "berlaku") {
        const origin = db.work.find((x) => x.id === w.origin_work_id);
        return { clientId: w.client_id || "", items: [{
          product_id: null,
          description: `Layanan Garansi — ${origin?.description || w.description}`,
          detail: w.complaint ? `Keluhan: ${w.complaint}` : null,
          warranty: w.warranty_until ? `Garansi berlaku sampai ${w.warranty_until}` : "Garansi berlaku",
          qty: 1, unit: "kali", unit_price: 0, cost_price: 0, item_kind: "jasa" as const,
        }] };
      }
      const rab = w.rab_id ? db.rabs.find((r) => r.id === w.rab_id)
        : db.rabs.find((r) => r.work_record_id === w.id);
      const rabItems = rab ? db.rabItems.filter((i) => i.rab_id === rab.id) : [];
      if (rabItems.length > 0) {
        const items: InvoiceDraftItem[] = rabItems.map((i) => {
          const product = i.product_id ? db.products.find((x) => x.id === i.product_id) : undefined;
          return {
            product_id: i.product_id, description: i.description,
            detail: i.detail, warranty: i.warranty || null,
            qty: i.volume, unit: (i.unit || "").trim() || "unit",
            unit_price: i.unit_price,
            cost_price: product ? product.cost_price ?? null : null,
            item_kind: i.group_name === "jasa" ? "jasa" : "produk",
          };
        });
        return { clientId: w.client_id || rab?.client_id || "", items };
      }
      const desc = w.description.toLowerCase();
      const service = db.services.filter((x) => x.is_active).find((x) => {
        const name = x.name.trim().toLowerCase();
        return name.length >= 4 && (desc.includes(name) || name.includes(desc));
      });
      if (service) {
        const item = serviceDraft(service);
        return { clientId: w.client_id || "", items: [{ ...item, detail: w.device || item.detail }] };
      }
      return { clientId: w.client_id || "", items: [] };
    }
    if (serviceId) {
      const s = db.services.find((x) => x.id === serviceId);
      if (!s) return null;
      return { items: [serviceDraft(s)] };
    }
    return null;
  }, [db.work, db.services, db.rabs, db.rabItems, db.products, workId, serviceId]);

  // Hasil pemeriksaan workshop ikut ke detail item pertama invoice
  // (gagal tidak bisa diservice: penyebab profesional untuk pelanggan).
  const prefillFinal = useMemo(() => {
    if (!prefill || !workId) return prefill;
    const w = db.work.find((x) => x.id === workId);
    // Snapshot Catatan Masalah (masalah/tindakan/hasil) + hasil
    // pemeriksaan lama, dibekukan di detail item saat invoice dibuat.
    const snap = invoiceSnapshotText(problemsForWork(db.workProblems, workId));
    const detail = [snap, hasilInvoiceDetail(w?.notes)].filter(Boolean).join("\n") || null;
    if (!detail) return prefill;
    if (!prefill.items.length) return { ...prefill, items: [{
      product_id: null, description: `Pemeriksaan ${w?.device || w?.description || "perangkat"}`,
      detail, warranty: null, qty: 1, unit: "kali", unit_price: 0, cost_price: 0, item_kind: "jasa" as const,
    }] };
    return { ...prefill, items: prefill.items.map((it, i) => i === 0
      ? { ...it, detail: [it.detail, detail].filter(Boolean).join("\n") } : it) };
  }, [prefill, db.work, db.workProblems, workId]);

  // Satu kartu satu invoice aktif: kartu hasil Lengkapi Riwayat
  // sudah punya invoice, jangan sampai terbuat invoice dobel.
  const linkedInvoice = linkedInvoiceForWork(db.invoices, workId);
  const nextNo = useMemo(() => Math.max(90, ...db.invoices.map((i) => i.no)) + 1, [db.invoices]);
  const today = todayISO();

  return (
    <Shell>
      <PageTitle title="Buat Invoice" subtitle={workId ? "Pelanggan terisi dari kartu pekerjaan. Harga dari RAB terhubung atau pilih item katalog Produk & Jasa, lalu simpan." : serviceId ? "Item terisi dari katalog jasa — pilih pelanggan lalu simpan." : "Isi pelanggan dan item, lalu simpan untuk mendapatkan tautan berbagi."} />
      {linkedInvoice ? (
        <Card className="p-5 sm:p-6">
          <p role="status" className="text-base font-extrabold text-navy-700 dark:text-slate-50">
            Kartu pekerjaan ini sudah punya invoice {invoiceNoLabel(linkedInvoice.no)}.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Invoice baru dari kartu yang sama tidak dibuat supaya tidak dobel.
            Buka invoice yang sudah terhubung untuk melihat pembayaran,
            mengedit, atau mengirimnya ke pelanggan.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Link href={`/invoice/detail/${linkedInvoice.id}`}>
              <Btn variant="navy">Lihat Invoice {invoiceNoLabel(linkedInvoice.no)}</Btn>
            </Link>
            <Link href="/invoice/baru">
              <Btn variant="outline">Buat Invoice Terpisah Tanpa Kartu</Btn>
            </Link>
          </div>
        </Card>
      ) : (
      <InvoiceEditor
        mode="create"
        initial={{ clientId: "", issueDate: today, dueDate: addDaysISO(today, 7), discount: 0, notes: "", items: [] }}
        prefill={prefillFinal}
        previewNo={nextNo}
        submitLabel="Simpan Invoice"
        previewNote="Nomor invoice final ditentukan saat disimpan."
        onSubmit={async (values) => {
          const res = await createInvoice({ ...values, work_record_id: workId });
          if (res.ok && res.id) { if (res.warning) alert(res.warning); router.push(`/invoice/detail/${res.id}`); }
          return res;
        }}
      />
      )}
    </Shell>
  );
}

export default function NotaBaruPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><NotaBaruInner /></Suspense>;
}
