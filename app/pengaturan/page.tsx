"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Stamp as StampIcon, Wrench } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Stamp, stampFromSettings } from "../../components/Stamp";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, inputCls, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import { STAMP_COLOR_PRESETS, STAMP_DEFAULTS, STAMP_STYLE_OPTIONS, type StampStyle } from "../../lib/types";
import { invoiceNoLabel } from "../../lib/utils";

const STAMP_KEYS = ["stamp_enabled", "stamp_style", "stamp_color", "stamp_top", "stamp_bottom", "stamp_center"];

export default function PengaturanPage() {
  const { db, user, saveSettings } = useStore();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stampSaved, setStampSaved] = useState(false);
  const [stampError, setStampError] = useState("");
  const [stampBusy, setStampBusy] = useState(false);

  useEffect(() => { setForm(db.settings); }, [db.settings]);

  if (user && user.role !== "admin") {
    return <Shell><PageTitle title="Pengaturan" /><Card><Empty text="Menu ini khusus Admin." /></Card></Shell>;
  }

  const nextNo = Math.max(90, ...db.invoices.map((i) => i.no)) + 1;
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const stamp = stampFromSettings({ ...STAMP_DEFAULTS, ...form });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await saveSettings(form);
    setBusy(false);
    if (res.ok) { setSaved(true); setTimeout(() => setSaved(false), 3000); }
    else setError(res.error || "Gagal menyimpan pengaturan.");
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
      <PageTitle title="Pengaturan" subtitle="Profil usaha dan nota." />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Profil Usaha & Nota" />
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
                <Field label="Nomor nota berikutnya">
                  <input disabled value={invoiceNoLabel(nextNo)} className={`${inputCls} bg-slate-50 text-slate-500`} />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-slate-400">Nomor nota otomatis berurutan dari database dan tidak dapat diubah dari sini agar tidak bentrok.</p>
              <Field label="Info transfer (tampil di nota)"><textarea rows={2} value={form.bank_info || ""} onChange={(e) => set("bank_info", e.target.value)} className={inputCls} placeholder="cth. Transfer BCA 1234567890 a.n. Diyan Santoso" /></Field>
              <Field label="Catatan kaki nota"><textarea rows={3} value={form.invoice_footer || ""} onChange={(e) => set("invoice_footer", e.target.value)} className={inputCls} /></Field>
              <ErrorBox text={error} />
              {saved && <p className="text-sm font-semibold text-emerald-600">Pengaturan tersimpan.</p>}
              <Btn type="submit" variant="navy" disabled={busy} className="w-full py-3">{busy ? "Menyimpan…" : "Simpan Pengaturan"}</Btn>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Jasa & Daftar Harga" subtitle="Katalog jasa sekarang dikelola di menu tersendiri." />
          <CardBody className="space-y-4">
            <p className="text-sm text-slate-600">
              Tambah, edit, dan nonaktifkan jasa (mis. Service CCTV) lewat menu <b>Jasa</b> —
              lengkap dengan kategori, satuan, dan deskripsi yang tampil di nota.
            </p>
            <Link href="/jasa" className="inline-flex items-center gap-2 rounded-xl bg-navy-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-navy-600">
              <Wrench className="h-4 w-4" /> Kelola jasa di menu Jasa <ArrowRight className="h-4 w-4" />
            </Link>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Cap Stempel Nota" subtitle="Cap tampil di nota, tautan publik, cetak, dan PDF. Pratinjau berubah langsung saat diubah." />
        <CardBody>
          <form onSubmit={submitStamp} className="grid items-start gap-6 md:grid-cols-[220px_1fr]">
            <div>
              <div className="flex min-h-[220px] items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-4">
                <div className={stamp.enabled ? "" : "opacity-25"}>
                  <Stamp config={stamp} size={168} />
                </div>
              </div>
              <p className="mt-2 text-center text-xs text-slate-400">
                {stamp.enabled ? "Pratinjau cap pada nota" : "Cap disembunyikan dari nota"}
              </p>
              <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5">
                <span className="text-sm font-semibold text-slate-700">Tampilkan cap di nota</span>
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
                <p className="mb-1.5 text-sm font-semibold text-slate-700">Gaya cap</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {STAMP_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => set("stamp_style", opt.value)}
                      aria-pressed={stamp.style === opt.value}
                      className={`flex flex-col items-center gap-1 rounded-2xl border-2 bg-white px-2 py-2.5 transition ${
                        stamp.style === opt.value ? "border-brand shadow-card" : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <Stamp config={{ ...stamp, style: opt.value as StampStyle, enabled: true }} size={72} />
                      <span className="text-sm font-extrabold text-navy-700">{opt.label}</span>
                      <span className="text-center text-[11px] leading-tight text-slate-400">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-700">Warna tinta</p>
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
                  <label className="flex items-center gap-2 rounded-xl border border-slate-300 px-2.5 py-1.5">
                    <input
                      type="color"
                      value={stamp.color}
                      onChange={(e) => set("stamp_color", e.target.value)}
                      className="h-7 w-9 cursor-pointer bg-transparent"
                      aria-label="Pilih warna bebas"
                    />
                    <span className="font-mono text-xs font-bold uppercase text-slate-600">{stamp.color}</span>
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
              <p className="-mt-2 text-xs text-slate-400">
                Teks atas/bawah maksimal 26 karakter agar melengkung rapi mengikuti lingkaran; teks tengah maksimal 10 karakter.
                Kosongkan teks atas untuk mengikuti nama usaha.
              </p>

              <ErrorBox text={stampError} />
              {stampSaved && <p className="text-sm font-semibold text-emerald-600">Cap stempel tersimpan.</p>}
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
