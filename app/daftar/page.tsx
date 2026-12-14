"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useStore } from "../../lib/store";
import { Btn, ErrorBox, inputCls, labelCls } from "../../components/ui";
import { AuthShell } from "../../components/AuthShell";

export default function DaftarPage() {
  const { register, isDemo } = useStore();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setMsg(""); setBusy(true);
    const res = await register(name, email, password);
    setBusy(false);
    if (res.ok && !res.error) router.push("/");
    else if (res.ok) setMsg(res.error || "Pendaftaran diterima.");
    else setError(res.error || "Pendaftaran gagal.");
  }

  return (
    <AuthShell title="Daftar Akun GTG COMPUTER" subtitle="Akun baru menunggu persetujuan admin dan belum bisa mengakses data apa pun sampai diaktifkan.">
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className={labelCls} htmlFor="name">Nama lengkap</label>
          <input id="name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="password">Kata sandi</label>
          <input id="password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimal 6 karakter" className={inputCls} />
        </div>
        <ErrorBox text={error} />
        {msg && <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{msg}</p>}
        <Btn type="submit" disabled={busy} className="w-full py-3.5 text-[15px]">
          <UserPlus className="h-5 w-5" /> {busy ? "Memproses…" : "Daftar"}
        </Btn>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
        Sudah punya akun? <Link href="/login" className="font-bold text-brand hover:underline dark:text-sky2">Masuk</Link>
      </p>
      {isDemo && <p className="mt-3 text-center text-xs text-slate-400 dark:text-slate-500">Mode demo: pendaftaran tidak tersedia, pakai akun contoh di halaman masuk.</p>}
    </AuthShell>
  );
}
