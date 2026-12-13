"use client";

import { useRouter } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { PageTitle } from "../../../components/ui";
import { ReceiptEditor } from "../../../components/ReceiptEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, todayISO } from "../../../lib/utils";

export default function TandaTerimaBaruPage() {
  const { db, saveReceipt } = useStore();
  const router = useRouter();
  const nextNo = Math.max(0, ...db.receipts.map((r) => r.no)) + 1;
  const today = todayISO();
  return (
    <Shell>
      <PageTitle title="Buat Tanda Terima" subtitle="Catat barang titipan pelanggan; nomor dibuat otomatis saat disimpan." />
      <ReceiptEditor
        previewNo={nextNo}
        submitLabel="Simpan Tanda Terima"
        initial={{
          clientId: "", itemName: "", accessories: "", condition: "", complaint: "",
          purpose: "Pemeriksaan / perbaikan", receivedDate: today,
          estimatedDone: addDaysISO(today, 2), photoData: null, status: "diterima", notes: "",
        }}
        onSubmit={async (values) => {
          const res = await saveReceipt(values);
          if (res.ok && res.id) router.push(`/tanda-terima/detail/${res.id}`);
          return res;
        }}
      />
    </Shell>
  );
}
