"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, LogIn } from "lucide-react";
import { useStore } from "../../lib/store";
import { Btn, ErrorBox, inputCls, labelCls } from "../../components/ui";
import { AuthShell } from "../../components/AuthShell";
import { fetchRegistrationOpen, isRegistrationOpen } from "../../lib/registration";

export default function LoginPage() {
  const { login, user, ready, isDemo, db } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Saklar pendaftaran publik (Pengaturan admin): tautan Daftar
  // disembunyikan saat ditutup. null = masih memeriksa.
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null);

  useEffect(() => {
    if (isDemo) {
      if (ready) setRegistrationOpen(isRegistrationOpen(db.settings.registration_open));
      return;
    }
    let cancelled = false;
    void fetchRegistrationOpen().then((value) => {
      if (!cancelled) setRegistrationOpen(value);
    });
    return () => { cancelled = true; };
  }, [isDemo, ready, db.settings.registration_open]);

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
    <AuthShell title="Masuk ke GTG COMPUTER" subtitle="Sistem internal Team GTG COMPUTER untuk catatan pekerjaan, RAB, tanda terima, dan invoice digital.">
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className={labelCls} htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="password">Kata sandi</label>
          <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Kata sandi kamu" className={inputCls} />
        </div>
        <ErrorBox text={error} />
        <Btn type="submit" disabled={busy} className="w-full py-3.5 text-[15px]">
          <LogIn className="h-5 w-5" /> {busy ? "Memproses…" : "Masuk"}
        </Btn>
      </form>
      {registrationOpen === true && (
        <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
          Belum punya akun? <Link href="/daftar" className="font-bold text-brand hover:underline dark:text-sky2">Daftar</Link>
        </p>
      )}
      {registrationOpen === false && (
        <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
          Pendaftaran akun baru sedang ditutup. Hubungi admin GTG COMPUTER bila perlu akun.
        </p>
      )}
      {isDemo && (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>Mode demo:</strong> akun contoh — Admin: <code className="font-semibold">admin@gtgcomputer.my.id</code> / <code className="font-semibold">admin123</code>; Teknisi: <code className="font-semibold">teknisi@gtgcomputer.my.id</code> / <code className="font-semibold">teknisi123</code>.</p>
        </div>
      )}
    </AuthShell>
  );
}
