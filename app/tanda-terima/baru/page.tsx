"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { PageTitle } from "../../../components/ui";
import { ReceiptEditor } from "../../../components/ReceiptEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, todayISO } from "../../../lib/utils";

function TandaTerimaBaruInner() {
  const { db, saveReceipt } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const work = db.work.find((w) => w.id === params.get("work"));
  const nextNo = Math.max(0, ...db.receipts.map((r) => r.no)) + 1;
  const today = todayISO();
  return (
    <Shell>
      <PageTitle title="Buat Tanda Terima" subtitle={work ? `Terhubung ke kartu pekerjaan: ${work.description}. Status tanda terima mengikuti kartu.` : "Catat barang titipan pelanggan; nomor dibuat otomatis saat disimpan."} />
      <ReceiptEditor
        previewNo={nextNo}
        submitLabel="Simpan Tanda Terima"
        initial={{
          clientId: work?.client_id || "", itemName: work?.device || "", accessories: "", condition: "",
          complaint: work?.complaint || work?.description || "",
          purpose: "Pemeriksaan / perbaikan", receivedDate: today,
          estimatedDone: work?.estimated_done || addDaysISO(today, 2), photoData: null,
          status: work ? "proses" : "diterima", notes: "", workRecordId: work?.id || "",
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

export default function TandaTerimaBaruPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><TandaTerimaBaruInner /></Suspense>;
}
