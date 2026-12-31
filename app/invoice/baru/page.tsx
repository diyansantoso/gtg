"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { PageTitle } from "../../../components/ui";
import { InvoiceEditor, serviceDraft, type InvoiceDraftItem } from "../../../components/InvoiceEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, todayISO } from "../../../lib/utils";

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

  const nextNo = useMemo(() => Math.max(90, ...db.invoices.map((i) => i.no)) + 1, [db.invoices]);
  const today = todayISO();

  return (
    <Shell>
      <PageTitle title="Buat Invoice" subtitle={workId ? "Pelanggan terisi dari kartu pekerjaan. Harga dari RAB terhubung atau pilih item katalog Produk & Jasa, lalu simpan." : serviceId ? "Item terisi dari katalog jasa — pilih pelanggan lalu simpan." : "Isi pelanggan dan item, lalu simpan untuk mendapatkan tautan berbagi."} />
      <InvoiceEditor
        mode="create"
        initial={{ clientId: "", issueDate: today, dueDate: addDaysISO(today, 7), discount: 0, notes: "", items: [] }}
        prefill={prefill}
        previewNo={nextNo}
        submitLabel="Simpan Invoice"
        previewNote="Nomor invoice final ditentukan saat disimpan."
        onSubmit={async (values) => {
          const res = await createInvoice({ ...values, work_record_id: workId });
          if (res.ok && res.id) { if (res.warning) alert(res.warning); router.push(`/invoice/detail/${res.id}`); }
          return res;
        }}
      />
    </Shell>
  );
}

export default function NotaBaruPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><NotaBaruInner /></Suspense>;
}
