"use client";

import { useParams, useRouter } from "next/navigation";
import { Shell } from "../../../../components/Shell";
import { Card, Empty, PageTitle } from "../../../../components/ui";
import { RabEditor } from "../../../../components/RabEditor";
import { useStore } from "../../../../lib/store";
import { rabNoLabel } from "../../../../lib/utils";

export default function RabEditPage() {
  const { db, saveRab } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const rab = db.rabs.find((r) => r.id === id);
  if (!rab) {
    return <Shell><PageTitle title="RAB tidak ditemukan" /><Card><Empty text="RAB ini tidak ada atau sudah dihapus." /></Card></Shell>;
  }
  const items = db.rabItems.filter((i) => i.rab_id === id);
  return (
    <Shell>
      <PageTitle title={`Edit RAB ${rabNoLabel(rab.no)}`} subtitle="Nomor RAB dan tautan publik tidak berubah." />
      <RabEditor
        previewNo={rab.no}
        submitLabel="Simpan Perubahan RAB"
        initial={{
          clientId: rab.client_id || "", title: rab.title, issueDate: rab.issue_date,
          validUntil: rab.valid_until || "", discount: rab.discount, taxPercent: rab.tax_percent,
          dpAmount: rab.dp_amount, status: rab.status, notes: rab.notes || "",
          items: items.map((i) => ({
            product_id: i.product_id, group_name: i.group_name, description: i.description,
            detail: i.detail, warranty: i.warranty ?? null, volume: i.volume, unit: i.unit, unit_price: i.unit_price,
          })),
          signature: rab.signed_at ? { name: rab.signed_name || "", companyName: rab.signed_company_name ?? null, at: rab.signed_at, data: rab.signature_data || "" } : null,
        }}
        onSubmit={async (values) => {
          const res = await saveRab({ ...values, id });
          if (res.ok) { if (res.warning) alert(res.warning); router.push(`/rab/detail/${id}`); }
          return res;
        }}
      />
    </Shell>
  );
}
