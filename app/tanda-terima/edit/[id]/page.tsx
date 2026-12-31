"use client";

import { useParams, useRouter } from "next/navigation";
import { Shell } from "../../../../components/Shell";
import { Card, Empty, PageTitle } from "../../../../components/ui";
import { ReceiptEditor } from "../../../../components/ReceiptEditor";
import { useStore } from "../../../../lib/store";
import { normalizeEstimateHistory } from "../../../../lib/receipt-flow";
import { receiptNoLabel } from "../../../../lib/utils";

export default function TandaTerimaEditPage() {
  const { db, saveReceipt } = useStore();
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");
  const receipt = db.receipts.find((r) => r.id === id);
  if (!receipt) {
    return <Shell><PageTitle title="Tanda terima tidak ditemukan" /><Card><Empty text="Tanda terima ini tidak ada atau sudah dihapus." /></Card></Shell>;
  }
  return (
    <Shell>
      <PageTitle title={`Edit Tanda Terima ${receiptNoLabel(receipt.no)}`} subtitle="Nomor dan tautan publik tidak berubah." />
      <ReceiptEditor
        estimateLocked
        estimateHistory={normalizeEstimateHistory(receipt.estimate_history)}
        previewNo={receipt.no}
        submitLabel="Simpan Perubahan"
        initial={{
          clientId: receipt.client_id || "", itemName: receipt.item_name,
          accessories: receipt.accessories || "", condition: receipt.condition || "",
          complaint: receipt.complaint || "", purpose: receipt.purpose || "",
          receivedDate: receipt.received_date, estimatedDone: receipt.estimated_done || "",
          photoData: receipt.photo_data ?? null, status: receipt.status, notes: receipt.notes || "", workRecordId: receipt.work_record_id || "",
          signature: receipt.signed_at ? { name: receipt.signed_name || "", companyName: receipt.signed_company_name ?? null, at: receipt.signed_at, data: receipt.signature_data || "" } : null,
        }}
        onSubmit={async (values) => {
          const res = await saveReceipt({ ...values, id });
          if (res.ok) router.push(`/tanda-terima/detail/${id}`);
          return res;
        }}
      />
    </Shell>
  );
}
