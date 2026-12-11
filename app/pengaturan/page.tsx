"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Wrench } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, inputCls, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import { invoiceNoLabel } from "../../lib/utils";

export default function PengaturanPage() {
  const { db, user, saveSettings } = useStore();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setForm(db.settings); }, [db.settings]);

  if (user && user.role !== "admin") {
    return <Shell><PageTitle title="Pengaturan" /><Card><Empty text="Menu ini khusus Admin." /></Card></Shell>;
  }

  const nextNo = Math.max(90, ...db.invoices.map((i) => i.no)) + 1;
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await saveSettings(form);
    setBusy(false);
    if (res.ok) { setSaved(true); setTimeout(() => setSaved(false), 3000); }
    else setError(res.error || "Gagal menyimpan pengaturan.");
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
    </Shell>
  );
}
