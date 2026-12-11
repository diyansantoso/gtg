"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, Wrench } from "lucide-react";
import { useStore } from "../../lib/store";
import { Btn, ErrorBox, inputCls, labelCls } from "../../components/ui";

export default function LoginPage() {
  const { login, user, ready, isDemo } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && user) router.replace("/"); }, [ready, user, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setBusy(true);
    const res = await login(email, password);
    setBusy(false);
    if (res.ok) router.push("/");
    else setError(res.error || "Gagal masuk.");
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-700 text-white">
          <Wrench className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-navy-700">Masuk ke GTG COMPUTER</h1>
        <p className="mt-1 text-sm text-slate-500">Catatan pekerjaan harian &amp; invoice digital.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className={labelCls} htmlFor="email">Email</label>
            <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="password">Kata sandi</label>
            <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Kata sandi kamu" className={inputCls} />
          </div>
          <ErrorBox text={error} />
          <Btn type="submit" variant="navy" disabled={busy} className="w-full py-3.5">{busy ? "Memproses…" : "Masuk"}</Btn>
        </form>
        <p className="mt-4 text-center text-sm text-slate-500">
          Belum punya akun? <Link href="/daftar" className="font-semibold text-brand hover:underline">Daftar</Link>
        </p>
        {isDemo && (
          <div className="mt-5 flex items-start gap-2 rounded-xl bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p><strong>Mode demo:</strong> akun contoh — Admin: <code className="font-semibold">admin@gtgcomputer.my.id</code> / <code className="font-semibold">admin123</code>; Teknisi: <code className="font-semibold">teknisi@gtgcomputer.my.id</code> / <code className="font-semibold">teknisi123</code>.</p>
          </div>
        )}
      </div>
    </div>
  );
}
