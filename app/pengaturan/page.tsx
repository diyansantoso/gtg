"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2, Upload } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Stamp, stampFromSettings } from "../../components/Stamp";
import { DEFAULT_TAGLINE, DocumentHeader, DocumentKop, KOP_DESIGNS, KopLogo, kopDesign, kopShow, type KopDesign } from "../../components/Brand";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, FormActions, inputCls, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import { clearAllCaches } from "../../lib/cache";
import { invoiceNoLabel, parseLegacyBankInfo } from "../../lib/utils";
import { IMAGE_PRESETS, compressImageToDataUrl, prepareLogoDataUrl } from "../../lib/imageCompression";
import { LOGO_ACCEPT, hasCustomLogo as isCustomLogo } from "../../lib/logo";
import { isRegistrationOpen } from "../../lib/registration";
import { OwnAccountSettings } from "../../components/OwnAccountSettings";
import { ThemePreference } from "../../components/ThemePreference";

const PROFILE_KEYS = ["business_name", "tagline", "address", "whatsapp", "phone", "email", "invoice_footer",
  "kop_design", "kop_show_logo", "kop_show_tagline", "kop_show_address", "kop_show_whatsapp", "kop_show_phone", "kop_show_email"];

const KOP_TOGGLES: { key: string; label: string; fallback: boolean }[] = [
  { key: "kop_show_logo", label: "Logo (desain A & C)", fallback: true },
  { key: "kop_show_tagline", label: "Tagline", fallback: true },
  { key: "kop_show_address", label: "Alamat", fallback: false },
  { key: "kop_show_whatsapp", label: "WhatsApp", fallback: true },
  { key: "kop_show_phone", label: "Telepon", fallback: false },
  { key: "kop_show_email", label: "Email", fallback: false },
];
const PAYMENT_KEYS = ["bank_name", "bank_account", "bank_holder"];

export default function PengaturanPage() {
  const { db, user, saveSettings } = useStore();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [sectionError, setSectionError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [pendingLogo, setPendingLogo] = useState<{ dataUrl: string; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  // Kunci yang sedang diedit pengguna: data yang dimuat ulang dari
  // server tidak boleh menimpa ketikan yang belum tersimpan.
  const dirtyRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setForm((prev) => {
      const next = { ...prev };
      Object.entries(db.settings).forEach(([key, value]) => {
        if (!dirtyRef.current.has(key)) next[key] = value;
      });
      // Kolom pembayaran baru yang masih kosong diisi dari info
      // transfer lama (bank_info) agar langsung bisa diedit,
      // bukan tampil placeholder seolah belum pernah diatur.
      const legacy = parseLegacyBankInfo(db.settings.bank_info);
      if (!dirtyRef.current.has("bank_name") && !(next.bank_name || "").trim()) next.bank_name = legacy.bankName;
      if (!dirtyRef.current.has("bank_account") && !(next.bank_account || "").trim()) next.bank_account = legacy.bankAccount;
      if (!dirtyRef.current.has("bank_holder") && !(next.bank_holder || "").trim()) next.bank_holder = legacy.bankHolder;
      return next;
    });
  }, [db.settings]);

  // Teknisi: Pengaturan versi terbatas — hanya nama user dan ganti
  // kata sandi akunnya sendiri. Pengaturan usaha, saklar
  // pendaftaran, cap, logo, dan pembayaran tetap admin saja dan
  // tidak dirender sama sekali untuk teknisi.
  if (user && user.role !== "admin") {
    return (
      <Shell>
        <PageTitle title="Pengaturan" subtitle="Profil akun, preferensi tampilan, nama user, dan kata sandi akun kamu sendiri." />
        <div className="space-y-5">
          <div id="profil"><ThemePreference user={user} /></div>
          <OwnAccountSettings />
        </div>
      </Shell>
    );
  }

  const nextNo = Math.max(90, ...db.invoices.map((i) => i.no)) + 1;
  const set = (key: string, value: string) => {
    dirtyRef.current.add(key);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const markClean = (keys: string[]) => keys.forEach((k) => dirtyRef.current.delete(k));
  const stamp = stampFromSettings(form);
  const hasCustomStamp = Boolean(stamp.image);
  const hasCustomLogo = isCustomLogo(form.logo_image);

  async function save(keys: string[], label: string) {
    setError("");
    setSectionError((s) => ({ ...s, [label]: "" }));
    const patch: Record<string, string> = {};
    keys.forEach((k) => { patch[k] = (form[k] ?? "").trim(); });
    if (label === "pembayaran") {
      const { bank_name, bank_account } = patch;
      if ((bank_name && !bank_account) || (!bank_name && bank_account)) {
        const msg = "Bank dan nomor rekening harus diisi berdua, atau kosongkan keduanya.";
        setSectionError((s) => ({ ...s, [label]: msg }));
        return;
      }
      if (bank_account && !/^[\d\s-]+$/.test(bank_account)) {
        const msg = "Nomor rekening hanya boleh berisi angka, spasi, dan tanda hubung.";
        setSectionError((s) => ({ ...s, [label]: msg }));
        return;
      }
      // Tiga kolom baru adalah sumber utama; info lama dibersihkan
      // agar invoice tidak lagi bergantung pada bank_info.
      patch.bank_info = "";
    }
    setBusy(label);
    const res = await saveSettings(patch);
    setBusy("");
    if (res.ok) {
      markClean([...keys, ...(label === "pembayaran" ? ["bank_info"] : [])]);
      setForm((f) => ({ ...f, ...patch }));
      setSaved(label); setTimeout(() => setSaved(""), 3000);
    } else {
      const msg = res.error || "Gagal menyimpan pengaturan.";
      setError(msg);
      setSectionError((s) => ({ ...s, [label]: msg }));
    }
  }

  /** Upload cap: dikompres otomatis (transparansi dipertahankan) sebelum disimpan. */
  async function onBrandFile(kind: "cap", file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|webp)$/.test(file.type)) {
      setError("Cap harus gambar PNG transparan (atau WebP).");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("Ukuran gambar cap maksimal 20 MB (akan dikompres otomatis).");
      return;
    }
    setBusy(kind); setError("");
    try {
      const dataUrl = await compressImageToDataUrl(file, IMAGE_PRESETS.stamp);
      if (dataUrl.length > 600_000) throw new Error("Gambar cap terlalu besar setelah dikompres. Pakai PNG yang lebih sederhana.");
      const res = await saveSettings({ stamp_image: dataUrl });
      if (!res.ok) throw new Error(res.error || "Gagal menyimpan cap.");
      markClean(["stamp_image"]);
      setSaved(kind); setTimeout(() => setSaved(""), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah cap.");
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  /**
   * Logo usaha: PNG/JPG/WebP/SVG maks 1 MB, dirasterkan menjadi PNG
   * aman, lalu ditampilkan sebagai pratinjau dulu. Logo baru hanya
   * dipakai aplikasi/kop/email sesudah admin menekan Simpan Logo.
   */
  async function onLogoFile(file: File | undefined) {
    if (!file) return;
    setBusy("logo"); setError(""); setSaved("");
    try {
      const dataUrl = await prepareLogoDataUrl(file);
      setPendingLogo({ dataUrl, name: file.name });
    } catch (e) {
      setPendingLogo(null);
      setError(e instanceof Error ? e.message : "Gagal mengunggah logo.");
    } finally {
      setBusy("");
      if (logoRef.current) logoRef.current.value = "";
    }
  }

  async function saveLogo() {
    if (!pendingLogo) return;
    setBusy("logo"); setError("");
    const res = await saveSettings({ logo_image: pendingLogo.dataUrl });
    setBusy("");
    if (res.ok) {
      markClean(["logo_image"]);
      setForm((f) => ({ ...f, logo_image: pendingLogo.dataUrl }));
      setPendingLogo(null);
      setSaved("logo"); setTimeout(() => setSaved(""), 3000);
    } else {
      setError(res.error || "Gagal menyimpan logo. Pratinjau tetap ada, coba simpan lagi.");
    }
  }

  async function removeLogo() {
    if (!confirm("Hapus logo unggahan dan kembali ke logo GTG bawaan? Logo aplikasi, kop dokumen, dan email berikutnya akan memakai logo bawaan.")) return;
    setBusy("logo"); setError("");
    const res = await saveSettings({ logo_image: "" });
    setBusy("");
    if (res.ok) {
      markClean(["logo_image"]);
      setForm((f) => ({ ...f, logo_image: "" }));
      setPendingLogo(null);
      setSaved("logo"); setTimeout(() => setSaved(""), 3000);
    } else setError(res.error || "Gagal menghapus logo unggahan.");
  }

  async function removeStamp() {
    setBusy("cap"); setError("");
    const res = await saveSettings({ stamp_image: "" });
    setBusy("");
    if (res.ok) { markClean(["stamp_image"]); setSaved("cap"); setTimeout(() => setSaved(""), 3000); }
    else setError(res.error || "Gagal menghapus cap unggahan.");
  }

  async function pickDesign(id: KopDesign) {
    set("kop_design", id);
    setBusy("kop"); setError("");
    const res = await saveSettings({ kop_design: id });
    setBusy("");
    if (res.ok) { markClean(["kop_design"]); setSaved("kop"); setTimeout(() => setSaved(""), 3000); }
    else setError(res.error || "Gagal menyimpan desain kop.");
  }

  /**
   * Saklar pendaftaran publik: langsung tersimpan saat diklik
   * (seperti pilihan desain kop). Bawaan terbuka; menutupnya
   * membuat halaman /daftar menampilkan "Pendaftaran Ditutup"
   * dan server menolak akun baru. Login/akun lama tidak berubah,
   * admin tetap bisa membuat pengguna dari menu Pengguna.
   */
  async function toggleRegistration() {
    const currentlyOpen = isRegistrationOpen(form.registration_open);
    if (currentlyOpen && !confirm(
      "Tutup pendaftaran akun baru?\n\n" +
      "Orang lain tidak bisa lagi mendaftar sendiri. Akun lama dan login tetap jalan, " +
      "dan kamu tetap bisa membuat pengguna dari menu Pengguna. Saklar ini bisa dibuka lagi kapan saja."
    )) return;
    const next = currentlyOpen ? "false" : "true";
    set("registration_open", next);
    setBusy("pendaftaran"); setError("");
    const res = await saveSettings({ registration_open: next });
    setBusy("");
    if (res.ok) { markClean(["registration_open"]); setSaved("pendaftaran"); setTimeout(() => setSaved(""), 3000); }
    else {
      set("registration_open", currentlyOpen ? "true" : "false");
      setError(res.error || "Gagal menyimpan saklar pendaftaran.");
    }
  }

  const registrationOpen = isRegistrationOpen(form.registration_open);

  return (
    <Shell>
      <PageTitle title="Pengaturan" subtitle="Profil usaha, logo, cap stempel, pembayaran, dan pendaftaran akun. Bot chat diatur di menu Bot AI." />
      <ErrorBox text={error} />
      <div className="grid items-start gap-5 md:grid-cols-2 xl:gap-6">
        <Card>
          <CardHeader title="Profil Usaha" subtitle="Nama, WhatsApp, alamat, email." />
          <CardBody>
            <form onSubmit={(e) => { e.preventDefault(); void save(PROFILE_KEYS, "profil"); }} className="space-y-4">
              <Field label="Nama usaha"><input value={form.business_name || ""} onChange={(e) => set("business_name", e.target.value)} className={inputCls} /></Field>
              <Field label="Tagline kop surat" optional><input value={form.tagline ?? DEFAULT_TAGLINE} onChange={(e) => set("tagline", e.target.value)} className={inputCls} placeholder={DEFAULT_TAGLINE} /></Field>
              <p className="-mt-2 text-xs text-slate-400 dark:text-slate-500">Tampil di bawah nama usaha pada kop Invoice, RAB, dan Tanda Terima. Kosongkan untuk kembali ke bawaan; sembunyikan lewat switch Tagline di Kop Surat Dokumen.</p>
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
              {saved === "profil" && <p role="status" className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Profil usaha tersimpan.</p>}
              <ErrorBox text={sectionError.profil || ""} />
              <FormActions inModal={false}><Btn type="submit" variant="navy" disabled={busy === "profil"} className="flex-1">{busy === "profil" ? "Menyimpan…" : "Simpan Profil"}</Btn></FormActions>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Logo Usaha" subtitle="Satu logo untuk aplikasi, kop Invoice/RAB/Tanda Terima, dan email dokumen. Bawaan logo GTG COMPUTER sekarang." />
            <CardBody className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white dark:border-slate-700">
                  <KopLogo settings={pendingLogo ? { ...form, logo_image: pendingLogo.dataUrl } : form} size={72} />
                </div>
                <div className="min-w-0 text-sm text-slate-600 dark:text-slate-300">
                  <p className="font-bold text-navy-700 dark:text-slate-50">{pendingLogo ? "Pratinjau logo baru" : hasCustomLogo ? "Logo unggahan sendiri" : "Logo bawaan"}</p>
                  <p className="mt-1">{pendingLogo
                    ? `${pendingLogo.name} sudah diproses menjadi PNG aman. Periksa pratinjau ini, lalu tekan Simpan Logo untuk memakainya di aplikasi, kop dokumen desain A & C, tautan publik, Print/Unduh, dan email berikutnya.`
                    : hasCustomLogo
                      ? "Logo ini tampil di aplikasi, kop Invoice/RAB/Tanda Terima (desain A & C), tautan publik, Print/Unduh, dan email dokumen."
                      : "Belum ada logo unggahan. Unggah PNG, JPG, WebP, atau SVG maksimal 1 MB; PNG transparan paling rapi. SVG dirasterkan menjadi PNG aman sebelum disimpan."}</p>
                </div>
              </div>
              <input ref={logoRef} type="file" accept={LOGO_ACCEPT} className="hidden"
                onChange={(e) => void onLogoFile(e.target.files?.[0])} />
              <div className="flex flex-wrap gap-2">
                <Btn type="button" variant="navy" disabled={busy === "logo"} onClick={() => logoRef.current?.click()}>
                  <Upload className="h-4 w-4" /> {busy === "logo" ? "Memproses…" : pendingLogo ? "Ganti berkas logo" : "Unggah logo (PNG/JPG/WebP/SVG)"}
                </Btn>
                {pendingLogo && (
                  <Btn type="button" variant="navy" disabled={busy === "logo"} onClick={() => void saveLogo()}>
                    {busy === "logo" ? "Menyimpan…" : "Simpan Logo"}
                  </Btn>
                )}
                {pendingLogo && (
                  <Btn type="button" variant="outline" disabled={busy === "logo"} onClick={() => setPendingLogo(null)}>
                    Batal
                  </Btn>
                )}
                {!pendingLogo && hasCustomLogo && (
                  <Btn type="button" variant="outline" disabled={busy === "logo"} onClick={() => void removeLogo()}>
                    <RotateCcw className="h-4 w-4" /> Hapus, kembali ke bawaan
                  </Btn>
                )}
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500">Maksimal 1 MB. Logo persegi atau mendekati persegi tampil paling rapi; gambar tidak dipotong, hanya diperkecil maks 512px dan disimpan sebagai PNG.</p>
              {saved === "logo" && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Logo usaha tersimpan.</p>}
            </CardBody>
          </Card>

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
                onChange={(e) => void onBrandFile("cap", e.target.files?.[0])} />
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
                {form.bank_info && (
                  <p className="text-xs text-slate-400 dark:text-slate-500">Tiga kolom di atas diisi otomatis dari info transfer lama dan bisa langsung diedit. Tekan Simpan Pembayaran agar tersimpan sebagai bank, nomor rekening, dan atas nama.</p>
                )}
                {saved === "pembayaran" && <p role="status" className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Pembayaran tersimpan.</p>}
                <ErrorBox text={sectionError.pembayaran || ""} />
                <FormActions inModal={false}><Btn type="submit" variant="navy" disabled={busy === "pembayaran"} className="flex-1">{busy === "pembayaran" ? "Menyimpan…" : "Simpan Pembayaran"}</Btn></FormActions>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Pendaftaran Akun Baru" subtitle="Saklar pendaftaran publik di halaman /daftar. Bawaan terbuka; tutup bila tidak ingin orang lain mendaftar sendiri." />
            <CardBody className="space-y-3">
              <button type="button" role="switch" aria-checked={registrationOpen}
                disabled={busy === "pendaftaran"}
                onClick={() => void toggleRegistration()}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-2 text-left hover:bg-slate-50 disabled:opacity-60 dark:hover:bg-slate-800/60">
                <span>
                  <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Pendaftaran publik</span>
                  <span className={`mt-0.5 block text-xs font-bold ${registrationOpen ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                    {busy === "pendaftaran" ? "Menyimpan…" : registrationOpen ? "Terbuka — siapa pun bisa daftar, lalu menunggu persetujuanmu" : "Ditutup — akun baru hanya bisa dibuat admin"}
                  </span>
                </span>
                <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${registrationOpen ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-600"}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${registrationOpen ? "left-6" : "left-1"}`} />
                </span>
              </button>
              <p className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">
                Saat ditutup, halaman /daftar menampilkan &quot;Pendaftaran Ditutup&quot; dan server menolak
                akun baru walaupun formulir dilewati. Login dan akun lama tidak terpengaruh.
                Kamu tetap bisa membuat pengguna kapan pun dari menu Pengguna.
                Saklar langsung tersimpan saat diklik.
              </p>
              {saved === "pendaftaran" && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Saklar pendaftaran tersimpan: {registrationOpen ? "terbuka" : "ditutup"}.</p>}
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
      <div className="mt-5 grid items-start gap-5 md:grid-cols-2 xl:gap-6">
        <div id="profil"><ThemePreference user={user!} /></div>
        <OwnAccountSettings />
      </div>
    </Shell>
  );
}
