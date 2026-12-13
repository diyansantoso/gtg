"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2, Upload } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Stamp, stampFromSettings } from "../../components/Stamp";
import { DocumentHeader, DocumentKop, KOP_DESIGNS, kopDesign, kopShow, type KopDesign } from "../../components/Brand";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, FormActions, inputCls, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import { clearAllCaches } from "../../lib/cache";
import { invoiceNoLabel } from "../../lib/utils";

const PROFILE_KEYS = ["business_name", "address", "whatsapp", "phone", "email", "invoice_footer",
  "kop_design", "kop_show_logo", "kop_show_tagline", "kop_show_address", "kop_show_whatsapp", "kop_show_phone", "kop_show_email"];

const KOP_TOGGLES: { key: string; label: string; fallback: boolean }[] = [
  { key: "kop_show_logo", label: "Logo (desain A & C)", fallback: true },
  { key: "kop_show_tagline", label: "Tagline IT Support Canggu, Bali", fallback: true },
  { key: "kop_show_address", label: "Alamat", fallback: false },
  { key: "kop_show_whatsapp", label: "WhatsApp", fallback: true },
  { key: "kop_show_phone", label: "Telepon", fallback: false },
  { key: "kop_show_email", label: "Email", fallback: false },
];
const PAYMENT_KEYS = ["bank_name", "bank_account", "bank_holder"];

/** Kecilkan gambar cap ke maks 384px, transparansi PNG dipertahankan. */
async function stampFileToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gambar tidak bisa dibaca."));
      el.src = url;
    });
    const scale = Math.min(1, 384 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function PengaturanPage() {
  const { db, user, saveSettings } = useStore();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setForm(db.settings); }, [db.settings]);

  if (user && user.role !== "admin") {
    return <Shell><PageTitle title="Pengaturan" /><Card><Empty text="Menu ini khusus Admin." /></Card></Shell>;
  }

  const nextNo = Math.max(90, ...db.invoices.map((i) => i.no)) + 1;
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const stamp = stampFromSettings(form);
  const hasCustomStamp = Boolean(stamp.image);

  async function save(keys: string[], label: string) {
    setBusy(label); setError("");
    const patch: Record<string, string> = {};
    keys.forEach((k) => { patch[k] = form[k] ?? ""; });
    const res = await saveSettings(patch);
    setBusy("");
    if (res.ok) { setSaved(label); setTimeout(() => setSaved(""), 3000); }
    else setError(res.error || "Gagal menyimpan pengaturan.");
  }

  async function onStampFile(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|webp)$/.test(file.type)) {
      setError("Cap harus gambar PNG transparan (atau WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Ukuran gambar cap maksimal 5 MB.");
      return;
    }
    setBusy("cap"); setError("");
    try {
      const dataUrl = await stampFileToDataUrl(file);
      if (dataUrl.length > 600_000) throw new Error("Gambar cap terlalu besar setelah dikecilkan. Pakai PNG yang lebih sederhana.");
      const res = await saveSettings({ stamp_image: dataUrl });
      if (!res.ok) throw new Error(res.error || "Gagal menyimpan cap.");
      setSaved("cap"); setTimeout(() => setSaved(""), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah cap.");
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeStamp() {
    setBusy("cap"); setError("");
    const res = await saveSettings({ stamp_image: "" });
    setBusy("");
    if (res.ok) { setSaved("cap"); setTimeout(() => setSaved(""), 3000); }
    else setError(res.error || "Gagal menghapus cap unggahan.");
  }

  async function pickDesign(id: KopDesign) {
    set("kop_design", id);
    setBusy("kop"); setError("");
    const res = await saveSettings({ kop_design: id });
    setBusy("");
    if (res.ok) { setSaved("kop"); setTimeout(() => setSaved(""), 3000); }
    else setError(res.error || "Gagal menyimpan desain kop.");
  }

  return (
    <Shell>
      <PageTitle title="Pengaturan" subtitle="Profil usaha, cap stempel, dan pembayaran." />
      <ErrorBox text={error} />
      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="Profil Usaha" subtitle="Nama, WhatsApp, alamat, email." />
          <CardBody>
            <form onSubmit={(e) => { e.preventDefault(); void save(PROFILE_KEYS, "profil"); }} className="space-y-4">
              <Field label="Nama usaha"><input value={form.business_name || ""} onChange={(e) => set("business_name", e.target.value)} className={inputCls} /></Field>
              <Field label="Alamat" optional><textarea rows={2} value={form.address || ""} onChange={(e) => set("address", e.target.value)} className={inputCls} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="WhatsApp" optional><input value={form.whatsapp || ""} onChange={(e) => set("whatsapp", e.target.value)} className={inputCls} /></Field>
                <Field label="Telepon" optional><input value={form.phone || ""} onChange={(e) => set("phone", e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Email" optional><input type="email" value={form.email || ""} onChange={(e) => set("email", e.target.value)} className={inputCls} /></Field>
              <Field label="Nomor invoice berikutnya">
                <input disabled value={invoiceNoLabel(nextNo)} className={`${inputCls} bg-slate-50 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400`} />
              </Field>
              <p className="-mt-2 text-xs text-slate-400 dark:text-slate-500">Nomor invoice otomatis berurutan dari database dan tidak dapat diubah dari sini agar tidak bentrok.</p>
              <Field label="Catatan kaki invoice" optional><textarea rows={2} value={form.invoice_footer || ""} onChange={(e) => set("invoice_footer", e.target.value)} className={inputCls} /></Field>
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                <p className="text-sm font-bold text-navy-700 dark:text-slate-50">Kop Surat Dokumen</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Klik desain untuk pratinjau dan langsung dipakai di Invoice, RAB, dan Tanda Terima. Switch di bawah mengatur baris yang tampil.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Desain kop surat">
                  {KOP_DESIGNS.map((d) => {
                    const active = kopDesign(form) === d.id;
                    return (
                      <button key={d.id} type="button" role="radio" aria-checked={active} disabled={busy === "kop"}
                        onClick={() => void pickDesign(d.id)}
                        className={`min-h-[48px] rounded-xl border-2 p-3 text-left transition ${active ? "border-teal-600 bg-teal-50/60 dark:bg-teal-500/10" : "border-slate-200 hover:border-slate-300 dark:border-slate-700"}`}>
                        <span className="flex items-center justify-between gap-2 text-sm font-bold text-navy-700 dark:text-slate-50">
                          {d.label}
                          {active && <span className="shrink-0 text-xs font-bold text-teal-600">✓ Dipakai</span>}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{d.desc}</span>
                        <span className="mt-2 block overflow-hidden rounded-lg bg-white p-2 ring-1 ring-slate-200">
                          <DocumentKop settings={{ ...form, kop_design: d.id }} compact />
                        </span>
                      </button>
                    );
                  })}
                </div>
                {saved === "kop" && <p className="mt-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">Desain kop tersimpan dan dipakai semua dokumen.</p>}
                <div className="mt-3 space-y-2">
                  {KOP_TOGGLES.map((t) => {
                    const on = kopShow(form, t.key, t.fallback);
                    return (
                      <button key={t.key} type="button" role="switch" aria-checked={on}
                        onClick={() => set(t.key, on ? "false" : "true")}
                        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t.label}</span>
                        <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-600"}`}>
                          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 overflow-x-auto rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <div className="min-w-[420px]">
                    <DocumentHeader settings={form} title="INVOICE" number="INV/00095"
                      lines={["Tanggal: 13 Desember 2026", "Jatuh Tempo: 20 Desember 2026"]} />
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">Pratinjau kepala dokumen. Switch Logo berlaku desain A &amp; C; desain B &amp; D memang tanpa logo. Switch tersimpan lewat tombol Simpan Profil.</p>
              </div>
              {saved === "profil" && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Profil usaha tersimpan.</p>}
              <FormActions inModal={false}><Btn type="submit" variant="navy" disabled={busy === "profil"} className="flex-1">{busy === "profil" ? "Menyimpan…" : "Simpan Profil"}</Btn></FormActions>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Cap Stempel" subtitle="Bawaan cap GTG COMPUTER sekarang. Upload cap sendiri untuk menggantikannya di invoice dan RAB." />
            <CardBody className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white dark:border-slate-700">
                  <Stamp config={{ ...stamp, enabled: true, top: "GTG COMPUTER", bottom: "Canggu, Bali", center: "G" }} size={96} />
                </div>
                <div className="min-w-0 text-sm text-slate-600 dark:text-slate-300">
                  <p className="font-bold text-navy-700 dark:text-slate-50">{hasCustomStamp ? "Cap unggahan sendiri" : "Cap bawaan"}</p>
                  <p className="mt-1">{hasCustomStamp
                    ? "Cap ini tampil di invoice dan RAB, termasuk tautan publik dan PDF."
                    : "Belum ada cap unggahan. Upload PNG transparan bila punya cap sendiri."}</p>
                </div>
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/webp" className="hidden"
                onChange={(e) => void onStampFile(e.target.files?.[0])} />
              <div className="flex flex-wrap gap-2">
                <Btn type="button" variant="navy" disabled={busy === "cap"} onClick={() => fileRef.current?.click()}>
                  <Upload className="h-4 w-4" /> {busy === "cap" ? "Mengunggah…" : "Upload cap sendiri (PNG transparan)"}
                </Btn>
                {hasCustomStamp && (
                  <Btn type="button" variant="outline" disabled={busy === "cap"} onClick={() => void removeStamp()}>
                    <Trash2 className="h-4 w-4" /> Hapus
                  </Btn>
                )}
                {hasCustomStamp && (
                  <Btn type="button" variant="outline" disabled={busy === "cap"} onClick={() => void removeStamp()}>
                    <RotateCcw className="h-4 w-4" /> Kembali ke bawaan
                  </Btn>
                )}
              </div>
              {saved === "cap" && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Cap stempel tersimpan.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Pembayaran" subtitle="Bank, nomor rekening, atas nama. Tampil di ketentuan pembayaran invoice." />
            <CardBody>
              <form onSubmit={(e) => { e.preventDefault(); void save(PAYMENT_KEYS, "pembayaran"); }} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Bank" optional><input value={form.bank_name || ""} onChange={(e) => set("bank_name", e.target.value)} className={inputCls} placeholder="cth. CIMB Niaga" /></Field>
                  <Field label="Nomor rekening" optional><input inputMode="numeric" value={form.bank_account || ""} onChange={(e) => set("bank_account", e.target.value)} className={inputCls} placeholder="cth. 704445217500" /></Field>
                </div>
                <Field label="Atas nama" optional><input value={form.bank_holder || ""} onChange={(e) => set("bank_holder", e.target.value)} className={inputCls} placeholder="cth. Diyan Santoso" /></Field>
                {!form.bank_name && !form.bank_account && form.bank_info && (
                  <p className="text-xs text-slate-400 dark:text-slate-500">Info transfer lama masih dipakai: {form.bank_info}. Isi tiga kolom di atas untuk menggantikannya.</p>
                )}
                {saved === "pembayaran" && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Pembayaran tersimpan.</p>}
                <FormActions inModal={false}><Btn type="submit" variant="navy" disabled={busy === "pembayaran"} className="flex-1">{busy === "pembayaran" ? "Menyimpan…" : "Simpan Pembayaran"}</Btn></FormActions>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Cache Aplikasi" subtitle="Cache membuat aplikasi cepat dibuka dan otomatis diperbarui tiap ada update. Bersihkan bila tampilan terasa aneh; sesi login tidak ikut terhapus." />
            <CardBody className="space-y-3">
              <Btn type="button" variant="outline" disabled={busy === "cache"}
                onClick={async () => {
                  setBusy("cache");
                  await clearAllCaches();
                  window.location.reload();
                }}>
                <Trash2 className="h-4 w-4" /> {busy === "cache" ? "Membersihkan…" : "Bersihkan Cache"}
              </Btn>
            </CardBody>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
