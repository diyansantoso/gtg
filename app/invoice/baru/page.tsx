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
      const items: InvoiceDraftItem[] = [{ product_id: null, description: w.description, detail: w.device, warranty: null, qty: 1, unit: "paket", unit_price: w.service_fee, cost_price: null, item_kind: "jasa" }];
      if (w.parts_cost > 0) items.push({ product_id: null, description: "Sparepart / bahan", detail: null, warranty: null, qty: 1, unit: "paket", unit_price: w.parts_cost, cost_price: null, item_kind: "produk" });
      return { clientId: w.client_id || "", items };
    }
    if (serviceId) {
      const s = db.services.find((x) => x.id === serviceId);
      if (!s) return null;
      return { items: [serviceDraft(s)] };
    }
    return null;
  }, [db.work, db.services, workId, serviceId]);

  const nextNo = useMemo(() => Math.max(90, ...db.invoices.map((i) => i.no)) + 1, [db.invoices]);
  const today = todayISO();

  return (
    <Shell>
      <PageTitle title="Buat Invoice" subtitle={workId ? "Data terisi dari catatan pekerjaan — periksa lalu simpan." : serviceId ? "Item terisi dari katalog jasa — pilih pelanggan lalu simpan." : "Isi pelanggan dan item, lalu simpan untuk mendapatkan tautan berbagi."} />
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
