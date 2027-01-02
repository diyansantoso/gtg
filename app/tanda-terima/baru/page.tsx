"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { Btn, Card, PageTitle } from "../../../components/ui";
import { ReceiptEditor } from "../../../components/ReceiptEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, receiptNoLabel, todayISO } from "../../../lib/utils";
import { linkedReceiptForWork } from "../../../lib/durasi-tahap";
import { problemsForWork, receiptPrefillFromCase } from "../../../lib/catatan-masalah";

function TandaTerimaBaruInner() {
  const { db, saveReceipt } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const work = db.work.find((w) => w.id === params.get("work"));
  const linkedReceipt = linkedReceiptForWork(db.receipts, work?.id);
  const nextNo = Math.max(0, ...db.receipts.map((r) => r.no)) + 1;
  const casePrefill = work ? receiptPrefillFromCase(work, problemsForWork(db.workProblems, work.id)) : null;
  const today = todayISO();
  return (
    <Shell>
      <PageTitle title="Buat Tanda Terima" subtitle={work ? `Terhubung ke kartu pekerjaan: ${work.description}. Status tanda terima mengikuti kartu.` : "Catat barang titipan pelanggan; nomor dibuat otomatis saat disimpan."} />
      {linkedReceipt ? (
        <Card className="p-5 sm:p-6">
          <p role="status" className="text-base font-extrabold text-navy-700 dark:text-slate-50">
            Kartu pekerjaan ini sudah punya tanda terima aktif {receiptNoLabel(linkedReceipt.no)}.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Satu kartu hanya satu tanda terima aktif, jadi yang baru tidak
            dibuat supaya tidak dobel. Buka tanda terima yang sudah
            terhubung. Tanda terima berikutnya bisa dibuat sesudah yang
            lama berstatus Sudah Diambil.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Link href={`/tanda-terima/detail/${linkedReceipt.id}`}>
              <Btn variant="navy">Lihat Tanda Terima {receiptNoLabel(linkedReceipt.no)}</Btn>
            </Link>
            <Link href="/tanda-terima/baru">
              <Btn variant="outline">Buat Tanda Terima Terpisah Tanpa Kartu</Btn>
            </Link>
          </div>
        </Card>
      ) : (
      <ReceiptEditor
        previewNo={nextNo}
        submitLabel="Simpan Tanda Terima"
        initial={{
          clientId: work?.client_id || "", itemName: work?.device || work?.description || "", accessories: "",
          condition: casePrefill?.condition || "",
          complaint: casePrefill?.complaint || work?.complaint || work?.description || "",
          purpose: casePrefill?.purpose || "Pemeriksaan / perbaikan", receivedDate: today,
          estimatedDone: work?.estimated_done || addDaysISO(today, 2), photoData: null,
          status: work ? "proses" : "diterima", notes: "", workRecordId: work?.id || "",
        }}
        onSubmit={async (values) => {
          const res = await saveReceipt(values);
          if (res.ok && res.id) router.push(`/tanda-terima/detail/${res.id}`);
          return res;
        }}
      />
      )}
    </Shell>
  );
}

export default function TandaTerimaBaruPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500 dark:text-slate-400">Memuat…</div>}><TandaTerimaBaruInner /></Suspense>;
}
