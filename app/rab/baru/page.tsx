"use client";

import { useRouter } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { PageTitle } from "../../../components/ui";
import { RabEditor } from "../../../components/RabEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, todayISO } from "../../../lib/utils";

export default function RabBaruPage() {
  const { db, saveRab } = useStore();
  const router = useRouter();
  const nextNo = Math.max(0, ...db.rabs.map((r) => r.no)) + 1;
  const today = todayISO();
  return (
    <Shell>
      <PageTitle title="Buat RAB" subtitle="Susun penawaran harga; nomor RAB dibuat otomatis saat disimpan." />
      <RabEditor
        previewNo={nextNo}
        submitLabel="Simpan RAB"
        initial={{
          clientId: "", title: "", issueDate: today, validUntil: addDaysISO(today, 14),
          discount: 0, taxPercent: 0, dpAmount: 0, status: "draft", notes: "",
          items: [
            { product_id: null, group_name: "perangkat", description: "", detail: null, warranty: null, volume: 1, unit: "unit", unit_price: 0 },
            { product_id: null, group_name: "jasa", description: "", detail: null, warranty: null, volume: 1, unit: "paket", unit_price: 0 },
          ],
        }}
        onSubmit={async (values) => {
          const res = await saveRab(values);
          if (res.ok && res.id) { if (res.warning) alert(res.warning); router.push(`/rab/detail/${res.id}`); }
          return res;
        }}
      />
    </Shell>
  );
}
