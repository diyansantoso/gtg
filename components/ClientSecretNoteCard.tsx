"use client";

/**
 * Catatan Rahasia per pelanggan, khusus admin.
 * Terstruktur: daftar akses {judul, username, password, catatan} +
 * catatan lain. Salin Username dan Salin Password terpisah.
 * Sesudah tersimpan mode terkunci: Edit wajib password akun admin
 * (reauth server), Hapus wajib password admin + ketik HAPUS.
 * Sesudah Simpan otomatis terkunci lagi. Teknisi tidak melihat kartu.
 */
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls } from "./ui";
import { getSupabase } from "../lib/supabase";

type Entry = { title: string; username: string; password: string; note: string };
type SecretData = { entries: Entry[]; otherNote: string };
const EMPTY: SecretData = { entries: [], otherNote: "" };
const blankEntry = (): Entry => ({ title: "", username: "", password: "", note: "" });

async function api(body?: Record<string, unknown>, query = "") {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Mode demo: Catatan Rahasia hanya aktif dengan Supabase asli.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`/api/admin/client-secret${query}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Gagal memproses catatan rahasia.");
  return json as { exists?: boolean; data?: SecretData };
}

export function ClientSecretNoteCard({ clientId }: { clientId: string }) {
  const [exists, setExists] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"locked" | "view" | "edit">("locked");
  const [data, setData] = useState<SecretData>(EMPTY);
  const [shownPass, setShownPass] = useState<Record<number, boolean>>({});
  const [confirm, setConfirm] = useState<"" | "edit" | "delete">("");
  const [adminPassword, setAdminPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");

  const loadStatus = useCallback(async () => {
    try {
      const r = await api(undefined, `?client_id=${encodeURIComponent(clientId)}`);
      setExists(!!r.exists);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membaca status catatan rahasia.");
      setExists(false);
    }
  }, [clientId]);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  function lock(msg: string) {
    setData(EMPTY); setShownPass({}); setMode("locked");
    setConfirm(""); setAdminPassword(""); setConfirmText("");
    setNotice(msg);
  }
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label); setError(""); setNotice("");
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message : "Gagal memproses catatan rahasia."); }
    finally { setBusy(""); }
  }
  const onLihat = () => run("lihat", async () => {
    const r = await api({ action: "reveal", client_id: clientId });
    setExists(!!r.exists);
    setData(r.data || EMPTY); setShownPass({}); setMode("view");
    setNotice(r.exists ? "Catatan rahasia terbuka. Klik Sembunyikan sesudah selesai." : "Belum ada catatan rahasia untuk pelanggan ini.");
  });
  async function copyText(label: string, value: string) {
    if (!value) { setNotice(`${label} kosong, tidak ada yang disalin.`); return; }
    await navigator.clipboard.writeText(value);
    setCopied(label); setTimeout(() => setCopied(""), 2000);
    setNotice(`${label} tersalin. Tempel hanya di tempat aman.`);
  }
  const onEdit = () => {
    if (!exists) { // catatan pertama: langsung isi
      setData({ entries: [blankEntry()], otherNote: "" }); setMode("edit"); setError(""); setNotice("");
      return;
    }
    setConfirm("edit"); setAdminPassword(""); setError(""); setNotice("");
  };
  const onUnlockEdit = () => run("unlock", async () => {
    const r = await api({ action: "unlock", client_id: clientId, admin_password: adminPassword });
    setData(r.data?.entries.length || r.data?.otherNote ? r.data : { entries: [blankEntry()], otherNote: "" });
    setConfirm(""); setMode("edit");
    setNotice("Mode edit terbuka. Sesudah Simpan catatan terkunci lagi.");
    // adminPassword dipertahankan di memori sesi ini saja untuk verifikasi
    // ulang saat Simpan; dibersihkan saat terkunci/batal.
  });
  const onSimpan = () => run("simpan", async () => {
    await api({ action: "save", client_id: clientId, data, admin_password: adminPassword });
    setExists(true);
    lock("Catatan rahasia tersimpan terenkripsi dan terkunci lagi.");
  });
  const onHapus = () => run("hapus", async () => {
    await api({ action: "delete", client_id: clientId, admin_password: adminPassword, confirm_text: confirmText });
    setExists(false);
    lock("Catatan rahasia dihapus permanen.");
  });
  const setEntry = (i: number, patch: Partial<Entry>) =>
    setData((d) => ({ ...d, entries: d.entries.map((e, j) => (j === i ? { ...e, ...patch } : e)) }));

  return (
    <Card>
      <CardHeader title="Catatan Rahasia" subtitle="Akses username & password pelanggan ini — hanya admin yang melihat." />
      <CardBody className="space-y-3">
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
          Tersimpan terenkripsi dan berbeda tiap pelanggan. Sesudah tersimpan, edit/hapus wajib password akun admin. Jangan tulis password di catatan biasa, dokumen, atau WhatsApp.
        </p>

        {mode === "locked" && (
          <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
            <Lock className="h-4 w-4" /> {exists ? "••••••••••••••••  (terkunci — klik Lihat)" : "Belum ada catatan rahasia untuk pelanggan ini."}
          </p>
        )}

        {mode === "view" && (
          <div className="space-y-3">
            {data.entries.map((e, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <p className="font-extrabold text-navy-700 dark:text-slate-50">{e.title || `Akses ${i + 1}`}</p>
                <div className="mt-2 space-y-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-20 shrink-0 text-slate-500">Username</span>
                    <code className="min-w-0 flex-1 break-all font-semibold">{e.username || "-"}</code>
                    <Btn variant="outline" onClick={() => void copyText("Username", e.username)}>
                      {copied === "Username" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} Salin Username
                    </Btn>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-20 shrink-0 text-slate-500">Password</span>
                    <code className="min-w-0 flex-1 break-all font-semibold">{shownPass[i] ? e.password || "-" : "••••••••"}</code>
                    <Btn variant="outline" onClick={() => setShownPass((s) => ({ ...s, [i]: !s[i] }))}>
                      {shownPass[i] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {shownPass[i] ? "Sembunyikan" : "Lihat"}
                    </Btn>
                    <Btn variant="outline" onClick={() => void copyText("Password", e.password)}>
                      {copied === "Password" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} Salin Password
                    </Btn>
                  </div>
                  {e.note && <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">{e.note}</p>}
                </div>
              </div>
            ))}
            {data.otherNote && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-navy-700 dark:text-slate-50">Catatan Lain</p>
                  <Btn variant="outline" onClick={() => void copyText("Catatan lain", data.otherNote)}>
                    <Copy className="h-4 w-4" /> Salin Catatan
                  </Btn>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{data.otherNote}</p>
              </div>
            )}
            {!data.entries.length && !data.otherNote && <p className="text-sm text-slate-500">Belum ada isi. Klik Edit untuk menambahkan akses.</p>}
          </div>
        )}

        {mode === "edit" && (
          <div className="space-y-3">
            {data.entries.map((e, i) => (
              <div key={i} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-navy-700 dark:text-slate-50">Akses {i + 1}</p>
                  <Btn variant="outline" onClick={() => setData((d) => ({ ...d, entries: d.entries.filter((_, j) => j !== i) }))}
                    className="!border-red-200 !text-red-600 dark:!border-red-900 dark:!text-red-400">
                    <Trash2 className="h-4 w-4" /> Hapus Akses
                  </Btn>
                </div>
                <Field label="Judul akses"><input value={e.title} onChange={(ev) => setEntry(i, { title: ev.target.value })} className={inputCls} placeholder="cth. DVR Hikvision / Wi-Fi / Hik-Connect" autoComplete="off" /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Username"><input value={e.username} onChange={(ev) => setEntry(i, { username: ev.target.value })} className={inputCls} autoComplete="off" /></Field>
                  <Field label="Password">
                    <div className="flex gap-2">
                      <input type={shownPass[i] ? "text" : "password"} value={e.password} onChange={(ev) => setEntry(i, { password: ev.target.value })} className={inputCls} autoComplete="new-password" />
                      <Btn variant="outline" onClick={() => setShownPass((s) => ({ ...s, [i]: !s[i] }))}>{shownPass[i] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Btn>
                    </div>
                  </Field>
                </div>
                <Field label="Catatan akses ini" optional>
                  <textarea rows={2} value={e.note} onChange={(ev) => setEntry(i, { note: ev.target.value })} className={inputCls} placeholder="cth. IP, port, serial number, keterangan lain" autoComplete="off" />
                </Field>
              </div>
            ))}
            <Btn variant="outline" onClick={() => setData((d) => ({ ...d, entries: [...d.entries, blankEntry()] }))}>
              <Plus className="h-4 w-4" /> Tambah Akses
            </Btn>
            <Field label="Catatan lain" optional>
              <textarea rows={3} value={data.otherNote} onChange={(ev) => setData((d) => ({ ...d, otherNote: ev.target.value }))} className={inputCls} placeholder="Catatan rahasia umum pelanggan ini" autoComplete="off" />
            </Field>
          </div>
        )}

        {confirm && (
          <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
            <p className="text-sm font-extrabold text-amber-900 dark:text-amber-100">
              {confirm === "edit" ? "Konfirmasi keamanan untuk Edit" : "Konfirmasi keamanan untuk Hapus permanen"}
            </p>
            <Field label="Password akun admin kamu">
              <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className={inputCls} autoComplete="current-password" />
            </Field>
            {confirm === "delete" && (
              <Field label="Ketik HAPUS untuk konfirmasi">
                <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className={inputCls} placeholder="HAPUS" autoComplete="off" />
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              {confirm === "edit"
                ? <Btn variant="navy" onClick={() => void onUnlockEdit()} disabled={!!busy || !adminPassword}><Lock className="h-4 w-4" /> {busy === "unlock" ? "Memeriksa…" : "Buka Mode Edit"}</Btn>
                : <Btn variant="navy" onClick={() => void onHapus()} disabled={!!busy || !adminPassword || confirmText !== "HAPUS"}
                    className="!bg-red-600 hover:!bg-red-700"><Trash2 className="h-4 w-4" /> {busy === "hapus" ? "Menghapus…" : "Hapus Permanen"}</Btn>}
              <Btn variant="outline" onClick={() => { setConfirm(""); setAdminPassword(""); setConfirmText(""); }} disabled={!!busy}>
                <X className="h-4 w-4" /> Batal
              </Btn>
            </div>
          </div>
        )}

        {notice && <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{notice}</p>}
        <ErrorBox text={error} />

        {!confirm && (
          <div className="flex flex-wrap gap-2">
            {mode === "locked" && <Btn variant="navy" onClick={() => void onLihat()} disabled={!!busy}><Eye className="h-4 w-4" /> {busy === "lihat" ? "Membuka…" : "Lihat"}</Btn>}
            {mode === "view" && <Btn variant="outline" onClick={() => lock("Catatan rahasia disembunyikan dan terkunci lagi.")}><EyeOff className="h-4 w-4" /> Sembunyikan</Btn>}
            {mode !== "edit" && <Btn variant="outline" onClick={onEdit} disabled={!!busy}><Pencil className="h-4 w-4" /> {exists ? "Edit" : "Tambah Catatan"}</Btn>}
            {mode === "edit" && (
              <>
                <Btn variant="navy" onClick={() => void onSimpan()} disabled={!!busy}><Save className="h-4 w-4" /> {busy === "simpan" ? "Menyimpan…" : "Simpan & Kunci"}</Btn>
                <Btn variant="outline" onClick={() => lock("Edit dibatalkan, catatan terkunci lagi.")} disabled={!!busy}><X className="h-4 w-4" /> Batal</Btn>
              </>
            )}
            {exists && mode !== "edit" && (
              <Btn variant="outline" onClick={() => { setConfirm("delete"); setAdminPassword(""); setConfirmText(""); setError(""); setNotice(""); }} disabled={!!busy}
                className="!border-red-200 !text-red-600 hover:!bg-red-50 dark:!border-red-900 dark:!text-red-400 dark:hover:!bg-red-950/40">
                <Trash2 className="h-4 w-4" /> Hapus
              </Btn>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
