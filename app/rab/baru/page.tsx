"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../../components/Shell";
import { Btn, Card, PageTitle } from "../../../components/ui";
import { RabEditor } from "../../../components/RabEditor";
import { useStore } from "../../../lib/store";
import { addDaysISO, rabNoLabel, todayISO } from "../../../lib/utils";
import { linkedRabForWork } from "../../../lib/durasi-tahap";
import { problemsForWork, rabSnapshotText } from "../../../lib/catatan-masalah";

function RabBaruInner() {
  const { db, saveRab } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const workId = params.get("work");
  const work = workId ? db.work.find((w) => w.id === workId) : undefined;
  const linkedRab = linkedRabForWork(db.rabs, work);
  const nextNo = Math.max(0, ...db.rabs.map((r) => r.no)) + 1;
  const today = todayISO();
  return (
    <Shell>
      <PageTitle title="Buat RAB" subtitle="Susun penawaran harga; nomor RAB dibuat otomatis saat disimpan." />
      {linkedRab ? (
        <Card className="p-5 sm:p-6">
          <p role="status" className="text-base font-extrabold text-navy-700 dark:text-slate-50">
            Kartu pekerjaan ini sudah punya RAB aktif {rabNoLabel(linkedRab.no)}.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Satu kartu hanya satu RAB aktif, jadi RAB baru tidak dibuat
            supaya tidak dobel. Buka RAB yang sudah terhubung untuk
            mengedit atau mengirimnya. RAB pengganti bisa dibuat sesudah
            RAB lama dibatalkan.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Link href={`/rab/detail/${linkedRab.id}`}>
              <Btn variant="navy">Lihat RAB {rabNoLabel(linkedRab.no)}</Btn>
            </Link>
            <Link href="/rab/baru">
              <Btn variant="outline">Buat RAB Terpisah Tanpa Kartu</Btn>
            </Link>
          </div>
        </Card>
      ) : (
      <RabEditor
        previewNo={nextNo}
        submitLabel="Simpan RAB"
        initial={{
          clientId: work?.client_id || "", title: work?.description || "", issueDate: today, validUntil: addDaysISO(today, 14),
          discount: 0, taxPercent: 0, dpAmount: 0, status: "draft",
          notes: work ? rabSnapshotText(problemsForWork(db.workProblems, work.id)) : "",
          items: [
            { product_id: null, group_name: "perangkat", description: "", detail: null, warranty: null, volume: 1, unit: "unit", unit_price: 0 },
            { product_id: null, group_name: "jasa", description: "", detail: null, warranty: null, volume: 1, unit: "paket", unit_price: 0 },
          ],
        }}
        onSubmit={async (values) => {
          const res = await saveRab({ ...values, work_record_id: workId || null });
          if (res.ok && res.id) { if (res.warning) alert(res.warning); router.push(`/rab/detail/${res.id}`); }
          return res;
        }}
      />
      )}
    </Shell>
  );
}

export default function RabBaruPage() {
  return <Suspense fallback={<div className="p-10 text-center text-slate-500">Memuat…</div>}><RabBaruInner /></Suspense>;
}
