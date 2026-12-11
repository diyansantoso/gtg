"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, inputCls, Modal, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import type { Service } from "../../lib/types";
import { formatRp, invoiceNoLabel, parseNum } from "../../lib/utils";

export default function PengaturanPage() {
  const { db, user, saveSettings, saveService } = useStore();
  const [form, setForm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingService, setEditingService] = useState<Partial<Service> | null>(null);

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

  async function submitService(e: React.FormEvent) {
    e.preventDefault();
    if (!editingService?.name) return;
    setBusy(true); setError("");
    const res = await saveService(editingService as Partial<Service> & { name: string });
    setBusy(false);
    if (res.ok) setEditingService(null);
    else setError(res.error || "Gagal menyimpan layanan.");
  }

  return (
    <Shell>
      <PageTitle title="Pengaturan" subtitle="Profil usaha, nota, dan daftar harga layanan." />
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
          <CardHeader title="Daftar Harga Layanan" subtitle="Pilihan cepat saat membuat nota."
            action={<Btn variant="outline" onClick={() => setEditingService({ is_active: true })}><Plus className="h-4 w-4" /> Tambah</Btn>} />
          <CardBody className="space-y-3">
            {db.services.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 border-b border-slate-50 pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="font-semibold text-slate-800">{s.name}{!s.is_active && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">Nonaktif</span>}</p>
                  <p className="text-sm font-bold text-navy-700">{formatRp(s.price)}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditingService(s)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button type="button" onClick={() => void saveService({ ...s, is_active: !s.is_active })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">
                    {s.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </div>
              </div>
            ))}
            {db.services.length === 0 && <Empty text="Belum ada daftar harga layanan." />}
          </CardBody>
        </Card>
      </div>

      {editingService && (
        <Modal title={editingService.id ? "Edit Layanan" : "Tambah Layanan"} onClose={() => setEditingService(null)}>
          <form onSubmit={submitService} className="space-y-4">
            <Field label="Nama layanan"><input required value={editingService.name || ""} onChange={(e) => setEditingService({ ...editingService, name: e.target.value })} className={inputCls} /></Field>
            <Field label="Harga (Rp)"><input inputMode="numeric" value={editingService.price ?? ""} onChange={(e) => setEditingService({ ...editingService, price: parseNum(e.target.value) })} className={inputCls} /></Field>
            <ErrorBox text={error} />
            <div className="flex gap-2">
              <Btn type="submit" variant="navy" disabled={busy} className="flex-1 py-3">{busy ? "Menyimpan…" : "Simpan Layanan"}</Btn>
              <Btn variant="outline" onClick={() => setEditingService(null)}>Batal</Btn>
            </div>
          </form>
        </Modal>
      )}
    </Shell>
  );
}
