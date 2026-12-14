"use client";

import { useEffect, useState } from "react";
import { KeyRound, Save } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls } from "./ui";
import { useStore } from "../lib/store";

/**
 * Pengaturan akun sendiri — isi Pengaturan versi terbatas untuk
 * teknisi: hanya nama user dan ganti kata sandi akunnya sendiri.
 * Email, peran, dan status akun tidak bisa diubah dari sini;
 * pengaturan usaha (kop, cap, logo, pembayaran, saklar
 * pendaftaran) tetap admin saja dan tidak dirender untuk teknisi.
 */
export function OwnAccountSettings() {
  const { user, updateOwnProfile, changeOwnPassword } = useStore();
  const [name, setName] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => { if (user) setName(user.name); }, [user]);

  if (!user) return null;
  const roleLabel = user.role === "admin" ? "Admin" : "Teknisi";

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy("nama"); setError(""); setSaved("");
    const res = await updateOwnProfile(name);
    setBusy("");
    if (res.ok) setSaved("Nama user tersimpan.");
    else setError(res.error || "Gagal menyimpan nama.");
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSaved("");
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi baru tidak sama. Ketik ulang kata sandi baru yang sama.");
      return;
    }
    setBusy("sandi");
    const res = await changeOwnPassword(oldPassword, newPassword);
    setBusy("");
    if (res.ok) {
      setOldPassword(""); setNewPassword(""); setConfirmPassword("");
      setSaved("Kata sandi berhasil diganti. Pakai kata sandi baru saat masuk berikutnya.");
    } else {
      setError(res.error || "Gagal mengganti kata sandi.");
    }
  }

  return (
    <div>
      {error && <div className="mb-4"><ErrorBox text={error} /></div>}
      {saved && (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{saved}</p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Nama User" subtitle="Email dan peran hanya bisa diubah admin." />
          <CardBody>
            <form onSubmit={saveName} className="space-y-4">
              <Field label="Nama">
                <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoComplete="name" />
              </Field>
              <Field label="Email">
                <input value={user.email} disabled className={`${inputCls} opacity-60`} />
              </Field>
              <Field label="Peran">
                <input value={roleLabel} disabled className={`${inputCls} opacity-60`} />
              </Field>
              <Btn type="submit" variant="navy" disabled={busy === "nama"} className="w-full sm:w-auto">
                <Save className="h-4 w-4" /> {busy === "nama" ? "Menyimpan…" : "Simpan Nama"}
              </Btn>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Ganti Kata Sandi" subtitle="Masukkan kata sandi lama, lalu kata sandi baru dua kali." />
          <CardBody>
            <form onSubmit={savePassword} className="space-y-4">
              <Field label="Kata sandi lama">
                <input type="password" required value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} className={inputCls} autoComplete="current-password" />
              </Field>
              <Field label="Kata sandi baru" hint="Minimal 6 karakter, berbeda dari kata sandi lama.">
                <input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputCls} autoComplete="new-password" />
              </Field>
              <Field label="Konfirmasi kata sandi baru">
                <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputCls} autoComplete="new-password" />
              </Field>
              <Btn type="submit" variant="navy" disabled={busy === "sandi"} className="w-full sm:w-auto">
                <KeyRound className="h-4 w-4" /> {busy === "sandi" ? "Mengganti…" : "Ganti Kata Sandi"}
              </Btn>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
