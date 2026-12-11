"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { useStore } from "../../lib/store";
import { Btn, ErrorBox, inputCls, labelCls } from "../../components/ui";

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
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-700 text-white">
          <Wrench className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-navy-700">Daftar Akun GTG COMPUTER</h1>
        <p className="mt-1 text-sm text-slate-500">Akun baru berperan Teknisi. Admin dapat mengubah peran di menu Pengguna.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className={labelCls} htmlFor="name">Nama lengkap</label>
            <input id="name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="email">Email</label>
            <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="password">Kata sandi</label>
            <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimal 6 karakter" className={inputCls} />
          </div>
          <ErrorBox text={error} />
          {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{msg}</p>}
          <Btn type="submit" variant="navy" disabled={busy} className="w-full py-3.5">{busy ? "Memproses…" : "Daftar"}</Btn>
        </form>
        <p className="mt-4 text-center text-sm text-slate-500">
          Sudah punya akun? <Link href="/login" className="font-semibold text-brand hover:underline">Masuk</Link>
        </p>
        {isDemo && <p className="mt-3 text-center text-xs text-slate-400">Mode demo: pendaftaran tidak tersedia, pakai akun contoh di halaman masuk.</p>}
      </div>
    </div>
  );
}
