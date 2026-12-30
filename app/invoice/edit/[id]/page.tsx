"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Shell } from "../../../../components/Shell";
import { Btn, Card, Empty, PageTitle } from "../../../../components/ui";
import { InvoiceEditor } from "../../../../components/InvoiceEditor";
import { invoiceSummary, useStore } from "../../../../lib/store";
import { formatRp, invoiceNoLabel } from "../../../../lib/utils";

export default function NotaEditPage() {
  const { db, updateInvoice } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const inv = db.invoices.find((i) => i.id === id);

  if (!inv) {
    return (
      <Shell>
        <PageTitle title="Invoice tidak ditemukan" />
        <Card>
          <Empty text="Invoice ini tidak ada atau sudah dihapus, jadi tidak bisa diedit." />
          <div className="flex justify-center pb-6">
            <Link href="/invoice"><Btn variant="outline">Kembali ke daftar invoice</Btn></Link>
          </div>
        </Card>
      </Shell>
    );
  }

  const sum = invoiceSummary(db, inv);

  if (sum.status === "batal") {
    return (
      <Shell>
        <PageTitle title={`Edit Invoice ${invoiceNoLabel(inv.no)}`} />
        <Card>
          <Empty text="Invoice ini berstatus Batal dan tidak dapat diedit. Aktifkan invoice dulu untuk mengedit." />
          <div className="flex justify-center pb-6">
            <Link href={`/invoice/detail/${inv.id}`}><Btn variant="outline">Buka detail invoice</Btn></Link>
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <PageTitle
        title={`Edit Invoice ${invoiceNoLabel(inv.no)}`}
        subtitle={`Nomor invoice dan tautan publik tidak berubah. Sudah dibayar ${formatRp(sum.paid)} — pembayaran tercatat tidak disentuh.`}
      />
      <InvoiceEditor
        key={inv.id}
        mode="edit"
        initial={{
          clientId: inv.client_id || "",
          issueDate: inv.issue_date,
          dueDate: inv.due_date || "",
          discount: inv.discount,
          notes: inv.notes || "",
          items: sum.items.map((i) => ({
            product_id: i.product_id, description: i.description, detail: i.detail, warranty: i.warranty ?? null,
            qty: i.qty, unit: (i.unit || "").trim() || "unit", unit_price: i.unit_price, cost_price: i.cost_price ?? null, item_kind: i.item_kind === "produk" || i.item_kind === "jasa" ? i.item_kind : i.product_id ? "produk" : "jasa",
          })),
          signature: inv.signed_at ? { name: inv.signed_name || "", companyName: inv.signed_company_name ?? null, at: inv.signed_at, data: inv.signature_data || "" } : null,
        }}
        previewNo={inv.no}
        paidAmount={sum.paid}
        submitLabel="Simpan Perubahan"
        previewNote="Isi tautan publik mengikuti invoice terbaru setelah disimpan."
        onSubmit={async (values) => {
          const res = await updateInvoice(inv.id, values);
          if (res.ok) { if (res.warning) alert(res.warning); router.push(`/invoice/detail/${inv.id}?edited=1`); }
          return res;
        }}
      />
    </Shell>
  );
}
