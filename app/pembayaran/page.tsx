"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle, BadgeCheck, CalendarDays, Check, Landmark, Link2, Pencil,
  RotateCcw, Search, ShieldCheck, Wallet,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, Field, PageTitle, inputCls } from "../../components/ui";
import { invoiceSummary, useStore } from "../../lib/store";
import { clientDisplayName } from "../../lib/client";
import { cashRowsInRange, refundedTotal, summarizeCash, unallocatedRemaining } from "../../lib/cash";
import { PAYMENT_METHODS, type Payment } from "../../lib/types";
import {
  cashAmount, cx, formatDateId, formatRp, invoiceNoLabel, isRefund, parseNum, todayISO,
} from "../../lib/utils";
import { SortMenu, useSortPreference } from "../../components/SortControls";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";

/**
 * Halaman kas Pembayaran (Tahap C), khusus admin.
 * Kas = pembayaran invoice + DP belum teralokasi - refund,
 * pembayaran dibatalkan tidak dihitung. Teknisi tidak melihat
 * keuangan kas (menu disembunyikan + halaman ini menolak).
 * Sebelum SQL kas-pembayaran dijalankan, kas pembayaran lama
 * tetap terbaca; DP/verifikasi/refund menunggu aktivasi SQL.
 */

type Mode = "hari" | "bulan" | "pilih-bulan" | "rentang";
type Notice = { ok: boolean; text: string };

function monthRange(ym: string): { start: string; end: string } {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const last = new Date(y, m, 0).getDate();
  return { start: `${ym}-01`, end: `${ym}-${String(last).padStart(2, "0")}` };
}

export default function PembayaranPage() {
  const {
    db, user, kasSqlMissing, addUnallocatedPayment, allocatePayment,
    verifyPayment, refundPayment, updatePayment, voidPayment,
  } = useStore();
  const today = todayISO();
  const [mode, setMode] = useState<Mode>("bulan");
  const [bulan, setBulan] = useState(today.slice(0, 7));
  const [dari, setDari] = useState(`${today.slice(0, 7)}-01`);
  const [sampai, setSampai] = useState(today);
  const [cari, setCari] = useState("");
  const [notices, setNotices] = useState<Record<string, Notice>>({});
  const [busyKey, setBusyKey] = useState("");
  const [openPanel, setOpenPanel] = useState("");

  // Form catat DP
  const [dpAmount, setDpAmount] = useState(0);
  const [dpMethod, setDpMethod] = useState("Tunai");
  const [dpDate, setDpDate] = useState(today);
  const [dpClientId, setDpClientId] = useState("");
  const [dpPayer, setDpPayer] = useState("");
  const [dpNote, setDpNote] = useState("");

  // Panel per baris (tempel/refund/koreksi)
  const [panelInvoiceId, setPanelInvoiceId] = useState("");
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundMethod, setRefundMethod] = useState("Tunai");
  const [refundDate, setRefundDate] = useState(today);
  const [refundReason, setRefundReason] = useState("");
  const [editAmount, setEditAmount] = useState(0);
  const [editMethod, setEditMethod] = useState("Tunai");
  const [editDate, setEditDate] = useState(today);
  const [editNote, setEditNote] = useState("");
  const [editReason, setEditReason] = useState("");

  const isAdmin = user?.role === "admin";

  const range = useMemo(() => {
    if (mode === "hari") return { start: today, end: today, label: "Hari ini" };
    if (mode === "bulan") return { ...monthRange(today.slice(0, 7)), label: "Bulan ini" };
    if (mode === "pilih-bulan") {
      const r = monthRange(bulan || today.slice(0, 7));
      return { ...r, label: formatDateId(r.start).replace(/^\d+ /, "") };
    }
    return { start: dari, end: sampai, label: `${formatDateId(dari)} – ${formatDateId(sampai)}` };
  }, [mode, today, bulan, dari, sampai]);
  const rangeValid = range.start <= range.end;

  const kasHariIni = useMemo(
    () => summarizeCash(cashRowsInRange(db.payments, today, today)),
    [db.payments, today],
  );
  const bulanIniRange = monthRange(today.slice(0, 7));
  const kasBulanIni = useMemo(
    () => summarizeCash(cashRowsInRange(db.payments, bulanIniRange.start, bulanIniRange.end)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.payments, today],
  );
  const rowsPeriode = useMemo(
    () => (rangeValid ? cashRowsInRange(db.payments, range.start, range.end) : []),
    [db.payments, range, rangeValid],
  );
  const ringkas = useMemo(() => summarizeCash(rowsPeriode), [rowsPeriode]);
  // Angka pembanding rekonsiliasi, dihitung jalan lain (per baris).
  const kasPembanding = rowsPeriode.reduce((s, p) => s + cashAmount(p), 0);
  const metodePembanding = ringkas.perMetode.reduce((s, m) => s + m.total, 0);
  const rekonsiliasiCocok = ringkas.kas === kasPembanding && ringkas.kas === metodePembanding;

  const dpList = useMemo(
    () => db.payments
      .filter((p) => !p.invoice_id && !isRefund(p) && !p.voided_at)
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at)),
    [db.payments],
  );
  const dpPosisi = dpList.reduce((s, p) => s + unallocatedRemaining(p, db.payments), 0);

  const invoiceById = useMemo(() => new Map(db.invoices.map((i) => [i.id, i])), [db.invoices]);
  const clientName = (id: string | null | undefined) =>
    clientDisplayName(db.clients.find((c) => c.id === id), "");
  const petugasName = (id: string | null) =>
    db.profiles.find((p) => p.id === id)?.name || (id ? "Petugas" : "Tidak tercatat");
  const payerLabel = (p: Payment): string => {
    const inv = p.invoice_id ? invoiceById.get(p.invoice_id) : undefined;
    if (inv) return clientName(inv.client_id) || "Pelanggan invoice";
    return clientName(p.client_id) || p.payer_name || "Tanpa nama";
  };

  const sortColumns: SortColumn<Payment>[] = [
    { key: "tanggal", label: "Tanggal Bayar", kind: "tanggal", value: (p) => p.paid_at },
    { key: "pelanggan", label: "Pelanggan / Pembayar", value: (p) => payerLabel(p) },
    { key: "jumlah", label: "Jumlah", kind: "angka", alignRight: true, ascLabel: "Refund terbesar dulu", descLabel: "Masuk terbesar dulu", value: (p) => cashAmount(p) },
    { key: "metode", label: "Metode", value: (p) => p.method },
    { key: "invoice", label: "Nomor Invoice", kind: "angka", value: (p) => p.invoice_id ? invoiceById.get(p.invoice_id)?.no ?? null : null },
    { key: "verifikasi", label: "Status Verifikasi", ascLabel: "Belum diverifikasi dulu", descLabel: "Dibatalkan dulu", value: (p) => statusRank(["belum", "terverifikasi", "batal"], p.voided_at ? "batal" : p.verified_at ? "terverifikasi" : "belum") },
  ];
  const sortPref = useSortPreference("pembayaran", sortColumns);
  const daftarBawaan = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return db.payments
      .filter((p) => {
        const d = String(p.paid_at || "").slice(0, 10);
        if (!rangeValid || d < range.start || d > range.end) return false;
        if (!q) return true;
        const inv = p.invoice_id ? invoiceById.get(p.invoice_id) : undefined;
        const hay = `${payerLabel(p)} ${inv ? invoiceNoLabel(inv.no) : "dp belum teralokasi"} ${p.method} ${p.note || ""} ${isRefund(p) ? "refund" : ""}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at) || String(b.created_at).localeCompare(String(a.created_at)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.payments, range, rangeValid, cari, invoiceById, db.clients]);
  // Bawaan daftar = pembayaran terbaru dulu seperti sekarang;
  // sort pilihan diterapkan sesudah periode + pencarian.
  const daftar = sortRows(daftarBawaan, sortColumns, sortPref.sort);

  function setNotice(key: string, notice: Notice) {
    setNotices((prev) => ({ ...prev, [key]: notice }));
  }
  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>, sukses: string) {
    setBusyKey(key);
    setNotice(key, { ok: true, text: "Memproses…" });
    const res = await fn();
    setBusyKey("");
    setNotice(key, res.ok
      ? { ok: true, text: sukses }
      : { ok: false, text: res.error || "Gagal. Coba lagi." });
    if (res.ok) setOpenPanel("");
    return res.ok;
  }
  const noticeBox = (key: string) => {
    const n = notices[key];
    if (!n) return null;
    return (
      <p role={n.ok ? "status" : "alert"} className={cx(
        "mt-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-sm font-semibold",
        n.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
      )}>
        {n.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
        <span>{n.text}</span>
      </p>
    );
  };

  if (!isAdmin) {
    return (
      <Shell>
        <PageTitle title="Pembayaran" subtitle="Halaman kas khusus admin." />
        <Card><Empty text="Keuangan kas hanya bisa dilihat admin. Pembayaran invoice yang kamu buat tetap dicatat dari detail Invoice." /></Card>
      </Shell>
    );
  }

  const kartu: Array<{ label: string; value: string; sub: string }> = [
    { label: "Kas Hari Ini", value: formatRp(kasHariIni.kas), sub: `${kasHariIni.jumlahMasuk} masuk · ${kasHariIni.jumlahRefund} refund` },
    { label: "Kas Bulan Ini", value: formatRp(kasBulanIni.kas), sub: `${kasBulanIni.jumlahMasuk} masuk · ${kasBulanIni.jumlahRefund} refund` },
    { label: "DP Belum Teralokasi", value: formatRp(dpPosisi), sub: `${dpList.length} DP menunggu ditempel` },
    { label: "Belum Diverifikasi", value: String(ringkas.belumVerifikasi), sub: `Periode ${range.label} · ${ringkas.terverifikasi} terverifikasi` },
  ];

  const renderRowActions = (p: Payment) => {
    const key = p.id;
    const busy = busyKey === key;
    const sisaRefund = p.amount - refundedTotal(p, db.payments);
    const panel = openPanel.startsWith(`${key}:`) ? openPanel.slice(key.length + 1) : "";
    const bukaPanel = (nama: string) => {
      setOpenPanel(panel === nama ? "" : `${key}:${nama}`);
      if (nama === "refund") { setRefundAmount(Math.max(sisaRefund, 0)); setRefundMethod(p.method); setRefundDate(today); setRefundReason(""); }
      if (nama === "koreksi") { setEditAmount(p.amount); setEditMethod(PAYMENT_METHODS.includes(p.method) ? p.method : "Lainnya"); setEditDate(p.paid_at.slice(0, 10)); setEditNote(p.note || ""); setEditReason(""); }
      if (nama === "tempel") setPanelInvoiceId("");
    };
    const kandidatInvoice = db.invoices
      .filter((inv) => inv.status !== "batal")
      .map((inv) => ({ inv, sisa: invoiceSummary(db, inv).remaining }))
      .filter(({ inv, sisa }) => sisa > 0 && (!p.client_id || !inv.client_id || inv.client_id === p.client_id))
      .sort((a, b) => b.inv.no - a.inv.no);

    return (
      <div className="mt-2">
        <div className="flex flex-wrap gap-1.5">
          {!p.invoice_id && !isRefund(p) && !p.voided_at && (
            <button type="button" disabled={busy} onClick={() => bukaPanel("tempel")}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold dark:border-slate-700">
              <Link2 className="h-3.5 w-3.5" /> Tempel ke Invoice
            </button>
          )}
          {!p.voided_at && !p.verified_at && (
            <button type="button" disabled={busy}
              onClick={() => void run(key, () => verifyPayment(p.id, true), "Terverifikasi. Status verifikasi dan Audit Log diperbarui.")}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-emerald-200 px-2.5 text-xs font-bold text-emerald-700 dark:border-emerald-900 dark:text-emerald-300">
              <BadgeCheck className="h-3.5 w-3.5" /> {busy ? "Memproses…" : "Verifikasi"}
            </button>
          )}
          {!p.voided_at && p.verified_at && (
            <button type="button" disabled={busy}
              onClick={() => {
                const r = prompt("Alasan membatalkan verifikasi (wajib, tercatat audit):");
                if (r && r.trim()) void run(key, () => verifyPayment(p.id, false, r), "Verifikasi dibatalkan dan tercatat audit.");
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold dark:border-slate-700">
              Batal Verifikasi
            </button>
          )}
          {!p.voided_at && !isRefund(p) && sisaRefund > 0 && (
            <button type="button" disabled={busy} onClick={() => bukaPanel("refund")}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-bold text-red-600 dark:border-red-900 dark:text-red-400">
              <RotateCcw className="h-3.5 w-3.5" /> Refund
            </button>
          )}
          {!p.voided_at && !isRefund(p) && (
            <button type="button" disabled={busy} onClick={() => bukaPanel("koreksi")}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-bold dark:border-slate-700">
              <Pencil className="h-3.5 w-3.5" /> Koreksi
            </button>
          )}
          {!p.voided_at && (
            <button type="button" disabled={busy}
              onClick={() => {
                const r = prompt(isRefund(p)
                  ? "Alasan membatalkan refund ini (wajib, tercatat audit):"
                  : "Alasan membatalkan pembayaran ini (wajib, tercatat audit):");
                if (r && r.trim()) void run(key, () => voidPayment(p.id, r),
                  isRefund(p) ? "Refund dibatalkan. Kas dan sisa invoice diperbarui." : "Pembayaran dibatalkan. Kas, sisa, dan status invoice diperbarui.");
              }}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-red-200 px-2.5 text-xs font-bold text-red-600 dark:border-red-900 dark:text-red-400">
              Batalkan
            </button>
          )}
        </div>

        {panel === "tempel" && (
          <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <Field label="Invoice tujuan" hint={`Sisa bersih DP ${formatRp(unallocatedRemaining(p, db.payments))}. Hanya invoice bersisa cukup dan pelanggan sama yang bisa dipilih.`}>
              <select value={panelInvoiceId} onChange={(e) => setPanelInvoiceId(e.target.value)} className={inputCls}>
                <option value="">Pilih invoice…</option>
                {kandidatInvoice.map(({ inv, sisa }) => (
                  <option key={inv.id} value={inv.id}>
                    {invoiceNoLabel(inv.no)} · {clientName(inv.client_id) || "Tanpa nama"} · sisa {formatRp(sisa)}
                  </option>
                ))}
              </select>
            </Field>
            {kandidatInvoice.length === 0 && (
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">Belum ada invoice bersisa untuk pelanggan ini. Buat invoice dulu, lalu tempel DP ini.</p>
            )}
            <Btn variant="navy" disabled={busy || !panelInvoiceId} className="w-full"
              onClick={() => void run(key, () => allocatePayment(p.id, panelInvoiceId), "DP ditempel ke invoice. Sisa dan status invoice diperbarui, kas tidak berubah.")}>
              {busy ? "Menempel…" : "Tempel DP ke Invoice"}
            </Btn>
          </div>
        )}

        {panel === "refund" && (
          <div className="mt-2 space-y-2 rounded-xl bg-red-50/70 p-3 dark:bg-red-950/20">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Jumlah refund (Rp)" hint={`Maksimal ${formatRp(Math.max(sisaRefund, 0))}`}>
                <input inputMode="numeric" value={refundAmount || ""} onChange={(e) => setRefundAmount(parseNum(e.target.value))} className={inputCls} />
              </Field>
              <Field label="Tanggal refund">
                <input type="date" value={refundDate} onChange={(e) => setRefundDate(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Metode pengembalian">
                <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)} className={inputCls}>
                  {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Alasan refund (wajib)">
                <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className={inputCls} placeholder="cth. pelanggan batal service" />
              </Field>
            </div>
            <Btn variant="danger" disabled={busy} className="w-full"
              onClick={() => void run(key, () => refundPayment(p.id, { amount: refundAmount, method: refundMethod, paid_at: refundDate, reason: refundReason }),
                "Refund tercatat. Kas berkurang dan sisa invoice terbuka lagi; baris pembayaran asal tetap ada untuk audit.")}>
              {busy ? "Mencatat refund…" : "Catat Refund"}
            </Btn>
          </div>
        )}

        {panel === "koreksi" && (
          <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Jumlah (Rp)"><input inputMode="numeric" value={editAmount || ""} onChange={(e) => setEditAmount(parseNum(e.target.value))} className={inputCls} /></Field>
              <Field label="Tanggal"><input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className={inputCls} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Metode">
                <select value={editMethod} onChange={(e) => setEditMethod(e.target.value)} className={inputCls}>
                  {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Catatan"><input value={editNote} onChange={(e) => setEditNote(e.target.value)} className={inputCls} /></Field>
            </div>
            <Field label="Alasan koreksi (wajib)">
              <input value={editReason} onChange={(e) => setEditReason(e.target.value)} className={inputCls} placeholder="cth. salah ketik jumlah" />
            </Field>
            <Btn variant="navy" disabled={busy} className="w-full"
              onClick={() => void run(key, () => updatePayment(p.id, { amount: editAmount, method: editMethod, paid_at: editDate, note: editNote }, editReason),
                "Koreksi tersimpan. Kas, sisa, dan status invoice diperbarui.")}>
              {busy ? "Menyimpan…" : "Simpan Koreksi"}
            </Btn>
          </div>
        )}
        {noticeBox(key)}
      </div>
    );
  };

  const renderRow = (p: Payment, showActions: boolean) => {
    const inv = p.invoice_id ? invoiceById.get(p.invoice_id) : undefined;
    const sisaDp = !p.invoice_id && !isRefund(p) ? unallocatedRemaining(p, db.payments) : null;
    return (
      <div key={p.id} className={cx("border-b border-slate-100 py-3 last:border-0 dark:border-slate-800", p.voided_at && "opacity-60")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className={cx("break-words font-bold text-navy-700 dark:text-slate-50", p.voided_at && "line-through")}>
              {payerLabel(p)}
              {isRefund(p) ? " · Refund" : !p.invoice_id ? " · DP belum teralokasi" : ""}
              {p.voided_at ? " · DIBATALKAN" : ""}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{formatDateId(p.paid_at)}</span>
              <span className="rounded-full bg-navy-50 px-2 py-0.5 font-bold text-navy-700 dark:bg-navy-800/60 dark:text-slate-50">{p.method}</span>
              {inv
                ? <Link href={`/invoice/detail/${inv.id}`} className="font-mono font-bold text-brand hover:underline dark:text-sky-300">{invoiceNoLabel(inv.no)}</Link>
                : <span>belum ada invoice</span>}
              <span>Petugas: {petugasName(p.created_by)}</span>
              {p.verified_at
                ? <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400"><BadgeCheck className="h-3.5 w-3.5" /> Terverifikasi</span>
                : !p.voided_at && <span className="font-bold text-amber-600 dark:text-amber-400">Belum diverifikasi</span>}
            </p>
            {p.note && <p className="mt-0.5 text-xs italic text-slate-500 dark:text-slate-400">“{p.note}”</p>}
            {sisaDp !== null && sisaDp !== p.amount && (
              <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Sisa DP sesudah refund: {formatRp(sisaDp)}</p>
            )}
            {p.correction_reason && <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">Koreksi admin: {p.correction_reason}</p>}
            {p.voided_at && <p className="mt-0.5 text-xs font-semibold text-red-600 dark:text-red-400">Dibatalkan admin{p.void_reason ? `: ${p.void_reason}` : ""}. Tidak dihitung kas.</p>}
          </div>
          <p className={cx("shrink-0 whitespace-nowrap font-extrabold",
            p.voided_at ? "text-slate-400 line-through" : isRefund(p) ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400")}>
            {isRefund(p) ? "-" : "+"}{formatRp(p.amount)}
          </p>
        </div>
        {showActions && renderRowActions(p)}
      </div>
    );
  };

  return (
    <Shell>
      <PageTitle title="Pembayaran" subtitle="Kas uang masuk: pembayaran invoice, DP belum teralokasi, verifikasi, dan refund tercatat." />

      {kasSqlMissing && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Halaman kas sudah bisa membaca pembayaran invoice lama, tetapi DP tanpa invoice,
            verifikasi, dan refund belum aktif di database. Jalankan SQL
            <b> kas-pembayaran </b> sekali di Supabase SQL Editor project gtg, lalu muat ulang
            halaman ini. Menu sengaja dibuka sekarang supaya kas lama tetap terlihat dan
            aktivasi tidak perlu menunggu deploy lagi.
          </span>
        </p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kartu.map((k) => (
          <div key={k.label} className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark sm:p-5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl gtg-accent-soft-bg gtg-accent-text">
              <Wallet className="h-5 w-5" />
            </span>
            <p className="mt-3 truncate text-xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-2xl" title={k.value}>{k.value}</p>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{k.label}</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{k.sub}</p>
          </div>
        ))}
      </div>

      <Card className="mb-4">
        <CardHeader title="Periode Kas" subtitle="Rincian, rekonsiliasi, metode, dan petugas mengikuti periode ini." />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih periode kas">
            {([
              ["hari", "Hari ini"], ["bulan", "Bulan ini"],
              ["pilih-bulan", "Pilih bulan"], ["rentang", "Rentang tanggal"],
            ] as Array<[Mode, string]>).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setMode(value)} aria-pressed={mode === value}
                className={cx("min-h-[48px] rounded-xl px-4 py-2.5 text-sm font-bold transition",
                  mode === value
                    ? "gtg-accent-solid text-white shadow-glow"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800")}>
                {label}
              </button>
            ))}
          </div>
          {mode === "pilih-bulan" && (
            <div className="max-w-xs">
              <Field label="Bulan">
                <input type="month" value={bulan} max={today.slice(0, 7)} onChange={(e) => setBulan(e.target.value)} className={inputCls} />
              </Field>
            </div>
          )}
          {mode === "rentang" && (
            <div className="grid max-w-lg grid-cols-2 gap-2">
              <Field label="Dari tanggal"><input type="date" value={dari} onChange={(e) => setDari(e.target.value)} className={inputCls} /></Field>
              <Field label="Sampai tanggal"><input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} className={inputCls} /></Field>
            </div>
          )}
          {!rangeValid && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              Tanggal awal harus sebelum atau sama dengan tanggal akhir.
            </p>
          )}
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400">
            <CalendarDays className="h-4 w-4" /> {range.label} · {formatDateId(range.start)} – {formatDateId(range.end)}
          </p>
        </CardBody>
      </Card>

      <div className="mb-4 grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Rekonsiliasi Kas" subtitle={`Angka pembanding periode ${range.label}.`} />
          <CardBody className="space-y-2 text-sm">
            <p className="flex justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">Pembayaran invoice (tidak dibatalkan)</span><b>{formatRp(ringkas.pembayaranInvoice)}</b></p>
            <p className="flex justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">+ DP belum teralokasi diterima</span><b>{formatRp(ringkas.dpBelumTeralokasi)}</b></p>
            <p className="flex justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">− Refund tercatat</span><b className="text-red-600 dark:text-red-400">-{formatRp(ringkas.refund)}</b></p>
            <p className="flex justify-between gap-3 border-t border-slate-100 pt-2 text-base font-extrabold text-navy-700 dark:border-slate-800 dark:text-slate-50">
              <span>Total kas periode</span><span>{formatRp(ringkas.kas)}</span>
            </p>
            <p className="flex justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">Pembanding: jumlah semua baris kas</span><b>{formatRp(kasPembanding)}</b></p>
            <p className="flex justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">Pembanding: jumlah per metode</span><b>{formatRp(metodePembanding)}</b></p>
            <p role="status" className={cx("rounded-xl px-3 py-2 font-bold",
              rekonsiliasiCocok
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300")}>
              {rekonsiliasiCocok
                ? "Cocok: total kas sama dengan pembayaran invoice + DP belum teralokasi − refund."
                : "Tidak cocok: periksa baris pembayaran periode ini sebelum memakai angka kas."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Metode & Petugas" subtitle={`Kas bersih periode ${range.label}, refund mengurangi metode/petugasnya.`} />
          <CardBody className="space-y-4 text-sm">
            <div className="space-y-1.5">
              {ringkas.perMetode.map((m) => (
                <p key={m.method} className="flex justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">{m.method} · {m.jumlah} transaksi</span>
                  <b className={m.total < 0 ? "text-red-600 dark:text-red-400" : ""}>{formatRp(m.total)}</b>
                </p>
              ))}
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-500">Petugas pencatat</p>
              {ringkas.perPetugas.length === 0 && <p className="text-slate-400 dark:text-slate-500">Belum ada transaksi periode ini.</p>}
              {ringkas.perPetugas.map((p) => (
                <p key={p.createdBy || "tanpa-petugas"} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate text-slate-500 dark:text-slate-400">{petugasName(p.createdBy)} · {p.jumlah} transaksi</span>
                  <b className={p.total < 0 ? "text-red-600 dark:text-red-400" : ""}>{formatRp(p.total)}</b>
                </p>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="mb-4 grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Catat DP Tanpa Invoice" subtitle="Uang sudah diterima, invoice belum ada. Masuk kas tanggal ini, ditempel kemudian." />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Jumlah DP (Rp)">
                <input inputMode="numeric" value={dpAmount || ""} onChange={(e) => setDpAmount(parseNum(e.target.value))} className={inputCls} placeholder="cth. 200000" />
              </Field>
              <Field label="Tanggal diterima">
                <input type="date" value={dpDate} onChange={(e) => setDpDate(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Metode">
                <select value={dpMethod} onChange={(e) => setDpMethod(e.target.value)} className={inputCls}>
                  {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Pelanggan" optional>
                <select value={dpClientId} onChange={(e) => setDpClientId(e.target.value)} className={inputCls}>
                  <option value="">Belum tercatat</option>
                  {db.clients.filter((c) => c.is_active !== false).map((c) => (
                    <option key={c.id} value={c.id}>{clientDisplayName(c)}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Nama pembayar" optional hint="Wajib bila pelanggan belum dipilih.">
                <input value={dpPayer} onChange={(e) => setDpPayer(e.target.value)} className={inputCls} placeholder="Nama yang membayar" />
              </Field>
              <Field label="Catatan" optional>
                <input value={dpNote} onChange={(e) => setDpNote(e.target.value)} className={inputCls} placeholder="cth. DP service laptop" />
              </Field>
            </div>
            <Btn variant="navy" disabled={busyKey === "catat-dp"} className="w-full"
              onClick={() => void run("catat-dp", async () => {
                const res = await addUnallocatedPayment({
                  amount: dpAmount, method: dpMethod, paid_at: dpDate,
                  client_id: dpClientId || null, payer_name: dpPayer, note: dpNote,
                });
                if (res.ok) { setDpAmount(0); setDpPayer(""); setDpNote(""); setDpClientId(""); }
                return res;
              }, "DP tercatat sebagai belum teralokasi dan masuk kas. Tempel ke invoice dari daftar DP di samping/bawah.")}>
              <Landmark className="h-4 w-4" /> {busyKey === "catat-dp" ? "Mencatat DP…" : "Catat DP Belum Teralokasi"}
            </Btn>
            {noticeBox("catat-dp")}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="DP Belum Teralokasi" subtitle={`Posisi saat ini ${formatRp(dpPosisi)} dari ${dpList.length} DP.`} />
          <CardBody>
            {dpList.length === 0
              ? <Empty text="Tidak ada DP yang menunggu ditempel ke invoice." />
              : dpList.map((p) => renderRow(p, true))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={`Daftar Pembayaran · ${range.label}`}
          subtitle="Terhubung ke invoice/pelanggan. Refund tampil mengurangi kas, yang dibatalkan tampil coret untuk audit."
          action={(
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            <SortMenu label="Daftar Pembayaran" columns={sortColumns} sort={sortPref.sort}
              onToggle={sortPref.toggle} onReset={sortPref.reset}
              notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
            <label className="relative block min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari pelanggan / invoice…"
                aria-label="Cari pembayaran" className={cx(inputCls, "pl-9")} />
            </label>
            </div>
          )}
        />
        <CardBody>
          {daftar.length === 0
            ? <Empty text={cari ? "Tidak ada pembayaran yang cocok dengan pencarian pada periode ini." : "Belum ada pembayaran pada periode ini."} />
            : daftar.map((p) => renderRow(p, true))}
          <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Verifikasi, refund, koreksi, pembatalan, dan penempelan DP khusus admin dan tercatat di Audit Log. Refund tidak menghapus pembayaran asal.</span>
          </p>
        </CardBody>
      </Card>
    </Shell>
  );
}
