"use client";

/**
 * Riwayat Pekerjaan pada detail Invoice (Tahap G).
 *
 * Invoice tanpa kartu/jadwal sah: label netral "Belum Terhubung"
 * (tidak merah, tidak masuk Perlu Perhatian) + satu tombol opsional
 * "Lengkapi Riwayat". Satu tombol, satu konfirmasi: isian bawaan
 * dari invoice (pelanggan, tanggal terbit, uraian item, lokasi
 * alamat pelanggan) tampil ringkas; mengubahnya hanya lewat bagian
 * "Ubah" yang terlipat, bukan form panjang. Sudah lengkap: tombol
 * menjadi tautan ke kartu dan jadwalnya.
 */
import { useState } from "react";
import Link from "next/link";
import { CalendarCheck2, Check, ChevronDown, ClipboardList, History, Trash2 } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, Field, inputCls } from "./ui";
import { useStore } from "../lib/store";
import { clientDisplayName } from "../lib/client";
import {
  BELUM_TERHUBUNG_LABEL, DICATAT_BELAKANGAN_LABEL, descriptionFromInvoiceItems,
  invoiceHistoryState, isBackfilledSchedule, isBackfilledWork, titleFromInvoiceItems,
} from "../lib/lengkapi-riwayat";
import type { Client, Invoice, InvoiceItem } from "../lib/types";
import { formatDateId, todayISO } from "../lib/utils";

export function LengkapiRiwayatInvoice({ invoice, items, client }: {
  invoice: Invoice;
  items: InvoiceItem[];
  client: Client | null;
}) {
  const { db, completeInvoiceHistory, deleteWork } = useStore();
  const state = invoiceHistoryState(invoice, db.work, db.schedules);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  // Isian bawaan dari invoice; hanya diubah bila Diyan membuka "Ubah".
  const [date, setDate] = useState(invoice.issue_date.slice(0, 10));
  const [title, setTitle] = useState(() => titleFromInvoiceItems(items) || "Pekerjaan dari invoice");
  const [description, setDescription] = useState(() => descriptionFromInvoiceItems(items));
  const [location, setLocation] = useState(client?.address || "");

  const backfilled = isBackfilledWork(state.work) || isBackfilledSchedule(state.schedule);
  const chipCls = "inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset";

  async function submit() {
    setBusy(true);
    setNotice({ tone: "warn", text: "Menyimpan riwayat… kartu pekerjaan dan jadwal selesai sedang dibuat/ditautkan." });
    const res = await completeInvoiceHistory(invoice.id, { date, title, description, location });
    setBusy(false);
    if (!res.ok) {
      setNotice({ tone: "error", text: res.error || "Riwayat belum tersimpan. Coba lagi." });
      return;
    }
    setConfirming(false);
    const made = [
      res.createdCard ? "kartu pekerjaan dibuat" : "kartu pekerjaan yang sudah ada dipakai",
      res.createdSchedule ? "jadwal selesai dibuat" : "jadwal yang sudah ada dipakai",
    ].join(", ");
    setNotice({
      tone: res.warning ? "warn" : "ok",
      text: `Riwayat tersimpan (${made}) dan ditandai dicatat belakangan.${res.warning ? ` ${res.warning}` : ""}`,
    });
  }

  async function removeHistory() {
    if (!state.work) return;
    if (!confirm("Hapus riwayat terhubung invoice ini? Kartu pekerjaan dan jadwal hasil dicatat belakangan akan hilang permanen. Invoice ini TIDAK ikut terhapus; invoice tetap utuh dan kembali Belum Terhubung, pembayaran/kas/stoknya tidak berubah.")) return;
    setBusy(true);
    setNotice({ tone: "warn", text: "Memproses penghapusan riwayat… invoice tidak disentuh." });
    const res = await deleteWork(state.work.id);
    setBusy(false);
    if (!res.ok) {
      setNotice({ tone: "error", text: `Riwayat tidak dihapus: ${res.error || "coba lagi."}` });
      return;
    }
    setNotice({ tone: "ok", text: "Berhasil: riwayat terhubung dihapus. Invoice tetap utuh dan sekarang Belum Terhubung." });
  }

  return (
    <Card>
      <CardHeader title="Riwayat Pekerjaan" action={state.complete ? (
        <span className={`${chipCls} bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:ring-teal-900`}>
          <Check className="h-3.5 w-3.5" /> Terhubung
        </span>
      ) : (
        <span className={`${chipCls} bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700`}>
          {BELUM_TERHUBUNG_LABEL}
        </span>
      )} />
      <CardBody className="space-y-3">
        {state.complete && state.work && state.schedule ? (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Invoice ini terhubung ke kartu pekerjaan dan jadwalnya
              ({formatDateId(state.schedule.scheduled_date)}).
              {backfilled && <> Riwayatnya {DICATAT_BELAKANGAN_LABEL.toLowerCase()} dari invoice ini.</>}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/pekerjaan?kartu=${state.work.id}`}>
                <Btn variant="outline"><ClipboardList className="h-4 w-4" /> Lihat Kartu Pekerjaan</Btn>
              </Link>
              <Link href={`/jadwal?tanggal=${state.schedule.scheduled_date}`}>
                <Btn variant="outline"><CalendarCheck2 className="h-4 w-4" /> Lihat Jadwal</Btn>
              </Link>
              {backfilled && (
                <Btn variant="outline" disabled={busy} onClick={() => void removeHistory()}
                  className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40">
                  <Trash2 className="h-4 w-4" /> Hapus Riwayat Terhubung
                </Btn>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {state.work
                ? "Kartu pekerjaannya sudah ada, jadwalnya belum. Invoice tanpa jadwal tetap sah; lengkapi hanya bila ingin riwayatnya utuh."
                : state.schedule
                  ? "Jadwalnya sudah ada, kartu pekerjaannya belum. Invoice tanpa kartu tetap sah; lengkapi hanya bila ingin riwayatnya utuh."
                  : "Invoice ini belum punya kartu pekerjaan dan jadwal. Itu sah dan tidak wajib dilengkapi; lengkapi hanya bila ingin riwayatnya tercatat."}
            </p>
            {!confirming ? (
              <Btn variant="navy" disabled={busy} onClick={() => { setNotice(null); setConfirming(true); }} className="w-full sm:w-auto">
                <History className="h-4 w-4" /> Lengkapi Riwayat
              </Btn>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-sm font-bold text-navy-700 dark:text-slate-50">
                  Buat riwayat selesai untuk invoice ini?
                </p>
                <dl className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold">Pelanggan</dt><dd className="min-w-0 break-words">{clientDisplayName(client)}</dd></div>
                  <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold">Tanggal</dt><dd>{formatDateId(date)}</dd></div>
                  <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold">Uraian</dt><dd className="min-w-0 whitespace-pre-line break-words">{description || title}</dd></div>
                  <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold">Lokasi</dt><dd className="min-w-0 break-words">{location || "—"}</dd></div>
                </dl>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hasilnya ditandai dicatat belakangan. Invoice, Print, dan pesan WhatsApp pelanggan tidak berubah.
                </p>
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-slate-600 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
                    Ubah
                    <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
                  </summary>
                  <div className="space-y-3 pt-1">
                    <Field label="Tanggal pekerjaan">
                      <input type="date" value={date} max={todayISO()} disabled={busy}
                        onChange={(e) => setDate(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Judul pekerjaan">
                      <input value={title} disabled={busy} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Uraian pekerjaan">
                      <textarea value={description} disabled={busy} rows={3}
                        onChange={(e) => setDescription(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Lokasi">
                      <input value={location} disabled={busy} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
                    </Field>
                  </div>
                </details>
                <div className="flex flex-wrap gap-2">
                  <Btn variant="navy" disabled={busy} onClick={() => void submit()} className="flex-1 sm:flex-none">
                    {busy ? "Menyimpan…" : "Ya, Lengkapi Riwayat"}
                  </Btn>
                  <Btn variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
                    Batal
                  </Btn>
                </div>
              </div>
            )}
          </>
        )}
        {notice && (
          <p role="status" className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${
            notice.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              : notice.tone === "error"
                ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          }`}>{notice.text}</p>
        )}
      </CardBody>
    </Card>
  );
}
