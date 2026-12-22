"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Btn, ErrorBox, Field, FormActions, inputCls, Modal } from "./ui";
import { useStore } from "../lib/store";
import { ClientSharingField } from "./ClientSharingField";
import { ClientSalutationField } from "./ClientSalutationField";
import { clientDisplayName, findClientDuplicate } from "../lib/client";
import type { ClientSalutation } from "../lib/types";

/**
 * Pemilih pelanggan bersama untuk formulir invoice & catatan pekerjaan.
 * Dropdown pelanggan aktif + tombol "+ Pelanggan Baru" yang membuka
 * modal formulir kecil; pelanggan baru tersimpan lewat store dan
 * langsung terpilih tanpa pindah halaman.
 */
export function ClientPicker({ value, onChange }: { value: string; onChange: (clientId: string) => void }) {
  const { db, user, saveClient } = useStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [salutation, setSalutation] = useState<ClientSalutation>("Bapak/Ibu");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [shared, setShared] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Pelanggan lama dengan nama sama persis (peringatan duplikat).
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [duplicateReason, setDuplicateReason] = useState<"identity" | "whatsapp">("identity");

  // Teknisi memilih pelanggan buatannya sendiri + yang dibagikan
  // admin (bawaan dibagikan); yang hanya admin tidak tampil.
  const ownClients = db.clients.filter((c) =>
    !user || user.role === "admin" || c.created_by === undefined || c.created_by === user.id || c.shared_with_technicians !== false);
  const options = ownClients.filter((c) => c.is_active);
  const duplicate = duplicateId ? ownClients.find((c) => c.id === duplicateId) : undefined;

  function openForm() {
    setName(""); setCompanyName(""); setSalutation("Bapak/Ibu"); setWhatsapp(""); setEmail(""); setAddress(""); setShared(true);
    setError(""); setDuplicateId(null);
    setOpen(true);
  }

  async function save(force = false) {
    const cleanName = name.trim();
    if (!cleanName) { setError("Nama pelanggan wajib diisi."); return; }
    if (!force) {
      const found = findClientDuplicate(ownClients, { name: cleanName, company_name: companyName, whatsapp });
      if (found) { setDuplicateId(found.client.id); setDuplicateReason(found.reason); setError(""); return; }
    }
    // Konfirmasi pilihan berbagi saat pelanggan baru dibuat.
    const isAdmin = user?.role === "admin";
    const displayName = clientDisplayName({ name: cleanName, company_name: companyName });
    if (!confirm(shared
      ? `Pelanggan baru "${displayName}" akan DIBAGIKAN ke semua teknisi. Lanjutkan?`
      : `Pelanggan baru "${displayName}" hanya untuk ${isAdmin ? "admin" : "kamu"}, teknisi lain tidak melihatnya. Lanjutkan?`)) return;
    setBusy(true); setError("");
    const res = await saveClient({
      shared_with_technicians: shared,
      name: cleanName,
      company_name: companyName.trim() || null,
      salutation,
      whatsapp: whatsapp.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
    });
    setBusy(false);
    if (!res.ok || !res.id) { setError(res.error || "Gagal menyimpan pelanggan."); return; }
    onChange(res.id);
    setOpen(false);
  }

  function useExisting() {
    if (!duplicate) return;
    onChange(duplicate.id);
    setOpen(false);
  }

  return (
    <Field label="Pelanggan" optional>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} min-w-0 flex-1`} aria-label="Pilih pelanggan">
          <option value="">— Tanpa pelanggan —</option>
          {value && !options.some((c) => c.id === value) && (
            <option value={value}>— Pelanggan pada dokumen ini —</option>
          )}
          {options.map((c) => <option key={c.id} value={c.id}>{clientDisplayName(c)}{c.is_active ? "" : " (nonaktif)"}</option>)}
        </select>
        <Btn variant="outline" onClick={openForm} className="shrink-0 whitespace-nowrap px-3">
          <UserPlus className="h-4 w-4 text-brand" /> Pelanggan Baru
        </Btn>
      </div>

      {open && (
        <Modal title="Tambah Pelanggan Baru" onClose={() => setOpen(false)}>
          <div className="space-y-4" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "TEXTAREA") { e.preventDefault(); void save(); } }}>
            <Field label="Nama pelanggan">
              <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setDuplicateId(null); }} className={inputCls} placeholder="cth. Pak Made Wirawan" />
            </Field>
            <ClientSalutationField value={salutation} onChange={setSalutation} />
            <Field label="Nama perusahaan / tempat (opsional)">
              <input value={companyName} onChange={(e) => { setCompanyName(e.target.value); setDuplicateId(null); }} className={inputCls} placeholder="cth. Villa K Berawa" />
            </Field>
            <Field label="WhatsApp" optional>
              <input inputMode="tel" value={whatsapp} onChange={(e) => { setWhatsapp(e.target.value); setDuplicateId(null); }} className={inputCls} placeholder="cth. 081234567890" />
            </Field>
            <Field label="Email" optional>
              <input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="cth. owner@villa.com" />
            </Field>
            <Field label="Alamat" optional>
              <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} placeholder="Alamat pelanggan" />
            </Field>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Catatan Umum diisi dari detail pelanggan sesudah tersimpan (tersimpan terenkripsi).</p>
            <ClientSharingField shared={shared} onChange={setShared}
              privateLabel={user?.role === "admin" ? "Hanya Admin" : "Hanya Saya"} />

            {duplicate && (
              <div className="space-y-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
                <p>Pelanggan <b>“{clientDisplayName(duplicate)}”</b> sudah ada{duplicate.is_active ? "" : " (status nonaktif)"}{duplicateReason === "whatsapp" ? " dengan nomor WhatsApp yang sama" : ""}. Pakai yang sudah ada, atau tetap simpan sebagai pelanggan baru?</p>
                <div className="flex flex-wrap gap-2">
                  <Btn variant="navy" onClick={useExisting} className="px-3 py-2">Pakai yang Sudah Ada</Btn>
                  <Btn variant="outline" disabled={busy} onClick={() => void save(true)} className="px-3 py-2">{busy ? "Menyimpan…" : "Tetap Simpan Baru"}</Btn>
                </div>
              </div>
            )}

            <ErrorBox text={error} />
            <FormActions>
              <Btn variant="navy" disabled={busy} onClick={() => void save()} className="flex-1">{busy ? "Menyimpan…" : "Simpan Pelanggan"}</Btn>
              <Btn variant="outline" onClick={() => setOpen(false)}>Batal</Btn>
            </FormActions>
          </div>
        </Modal>
      )}
    </Field>
  );
}
