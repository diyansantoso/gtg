"use client";

import { useState } from "react";
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserCheck, UserX } from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, Empty, ErrorBox, Field, FormActions, inputCls, Modal, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";
import { getSupabase } from "../../lib/supabase";
import { profileApprovalStatus, type ApprovalStatus, type Profile, type Role } from "../../lib/types";

async function callUsersApi(method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  const { data } = sb ? await sb.auth.getSession() : { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) return { ok: false, error: "Sesi login tidak ditemukan. Masuk ulang sebagai admin." };
  try {
    const res = await fetch("/api/admin/users", {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || !json?.ok) return { ok: false, error: json?.error || "Gagal menghubungi server." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Gagal menghubungi server. Periksa koneksi." };
  }
}

export default function PenggunaPage() {
  const { db, user, isDemo, demoCreateUser, demoUpdateUser, demoDeleteUser, refreshProfiles } = useStore();
  const [editing, setEditing] = useState<Partial<Profile> & { password?: string } | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user && user.role !== "admin") {
    return (
      <Shell>
        <PageTitle title="Pengguna" />
        <Card><Empty text="Menu ini khusus Admin. Akun Teknisi tidak dapat mengelola pengguna." /></Card>
      </Shell>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true); setError("");
    let res: { ok: boolean; error?: string };
    if (!editing.id) {
      res = isDemo
        ? await demoCreateUser(editing.name || "", editing.email || "", editing.password || "", (editing.role || "teknisi") as Role)
        : await callUsersApi("POST", { name: editing.name, email: editing.email, password: editing.password, role: editing.role || "teknisi" });
    } else if (isDemo) {
      res = await demoUpdateUser(editing.id, { name: editing.name, role: editing.role, approval_status: editing.approval_status, password: editing.password || undefined });
    } else {
      res = await callUsersApi("PATCH", {
        userId: editing.id, name: editing.name, role: editing.role,
        approval_status: editing.approval_status, password: editing.password || undefined,
      });
    }
    if (res.ok && !isDemo) await refreshProfiles();
    setBusy(false);
    if (res.ok) setEditing(null);
    else setError(res.error || "Gagal menyimpan.");
  }

  async function toggleActive(p: Profile) {
    if (p.id === user?.id) { alert("Tidak bisa menonaktifkan akun sendiri."); return; }
    // Aktifkan akun menunggu/nonaktif, atau nonaktifkan akun aktif.
    const next: ApprovalStatus = profileApprovalStatus(p) === "aktif" ? "nonaktif" : "aktif";
    const res = isDemo
      ? await demoUpdateUser(p.id, { approval_status: next })
      : await callUsersApi("PATCH", { userId: p.id, approval_status: next });
    if (res.ok && !isDemo) await refreshProfiles();
    else if (!res.ok) alert(res.error || "Gagal mengubah status pengguna.");
  }

  async function confirmDelete() {
    if (!deleting || deleteConfirm !== "DELETE") return;
    setBusy(true); setDeleteError("");
    const res = isDemo
      ? await demoDeleteUser(deleting.id)
      : await callUsersApi("DELETE", { userId: deleting.id, confirm: deleteConfirm });
    if (res.ok && !isDemo) await refreshProfiles();
    setBusy(false);
    if (res.ok) { setDeleting(null); setDeleteConfirm(""); }
    else setDeleteError(res.error || "Gagal menghapus pengguna.");
  }

  async function resetPassword(p: Profile) {
    const password = prompt(`Kata sandi baru untuk ${p.name} (minimal 6 karakter):`);
    if (!password) return;
    const res = isDemo
      ? await demoUpdateUser(p.id, { password })
      : await callUsersApi("PATCH", { userId: p.id, password });
    alert(res.ok ? `Kata sandi ${p.name} berhasil direset. Sampaikan kata sandi barunya secara langsung.` : res.error || "Gagal mereset kata sandi.");
  }

  return (
    <Shell>
      <PageTitle title="Pengguna" subtitle="Akun baru menunggu persetujuan di sini; sebelum diaktifkan, akun tidak bisa mengakses data apa pun."
        action={<Btn onClick={() => setEditing({ role: "teknisi", is_active: true })}><Plus className="h-4 w-4" /> Tambah Pengguna</Btn>} />
      {db.profiles.some((p) => profileApprovalStatus(p) === "menunggu") && (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Ada {db.profiles.filter((p) => profileApprovalStatus(p) === "menunggu").length} akun menunggu persetujuan. Periksa nama/emailnya, lalu tekan Aktifkan hanya untuk orang yang kamu kenal.
        </p>
      )}
      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2">
          {[...db.profiles]
            .sort((a, b) => Number(profileApprovalStatus(b) === "menunggu") - Number(profileApprovalStatus(a) === "menunggu"))
            .map((p) => (
            <div key={p.id} className="min-w-0 rounded-3xl border border-slate-200/70 bg-slate-50/70 p-4 transition duration-200 hover:border-brand/30 hover:bg-white hover:shadow-card dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-brand/40 dark:hover:bg-slate-800/70">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-navy-700 dark:text-slate-50">
                  <span className="min-w-0 break-words">{p.name}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${p.role === "admin" ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300" : "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300"}`}>
                    {p.role === "admin" ? "Admin" : "Teknisi"}
                  </span>
                  {profileApprovalStatus(p) === "menunggu"
                    ? <span className="shrink-0 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">Menunggu Persetujuan</span>
                    : profileApprovalStatus(p) === "nonaktif"
                      ? <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">Nonaktif</span>
                      : <span className="shrink-0 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Aktif</span>}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{p.email}</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/60">
                <button type="button" onClick={() => setEditing({ ...p, password: "" })} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button type="button" onClick={() => void resetPassword(p)} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <KeyRound className="h-3.5 w-3.5" /> Reset Kata Sandi
                </button>
                <button type="button" onClick={() => void toggleActive(p)} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
                  {profileApprovalStatus(p) === "aktif" ? <><UserX className="h-3.5 w-3.5" /> Nonaktifkan</> : <><UserCheck className="h-3.5 w-3.5" /> Aktifkan</>}
                </button>
                {p.id !== user?.id && (
                  <button type="button" onClick={() => { setDeleting(p); setDeleteConfirm(""); setDeleteError(""); }} className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-red-300 dark:border-red-800 px-3.5 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40">
                    <Trash2 className="h-3.5 w-3.5" /> Hapus
                  </button>
                )}
              </div>
            </div>
          ))}
          {db.profiles.length === 0 && <Empty text="Belum ada pengguna." />}
        </CardBody>
      </Card>
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Pengguna menunggu/nonaktif tidak bisa mengakses data usaha apa pun (ditegakkan database), tetapi riwayat pekerjaan dan invoicenya tetap tersimpan.
        {isDemo ? " Mode demo: pengguna tersimpan di browser ini." : " Pembuatan dan reset kata sandi pengguna diproses server dengan kunci rahasia Supabase."}
      </p>

      {deleting && (
        <Modal title="Hapus Pengguna" onClose={() => { setDeleting(null); setDeleteConfirm(""); }}>
          <div className="space-y-4">
            <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              Akun <b>{deleting.name}</b> ({deleting.email}) akan dihapus permanen dan tidak bisa masuk lagi.
              Data usaha lama seperti invoice, RAB, dan catatan pekerjaan <b>tetap utuh</b>.
            </p>
            <Field label="Ketik DELETE untuk mengonfirmasi">
              <input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)}
                className={inputCls} placeholder="DELETE" autoComplete="off" autoCapitalize="characters" />
            </Field>
            <ErrorBox text={deleteError} />
            <FormActions>
              <Btn variant="danger" disabled={busy || deleteConfirm !== "DELETE"} onClick={() => void confirmDelete()} className="flex-1">
                {busy ? "Menghapus…" : "Hapus Permanen"}
              </Btn>
              <Btn variant="outline" onClick={() => { setDeleting(null); setDeleteConfirm(""); }}>Batal</Btn>
            </FormActions>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal title={editing.id ? "Edit Pengguna" : "Tambah Pengguna"} onClose={() => setEditing(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Nama lengkap"><input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} /></Field>
            <Field label="Email">
              <input type="email" required disabled={Boolean(editing.id)} value={editing.email || ""}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })} className={`${inputCls} disabled:bg-slate-50 disabled:text-slate-400`} />
            </Field>
            <Field label={editing.id ? "Kata sandi baru (kosongkan bila tidak diganti)" : "Kata sandi awal"}>
              <input type="password" required={!editing.id} value={editing.password || ""} onChange={(e) => setEditing({ ...editing, password: e.target.value })} className={inputCls} placeholder="Minimal 6 karakter" />
            </Field>
            <Field label="Peran">
              <select value={editing.role || "teknisi"} onChange={(e) => setEditing({ ...editing, role: e.target.value as Role })} className={inputCls}>
                <option value="teknisi">Teknisi</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            {editing.id && (
              <Field label="Status akun">
                <select value={profileApprovalStatus({ approval_status: editing.approval_status, is_active: editing.is_active ?? true })}
                  onChange={(e) => setEditing({ ...editing, approval_status: e.target.value as ApprovalStatus })} className={inputCls}>
                  <option value="menunggu">Menunggu Persetujuan</option>
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </Field>
            )}
            <ErrorBox text={error} />
            <FormActions>
              <Btn type="submit" variant="navy" disabled={busy} className="flex-1">{busy ? "Menyimpan…" : "Simpan Pengguna"}</Btn>
              <Btn variant="outline" onClick={() => setEditing(null)}>Batal</Btn>
            </FormActions>
          </form>
        </Modal>
      )}
    </Shell>
  );
}
