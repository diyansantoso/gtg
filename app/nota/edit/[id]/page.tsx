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
        <PageTitle title="Nota tidak ditemukan" />
        <Card>
          <Empty text="Nota ini tidak ada atau sudah dihapus, jadi tidak bisa diedit." />
          <div className="flex justify-center pb-6">
            <Link href="/nota"><Btn variant="outline">Kembali ke daftar nota</Btn></Link>
          </div>
        </Card>
      </Shell>
    );
  }

  const sum = invoiceSummary(db, inv);

  if (sum.status === "batal") {
    return (
      <Shell>
        <PageTitle title={`Edit Nota ${invoiceNoLabel(inv.no)}`} />
        <Card>
          <Empty text="Nota ini berstatus Batal dan tidak dapat diedit. Aktifkan nota dulu untuk mengedit." />
          <div className="flex justify-center pb-6">
            <Link href={`/nota/detail/${inv.id}`}><Btn variant="outline">Buka detail nota</Btn></Link>
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <PageTitle
        title={`Edit Nota ${invoiceNoLabel(inv.no)}`}
        subtitle={`Nomor nota dan tautan publik tidak berubah. Sudah dibayar ${formatRp(sum.paid)} — pembayaran tercatat tidak disentuh.`}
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
            product_id: i.product_id, description: i.description, detail: i.detail,
            qty: i.qty, unit_price: i.unit_price,
          })),
        }}
        previewNo={inv.no}
        paidAmount={sum.paid}
        submitLabel="Simpan Perubahan"
        previewNote="Isi tautan publik mengikuti nota terbaru setelah disimpan."
        onSubmit={async (values) => {
          const res = await updateInvoice(inv.id, values);
          if (res.ok) router.push(`/nota/detail/${inv.id}?edited=1`);
          return res;
        }}
      />
    </Shell>
  );
}
