"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Check, FileText, LayoutTemplate, RotateCcw, Stamp as StampIcon, Wrench } from "lucide-react";
import { Shell } from "../../components/Shell";
import { InvoicePreview, type InvoiceViewData } from "../../components/InvoicePreview";
import { Stamp, StampOnInvoice, StampWatermark, stampFromSettings, type StampConfig } from "../../components/Stamp";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, inputCls, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import {
  DOCUMENT_TITLE_DEFAULT, DOCUMENT_TITLE_OPTIONS, INVOICE_TEMPLATE_OPTIONS, invoiceTemplateFromSettings,
  STAMP_COLOR_PRESETS, STAMP_DEFAULTS,
  STAMP_LAYER_OPTIONS, STAMP_POSITION_OPTIONS, STAMP_STYLE_OPTIONS,
  type InvoiceTemplate, type Paper, type StampLayer, type StampStyle,
} from "../../lib/types";
import { invoiceNoLabel } from "../../lib/utils";

const STAMP_KEYS = [
  "stamp_enabled", "stamp_style", "stamp_color", "stamp_top", "stamp_bottom", "stamp_center",
  "stamp_position", "stamp_offset_x", "stamp_offset_y", "stamp_size",
  "stamp_layer", "stamp_opacity",
];

/** Kerangka invoice sederhana untuk melihat posisi cap sebenarnya:
 * catatan kaki di kiri, tabel total di kanan (lebar diskalakan). */
function StampInvoiceMock({ stamp }: { stamp: StampConfig }) {
  const scale = 0.53;
  const bar = "rounded bg-slate-200";
  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 bg-white p-4">
      {/* Watermark di belakang kerangka; teks placeholder di atasnya. */}
      {stamp.layer === "belakang" && (
        <div className={stamp.enabled ? "" : "opacity-25"}>
          <StampWatermark config={{ ...stamp, enabled: true }} paper="A5" scale={scale} />
        </div>
      )}
      <div className="relative z-10">
      <div className="flex items-start justify-between border-b-4 border-navy-700 pb-3">
        <div className="space-y-1.5">
          <div className={`${bar} h-3.5 w-28 bg-navy-700/70`} />
          <div className={`${bar} h-2 w-24`} />
          <div className={`${bar} h-2 w-20`} />
        </div>
        <div className="space-y-1.5 text-right">
          <div className={`${bar} ml-auto h-3 w-16 bg-brand/70`} />
          <div className={`${bar} ml-auto h-2 w-14`} />
          <div className={`${bar} ml-auto h-2 w-20`} />
        </div>
      </div>
      <div className="mt-3 space-y-1.5">
        <div className={`${bar} h-2 w-24`} />
        <div className={`${bar} h-2.5 w-36`} />
      </div>
      <div className="mt-3 overflow-hidden rounded-lg">
        <div className="h-5 bg-navy-700" />
        <div className="space-y-2 border border-slate-100 p-2">
          <div className={`${bar} h-2 w-3/4`} />
          <div className={`${bar} h-2 w-2/3`} />
        </div>
      </div>
      {/* Area kaki invoice: catatan kiri, total kanan */}
      <div className="relative mt-3 flex items-end justify-between gap-4" style={{ minHeight: 92 }}>
        <div className="flex-1 space-y-1.5 pb-1">
          <div className={`${bar} h-2 w-4/5`} />
          <div className={`${bar} h-2 w-3/5`} />
          <div className={`${bar} h-2 w-2/3`} />
        </div>
        <div className="shrink-0 space-y-1.5 pb-1" style={{ width: Math.round(224 * scale) }}>
          <div className="flex justify-between"><div className={`${bar} h-2 w-10`} /><div className={`${bar} h-2 w-12`} /></div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5"><div className={`${bar} h-2.5 w-10 bg-navy-700/70`} /><div className={`${bar} h-2.5 w-14 bg-navy-700/70`} /></div>
          <div className="flex justify-between"><div className={`${bar} h-2 w-8`} /><div className={`${bar} h-2 w-12`} /></div>
          <div className="flex justify-between"><div className={`${bar} h-2 w-8`} /><div className={`${bar} h-2 w-12`} /></div>
        </div>
        {stamp.layer === "depan" && (
          <div className={stamp.enabled ? "" : "opacity-25"}>
            <StampOnInvoice config={{ ...stamp, enabled: true }} paper="A5" scale={scale} />
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

/** Kerangka visual mini tiap template invoice untuk kartu pilihan. */
function TemplateMini({ value }: { value: InvoiceTemplate }) {
  const bar = "rounded bg-slate-200";
  if (value === "modern") {
    return (
      <div className="h-24 overflow-hidden rounded-lg border border-slate-100 bg-white p-2 text-left">
        <div className="rounded-md p-1.5" style={{ background: "linear-gradient(120deg,#142B4A,#2563EB 60%,#38BDF8 135%)" }}>
          <div className="h-2 w-14 rounded bg-white/90" />
          <div className="mt-1 h-1.5 w-10 rounded bg-white/50" />
        </div>
        <div className={`${bar} mt-2 h-1.5 w-3/4`} />
        <div className={`${bar} mt-1.5 h-1.5 w-2/3`} />
        <div className="ml-auto mt-2 h-4 w-14 rounded-md" style={{ background: "linear-gradient(135deg,#142B4A,#2563EB 70%,#38BDF8 135%)" }} />
      </div>
    );
  }
  if (value === "minimalis") {
    return (
      <div className="h-24 overflow-hidden rounded-lg border border-slate-100 bg-white p-2.5 text-left">
        <div className="flex items-start justify-between">
          <div className="h-1.5 w-12 rounded bg-slate-800" />
          <div className="text-sm font-light leading-none tracking-widest text-slate-800">INV</div>
        </div>
        <div className="mt-3 space-y-2 border-t border-slate-200 pt-2">
          <div className={`${bar} h-1.5 w-2/3`} />
          <div className={`${bar} h-1.5 w-1/2`} />
        </div>
        <div className="ml-auto mt-2.5 w-14 border-t border-slate-900 pt-1">
          <div className="h-2.5 w-full rounded bg-slate-800" />
        </div>
      </div>
    );
  }
  if (value === "premium") {
    return (
      <div className="flex h-24 overflow-hidden rounded-lg border border-slate-100 bg-white text-left">
        <div className="w-1/3 shrink-0 p-2" style={{ background: "linear-gradient(165deg,#0A1829,#142B4A 60%,#1E4A73 135%)" }}>
          <div className="h-2 w-4/5 rounded bg-white/90" />
          <div className="mt-1.5 h-0.5 w-5 rounded" style={{ backgroundColor: "#C9A227" }} />
          <div className="mt-2 h-1.5 w-3/4 rounded bg-white/40" />
          <div className="mt-1 h-1.5 w-2/3 rounded bg-white/40" />
        </div>
        <div className="flex-1 p-2">
          <div className="ml-auto h-2 w-10 rounded bg-navy-700/80" />
          <div className={`${bar} mt-2.5 h-1.5 w-3/4`} />
          <div className={`${bar} mt-1.5 h-1.5 w-2/3`} />
          <div className="ml-auto mt-2 w-12 border-t-2 pt-1" style={{ borderColor: "#C9A227" }}>
            <div className="h-2 w-full rounded bg-navy-700/80" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="h-24 overflow-hidden rounded-lg border border-slate-100 bg-white p-2 text-left">
      <div className="flex items-start justify-between border-b-[3px] border-navy-700 pb-1.5">
        <div>
          <div className="h-2.5 w-16 rounded bg-navy-700" />
          <div className={`${bar} mt-1 h-1.5 w-12`} />
        </div>
        <div className="h-2 w-10 rounded bg-brand/80" />
      </div>
      <div className="mt-2 h-3.5 rounded bg-navy-700" />
      <div className={`${bar} mt-1.5 h-1.5 w-3/4`} />
      <div className="ml-auto mt-1.5 h-2 w-12 rounded bg-navy-700/70" />
    </div>
  );
}

/** Data contoh tetap untuk pratinjau template invoice. */
const TEMPLATE_SAMPLE: InvoiceViewData = {
  no: 92,
  issueDate: "2026-12-11",
  dueDate: "2026-12-18",
  discount: 0,
  status: "dp",
  notes: null,
  clientName: "Office & Facility OXO (contoh)",
  clientAddress: "Beraban, Kediri, Tabanan, Bali",
  clientWhatsapp: "0812-0000-0001",
  items: [
    { description: "Service Head Printer Epson L14150", detail: "Deep cleaning + kalibrasi warna. Garansi servis 7 hari.", qty: 1, unit_price: 512820, subtotal: 512820 },
    { description: "Instal Ulang Lengkap", detail: "Windows + Office + backup/restore data + optimasi.", qty: 1, unit_price: 150000, subtotal: 150000 },
  ],
  total: 662820,
  paid: 200000,
  remaining: 462820,
};

export default function PengaturanPage() {
  const { db, user, saveSettings } = useStore();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stampSaved, setStampSaved] = useState(false);
  const [stampError, setStampError] = useState("");
  const [stampBusy, setStampBusy] = useState(false);
  // Penanda slider transparansi sudah digeser sendiri pada sesi ini,
  // agar peralihan ke watermark tidak menimpa pilihan pemilik.
  const [opacityTouched, setOpacityTouched] = useState(false);
  const [titleSaved, setTitleSaved] = useState(false);
  const [titleError, setTitleError] = useState("");
  const [titleBusy, setTitleBusy] = useState(false);
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const [templateSaved, setTemplateSaved] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [templateBusy, setTemplateBusy] = useState(false);

  useEffect(() => { setForm(db.settings); }, [db.settings]);

  if (user && user.role !== "admin") {
    return <Shell><PageTitle title="Pengaturan" /><Card><Empty text="Menu ini khusus Admin." /></Card></Shell>;
  }

  const nextNo = Math.max(90, ...db.invoices.map((i) => i.no)) + 1;
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const stamp = stampFromSettings({ ...STAMP_DEFAULTS, ...form });

  function setStampLayer(layer: StampLayer) {
    // Pertama kali beralih ke watermark dengan opasitas cap asli (85%):
    // turunkan ke 18% agar teks tetap terbaca. Tidak menimpa bila slider
    // sudah digeser sendiri sesi ini, atau mode watermark sudah pernah
    // tersimpan sebelumnya (pilihan opasitas pemilik dihormati).
    if (
      layer === "belakang" && stamp.layer !== "belakang" && !opacityTouched &&
      db.settings.stamp_layer !== "belakang" && Math.abs(stamp.opacity - 0.85) < 0.001
    ) {
      set("stamp_opacity", "0.18");
    }
    set("stamp_layer", layer);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await saveSettings(form);
    setBusy(false);
    if (res.ok) { setSaved(true); setTimeout(() => setSaved(false), 3000); }
    else setError(res.error || "Gagal menyimpan pengaturan.");
  }

  const docTitle = (form.document_title || DOCUMENT_TITLE_DEFAULT).trim().toUpperCase().slice(0, 20) || DOCUMENT_TITLE_DEFAULT;
  const titleChoice = customTitle !== null ? "kustom"
    : DOCUMENT_TITLE_OPTIONS.includes(docTitle) ? docTitle : "kustom";

  async function submitTitle(e: React.FormEvent) {
    e.preventDefault();
    setTitleBusy(true); setTitleError("");
    const res = await saveSettings({ document_title: docTitle });
    setTitleBusy(false);
    if (res.ok) { setTitleSaved(true); setTimeout(() => setTitleSaved(false), 3000); }
    else setTitleError(res.error || "Gagal menyimpan judul dokumen.");
  }

  const invoiceTemplate = invoiceTemplateFromSettings(form);
  const previewPaper: Paper = form.default_paper === "A4" ? "A4" : "A5";

  async function submitTemplate(e: React.FormEvent) {
    e.preventDefault();
    setTemplateBusy(true); setTemplateError("");
    const res = await saveSettings({ invoice_template: invoiceTemplate });
    setTemplateBusy(false);
    if (res.ok) { setTemplateSaved(true); setTimeout(() => setTemplateSaved(false), 3000); }
    else setTemplateError(res.error || "Gagal menyimpan template invoice.");
  }

  async function submitStamp(e: React.FormEvent) {
    e.preventDefault();
    setStampBusy(true); setStampError("");
    const patch: Record<string, string> = {};
    STAMP_KEYS.forEach((k) => { patch[k] = form[k] ?? STAMP_DEFAULTS[k]; });
    const res = await saveSettings(patch);
    setStampBusy(false);
    if (res.ok) { setStampSaved(true); setTimeout(() => setStampSaved(false), 3000); }
    else setStampError(res.error || "Gagal menyimpan cap stempel.");
  }

  return (
    <Shell>
      <PageTitle title="Pengaturan" subtitle="Profil usaha dan invoice." />
      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="Profil Usaha & Invoice" />
          <CardBody>
            <form onSubmit={submit} className="space-y-4">
              <Field label="Nama usaha"><input value={form.business_name || ""} onChange={(e) => set("business_name", e.target.value)} className={inputCls} /></Field>
              <Field label="Alamat"><textarea rows={2} value={form.address || ""} onChange={(e) => set("address", e.target.value)} className={inputCls} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="WhatsApp"><input value={form.whatsapp || ""} onChange={(e) => set("whatsapp", e.target.value)} className={inputCls} /></Field>
                <Field label="Telepon"><input value={form.phone || ""} onChange={(e) => set("phone", e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Email"><input type="email" value={form.email || ""} onChange={(e) => set("email", e.target.value)} className={inputCls} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Ukuran kertas default">
                  <select value={form.default_paper || "A5"} onChange={(e) => set("default_paper", e.target.value)} className={inputCls}>
                    <option value="A5">A5</option><option value="A4">A4</option>
                  </select>
                </Field>
                <Field label="Nomor invoice berikutnya">
                  <input disabled value={invoiceNoLabel(nextNo)} className={`${inputCls} bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400`} />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-slate-400 dark:text-slate-500">Nomor invoice otomatis berurutan dari database dan tidak dapat diubah dari sini agar tidak bentrok.</p>
              <Field label="Info transfer (tampil di invoice)"><textarea rows={2} value={form.bank_info || ""} onChange={(e) => set("bank_info", e.target.value)} className={inputCls} placeholder="cth. Transfer BCA 1234567890 a.n. Diyan Santoso" /></Field>
              <Field label="Catatan kaki invoice"><textarea rows={3} value={form.invoice_footer || ""} onChange={(e) => set("invoice_footer", e.target.value)} className={inputCls} /></Field>
              <ErrorBox text={error} />
              {saved && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Pengaturan tersimpan.</p>}
              <Btn type="submit" variant="navy" disabled={busy} className="w-full py-3">{busy ? "Menyimpan…" : "Simpan Pengaturan"}</Btn>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Jasa & Daftar Harga" subtitle="Katalog jasa sekarang dikelola di menu tersendiri." />
            <CardBody className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Tambah, edit, dan nonaktifkan jasa (mis. Service CCTV) lewat menu <b>Jasa</b> —
                lengkap dengan kategori, satuan, dan deskripsi yang tampil di invoice.
              </p>
              <Link href="/jasa" className="inline-flex items-center gap-2 rounded-xl bg-navy-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-navy-600">
                <Wrench className="h-4 w-4" /> Kelola jasa di menu Jasa <ArrowRight className="h-4 w-4" />
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Judul Dokumen" subtitle="Judul besar di pojok kanan atas invoice, termasuk invoice lama dan tautan publik." />
            <CardBody>
              <form onSubmit={submitTitle} className="space-y-4">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Pilihan judul dokumen">
                  {DOCUMENT_TITLE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={titleChoice === opt}
                      onClick={() => { setCustomTitle(null); set("document_title", opt); }}
                      className={`rounded-xl border-2 px-4 py-2 text-sm font-extrabold tracking-wide transition ${
                        titleChoice === opt ? "border-brand bg-brand/5 text-brand" : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={titleChoice === "kustom"}
                    onClick={() => setCustomTitle(DOCUMENT_TITLE_OPTIONS.includes(docTitle) ? "" : docTitle)}
                    className={`rounded-xl border-2 px-4 py-2 text-sm font-extrabold tracking-wide transition ${
                      titleChoice === "kustom" ? "border-brand bg-brand/5 text-brand" : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                    }`}
                  >
                    Kustom
                  </button>
                </div>
                {titleChoice === "kustom" && (
                  <Field label="Judul kustom (maksimal 20 karakter)">
                    <input
                      value={customTitle ?? docTitle}
                      maxLength={20}
                      onChange={(e) => { setCustomTitle(e.target.value); set("document_title", e.target.value.toUpperCase().slice(0, 20)); }}
                      placeholder="cth. FAKTUR PENJUALAN"
                      className={`${inputCls} font-bold uppercase`}
                    />
                  </Field>
                )}
                <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
                  <div className="flex items-start justify-between gap-4 border-b-4 border-navy-700 pb-3">
                    <div className="min-w-0">
                      <p className="text-base font-extrabold tracking-tight text-navy-700 dark:text-slate-50">{form.business_name || "GTG COMPUTER"}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{form.address || "Jl. Bima Sena, Badung, Bali"}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`${docTitle.length <= 8 ? "text-lg" : docTitle.length <= 12 ? "text-base" : "text-sm"} font-extrabold tracking-wide text-brand`}>{docTitle}</p>
                      <p className="font-mono text-xs font-bold text-navy-700 dark:text-slate-50">{invoiceNoLabel(nextNo)}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">Pratinjau kepala invoice</p>
                </div>
                <ErrorBox text={titleError} />
                {titleSaved && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Judul dokumen tersimpan.</p>}
                <Btn type="submit" variant="navy" disabled={titleBusy} className="w-full py-3">
                  <FileText className="h-4 w-4" /> {titleBusy ? "Menyimpan…" : "Simpan Judul Dokumen"}
                </Btn>
              </form>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-5">
        <CardHeader title="Template Invoice" subtitle="Tampilan invoice di editor, detail, tautan publik, cetak, dan PDF. Data yang tampil sama, hanya gayanya yang berbeda." />
        <CardBody>
          <form onSubmit={submitTemplate} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label="Pilihan template invoice">
              {INVOICE_TEMPLATE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={invoiceTemplate === opt.value}
                  onClick={() => set("invoice_template", opt.value)}
                  className={`relative rounded-2xl border-2 bg-white dark:bg-slate-900 p-2.5 text-left transition ${
                    invoiceTemplate === opt.value ? "border-brand shadow-card" : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  {invoiceTemplate === opt.value && (
                    <span className="absolute -right-2 -top-2 z-10 flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-card">
                      <Check className="h-3 w-3" /> Terpilih
                    </span>
                  )}
                  <TemplateMini value={opt.value} />
                  <span className="mt-2 block text-sm font-extrabold text-navy-700 dark:text-slate-50">{opt.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-tight text-slate-400 dark:text-slate-500">{opt.hint}</span>
                </button>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-3 sm:p-4">
              <div className="mx-auto w-fit max-w-full" style={{ zoom: 0.72 } as CSSProperties}>
                <InvoicePreview
                  data={TEMPLATE_SAMPLE}
                  settings={{ ...form, invoice_template: invoiceTemplate }}
                  paper={previewPaper}
                />
              </div>
              <p className="mt-3 text-center text-xs text-slate-400 dark:text-slate-500">
                Pratinjau invoice contoh template {INVOICE_TEMPLATE_OPTIONS.find((o) => o.value === invoiceTemplate)?.label} ({previewPaper}),
                cap mengikuti pengaturan cap saat ini. Klik Simpan agar berlaku untuk semua invoice.
              </p>
            </div>

            <ErrorBox text={templateError} />
            {templateSaved && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Template invoice tersimpan.</p>}
            <Btn type="submit" variant="navy" disabled={templateBusy} className="w-full py-3 sm:w-auto sm:px-8">
              <LayoutTemplate className="h-4 w-4" /> {templateBusy ? "Menyimpan…" : "Simpan Template Invoice"}
            </Btn>
          </form>
        </CardBody>
      </Card>

      <Card className="mt-5">
        <CardHeader title="Cap Stempel Invoice" subtitle="Cap tampil di invoice, tautan publik, cetak, dan PDF. Pratinjau berubah langsung saat diubah." />
        <CardBody>
          <form onSubmit={submitStamp} className="grid min-w-0 items-start gap-6 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)]">
            <div>
              <StampInvoiceMock stamp={stamp} />
              <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-500">
                {!stamp.enabled
                  ? "Cap disembunyikan dari invoice"
                  : stamp.layer === "belakang"
                    ? "Pratinjau watermark transparan di belakang teks invoice"
                    : "Pratinjau posisi cap pada invoice (catatan kaki kiri, total kanan)"}
              </p>
              <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Tampilkan cap di invoice</span>
                <input
                  type="checkbox"
                  checked={stamp.enabled}
                  onChange={(e) => set("stamp_enabled", e.target.checked ? "true" : "false")}
                  className="h-5 w-5 shrink-0 accent-[#2563EB]"
                />
              </label>
            </div>

            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">Gaya cap</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {STAMP_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => set("stamp_style", opt.value)}
                      aria-pressed={stamp.style === opt.value}
                      className={`flex flex-col items-center gap-1 rounded-2xl border-2 bg-white dark:bg-slate-900 px-2 py-2.5 transition ${
                        stamp.style === opt.value ? "border-brand shadow-card" : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                      }`}
                    >
                      <Stamp config={{ ...stamp, style: opt.value as StampStyle, enabled: true, opacity: 0.85 }} size={72} />
                      <span className="text-sm font-extrabold text-navy-700 dark:text-slate-50">{opt.label}</span>
                      <span className="text-center text-[11px] leading-tight text-slate-400 dark:text-slate-500">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">Warna tinta</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {STAMP_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      title={preset.name}
                      aria-label={`Warna ${preset.name}`}
                      aria-pressed={stamp.color.toLowerCase() === preset.value.toLowerCase()}
                      onClick={() => set("stamp_color", preset.value)}
                      className={`h-9 w-9 rounded-full transition ${
                        stamp.color.toLowerCase() === preset.value.toLowerCase()
                          ? "ring-2 ring-navy-700 ring-offset-2"
                          : "ring-1 ring-slate-300 hover:ring-slate-400"
                      }`}
                      style={{ backgroundColor: preset.value }}
                    />
                  ))}
                  <label className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 px-2.5 py-1.5">
                    <input
                      type="color"
                      value={stamp.color}
                      onChange={(e) => set("stamp_color", e.target.value)}
                      className="h-7 w-9 cursor-pointer bg-transparent"
                      aria-label="Pilih warna bebas"
                    />
                    <span className="font-mono text-xs font-bold uppercase text-slate-600 dark:text-slate-300">{stamp.color}</span>
                  </label>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Teks atas">
                  <input
                    value={form.stamp_top ?? ""}
                    maxLength={26}
                    onChange={(e) => set("stamp_top", e.target.value)}
                    placeholder={form.business_name || "GTG COMPUTER"}
                    className={inputCls}
                  />
                </Field>
                <Field label="Teks bawah">
                  <input
                    value={form.stamp_bottom ?? ""}
                    maxLength={26}
                    onChange={(e) => set("stamp_bottom", e.target.value)}
                    placeholder="Badung • Bali"
                    className={inputCls}
                  />
                </Field>
                <Field label="Teks tengah">
                  <input
                    value={form.stamp_center ?? ""}
                    maxLength={10}
                    onChange={(e) => set("stamp_center", e.target.value)}
                    placeholder="GTG"
                    className={inputCls}
                  />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-slate-400 dark:text-slate-500">
                Teks atas/bawah maksimal 26 karakter agar melengkung rapi mengikuti lingkaran; teks tengah maksimal 10 karakter.
                Kosongkan teks atas untuk mengikuti nama usaha.
              </p>

              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">Lapisan cap</p>
                <div className="grid gap-2.5 sm:grid-cols-2" role="group" aria-label="Lapisan cap">
                  {STAMP_LAYER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={stamp.layer === opt.value}
                      onClick={() => setStampLayer(opt.value)}
                      className={`rounded-2xl border-2 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-left transition ${
                        stamp.layer === opt.value ? "border-brand shadow-card" : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                      }`}
                    >
                      <span className="block text-sm font-extrabold text-navy-700 dark:text-slate-50">{opt.label}</span>
                      <span className="mt-0.5 block text-[11px] leading-tight text-slate-400 dark:text-slate-500">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="stamp-opacity" className="mb-1 flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Transparansi cap
                  <span className="font-mono text-xs text-slate-400 dark:text-slate-500">{Math.round(stamp.opacity * 100)}%</span>
                </label>
                <input
                  id="stamp-opacity"
                  type="range" min={5} max={100} step={1}
                  value={Math.round(stamp.opacity * 100)}
                  onChange={(e) => {
                    setOpacityTouched(true);
                    set("stamp_opacity", (Number(e.target.value) / 100).toFixed(2));
                  }}
                  className="w-full accent-[#2563EB]"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  100% = tinta paling pekat. Untuk watermark di belakang teks, umumnya 10–25% agar teks tetap terbaca;
                  cap asli di atas teks biasanya 85%.
                </p>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">Posisi cap</p>
                <div className="inline-flex rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-1" role="group" aria-label="Posisi cap">
                  {STAMP_POSITION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={stamp.position === opt.value}
                      onClick={() => set("stamp_position", opt.value)}
                      className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${
                        stamp.position === opt.value ? "bg-navy-700 text-white" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">
                  {stamp.layer === "belakang"
                    ? "Posisi horizontal watermark pada lembar invoice (vertikal di tengah lembar). Ukuran besar tetap terpotong rapi di tepi kertas."
                    : "Kiri adalah posisi bawaan di sisi catatan kaki. Tengah/kanan dapat menimpa angka total — geser dengan slider bila perlu."}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="stamp-offset-x" className="mb-1 flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Geser kiri–kanan <span className="font-mono text-xs text-slate-400 dark:text-slate-500">{stamp.offsetX}px</span>
                  </label>
                  <input
                    id="stamp-offset-x"
                    type="range" min={-60} max={60} step={1}
                    value={stamp.offsetX}
                    onChange={(e) => set("stamp_offset_x", e.target.value)}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="stamp-offset-y" className="mb-1 flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Geser atas–bawah <span className="font-mono text-xs text-slate-400 dark:text-slate-500">{stamp.offsetY}px</span>
                  </label>
                  <input
                    id="stamp-offset-y"
                    type="range" min={-60} max={60} step={1}
                    value={stamp.offsetY}
                    onChange={(e) => set("stamp_offset_y", e.target.value)}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="stamp-size" className="mb-1 flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Ukuran cap <span className="font-mono text-xs text-slate-400 dark:text-slate-500">{stamp.size}px</span>
                  </label>
                  <input
                    id="stamp-size"
                    type="range" min={80} max={180} step={2}
                    value={stamp.size}
                    onChange={(e) => set("stamp_size", e.target.value)}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <Btn
                  type="button"
                  variant="outline"
                  onClick={() => {
                    set("stamp_position", STAMP_DEFAULTS.stamp_position);
                    set("stamp_offset_x", STAMP_DEFAULTS.stamp_offset_x);
                    set("stamp_offset_y", STAMP_DEFAULTS.stamp_offset_y);
                    set("stamp_size", STAMP_DEFAULTS.stamp_size);
                  }}
                >
                  <RotateCcw className="h-4 w-4" /> Reset Posisi
                </Btn>
              </div>

              <ErrorBox text={stampError} />
              {stampSaved && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Cap stempel tersimpan.</p>}
              <Btn type="submit" variant="navy" disabled={stampBusy} className="w-full py-3 sm:w-auto sm:px-8">
                <StampIcon className="h-4 w-4" /> {stampBusy ? "Menyimpan…" : "Simpan Cap Stempel"}
              </Btn>
            </div>
          </form>
        </CardBody>
      </Card>
    </Shell>
  );
}
