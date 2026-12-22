"use client";

/**
 * Layar sambutan akun menunggu persetujuan / nonaktif.
 *
 * Hanya tampilan: logika gerbang (siapa yang boleh masuk, Cek Lagi,
 * Keluar) tetap milik AppShell di Shell.tsx dan diteruskan lewat props.
 * Background 3D murni CSS (transform/opacity saja, tanpa WebGL) agar
 * ringan di HP dan aman di Safari iOS; animasinya didefinisikan di
 * app/globals.css dengan awalan .welcome- dan mati saat pengguna
 * mengaktifkan prefers-reduced-motion.
 */

import { Check, Clock, LogOut, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { AppLogo } from "./Brand";
import type { Settings } from "../lib/types";
import { ThemeToggle } from "./ThemeToggle";

export interface WelcomeGateProps {
  settings?: Settings;
  /** Nama pengguna yang sedang menunggu/nonaktif. */
  name: string;
  email: string;
  /** true = akun baru menunggu persetujuan, false = akun nonaktif. */
  menunggu: boolean;
  rechecking: boolean;
  recheckMsg: string;
  onRecheck: () => void;
  onLogout: () => void;
}

/** Lapisan background 3D: aurora, lantai grid perspektif, cincin, kubus kaca, partikel. */
function WelcomeBackground() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Dasar gradasi lembut terang/gelap */}
      <div className="absolute inset-0 bg-gradient-to-b from-sky-100 via-slate-100 to-blue-100 dark:from-navy-900 dark:via-navy-950 dark:to-navy-900" />
      {/* Cahaya aurora melayang */}
      <div className="absolute -top-32 right-[-6rem] h-96 w-96 animate-aurora-drift rounded-full bg-sky2/30 blur-3xl dark:bg-sky2/20" />
      <div className="absolute -left-32 top-1/3 h-80 w-80 rounded-full bg-brand/25 blur-3xl dark:bg-brand/30" />
      <div className="absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-teal-300/25 blur-3xl dark:bg-teal-400/15" />

      {/* Cincin putus-putus berputar pelan di belakang kartu */}
      <div className="welcome-ring absolute -right-24 -top-24 h-72 w-72 rounded-full border-2 border-dashed border-brand/25 dark:border-sky2/25 sm:h-96 sm:w-96" />
      <div className="welcome-ring-reverse absolute -bottom-32 -left-24 h-80 w-80 rounded-full border border-brand/20 dark:border-sky2/20" />

      {/* Kubus kaca melayang (sebagian disembunyikan di HP agar tidak ramai) */}
      <div className="welcome-cube left-[8%] top-[16%] h-14 w-14 sm:h-20 sm:w-20" />
      <div className="welcome-cube welcome-cube-slow right-[10%] top-[22%] hidden h-10 w-10 sm:block" style={{ animationDelay: "-4s" }} />
      <div className="welcome-cube welcome-cube-slow bottom-[24%] left-[14%] hidden h-9 w-9 md:block" style={{ animationDelay: "-8s" }} />
      <div className="welcome-cube bottom-[30%] right-[7%] h-12 w-12 sm:h-16 sm:w-16" style={{ animationDelay: "-2.5s" }} />

      {/* Partikel titik naik perlahan */}
      <span className="welcome-dot left-[18%] top-[70%]" />
      <span className="welcome-dot left-[30%] top-[82%]" style={{ animationDelay: "-3s" }} />
      <span className="welcome-dot left-[68%] top-[76%]" style={{ animationDelay: "-6s" }} />
      <span className="welcome-dot left-[82%] top-[64%]" style={{ animationDelay: "-1.5s" }} />
      <span className="welcome-dot left-[52%] top-[88%]" style={{ animationDelay: "-4.5s" }} />

      {/* Lantai grid perspektif 3D yang mengalir ke arah penonton */}
      <div className="welcome-grid-floor" />
      {/* Garis horizon bercahaya di atas lantai grid */}
      <div className="absolute inset-x-0 bottom-[34%] h-px bg-gradient-to-r from-transparent via-sky2/50 to-transparent dark:via-sky2/40" />
    </div>
  );
}

/** Indikator 3 langkah: daftar diterima -> persetujuan admin -> mulai. */
function WelcomeSteps({ menunggu }: { menunggu: boolean }) {
  const steps = [
    { icon: Check, label: "Pendaftaran diterima", state: "done" as const },
    { icon: Clock, label: menunggu ? "Persetujuan admin" : "Akun nonaktif", state: "current" as const },
    { icon: Sparkles, label: "Mulai bekerja", state: "next" as const },
  ];
  return (
    <ol className="mt-7 flex items-start" aria-label="Tahap aktivasi akun">
      {steps.map((step, i) => (
        <li key={step.label} className="flex flex-1 items-start last:flex-none">
          <span className="flex w-[4.75rem] flex-col items-center gap-1.5 text-center sm:w-24">
            <span
              className={
                step.state === "done"
                  ? "flex h-10 w-10 items-center justify-center rounded-full bg-aurora text-white shadow-glow"
                  : step.state === "current"
                    ? "flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700 ring-2 ring-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-700"
                    : "flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700"
              }
            >
              <step.icon className="h-[18px] w-[18px]" />
            </span>
            <span
              className={
                step.state === "next"
                  ? "text-[11px] font-semibold leading-tight text-slate-400 dark:text-slate-500"
                  : "text-[11px] font-bold leading-tight text-slate-600 dark:text-slate-300"
              }
            >
              {step.label}
            </span>
          </span>
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className={
                "mx-1 mt-5 flex-1 border-t-2 border-dashed " +
                (step.state === "done" ? "border-brand/40 dark:border-sky2/40" : "border-slate-300/80 dark:border-slate-700")
              }
            />
          )}
        </li>
      ))}
    </ol>
  );
}

export function WelcomeGate({ settings, name, email, menunggu, rechecking, recheckMsg, onRecheck, onLogout }: WelcomeGateProps) {
  return (
    <div className="welcome-scene relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <WelcomeBackground />

      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 sm:right-6">
        <ThemeToggle />
      </div>

      {/* Kartu kaca utama */}
      <main className="glass relative w-full max-w-xl animate-pop-in rounded-[32px] border border-white/70 px-5 py-8 text-center shadow-lift dark:border-slate-700/60 sm:px-10 sm:py-10">
        {/* Logo melayang 3D + bayangan lantai */}
        <div className="relative mx-auto w-fit">
          <div className="welcome-logo-float">
            <AppLogo settings={settings} size={84} />
          </div>
          <div aria-hidden className="welcome-logo-shadow mx-auto mt-3 h-3 w-16 rounded-full bg-navy-900/25 blur-md dark:bg-black/60" />
        </div>

        <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.28em] text-sky-600 dark:text-sky2">
          GTG COMPUTER
        </p>

        <h1 className="mt-2 text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-navy-700 dark:text-slate-50 sm:text-5xl">
          Selamat Datang
          <span className="block bg-gradient-to-r from-navy-700 via-brand to-sky2 bg-clip-text text-transparent dark:from-slate-50 dark:via-sky2 dark:to-teal-300">
            di GTG Computer
          </span>
        </h1>

        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400 sm:text-[15px]">
          Sistem internal Team GTG COMPUTER untuk catatan pekerjaan, RAB, tanda terima, dan invoice digital.
        </p>

        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-100 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800">
          <span className="relative flex h-2 w-2" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
          </span>
          {menunggu ? "Menunggu Persetujuan Admin" : "Akun Nonaktif"}
        </p>

        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400 sm:text-[15px]">
          {menunggu ? (
            <>
              Halo <strong className="text-slate-700 dark:text-slate-200">{name}</strong>, pendaftaranmu sudah
              diterima dan akunmu sedang menunggu persetujuan admin. Belum ada menu atau data yang bisa diakses
              sampai admin mengaktifkan akun ini. Hubungi admin, lalu tekan Cek Lagi.
            </>
          ) : (
            <>
              Halo <strong className="text-slate-700 dark:text-slate-200">{name}</strong>, akunmu sedang nonaktif
              dan menunggu persetujuan admin untuk diaktifkan kembali. Belum ada menu atau data yang bisa diakses.
              Hubungi admin bila ini keliru, lalu tekan Cek Lagi.
            </>
          )}
        </p>

        <p className="mx-auto mt-3 w-fit max-w-full truncate rounded-full bg-slate-100 px-3.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
          {email}
        </p>

        {/* Imbauan profesional: aplikasi internal khusus tim */}
        <p className="mx-auto mt-4 flex max-w-md items-start justify-center gap-2 rounded-2xl bg-navy-700/[0.06] px-4 py-3 text-left text-[13px] font-semibold leading-relaxed text-navy-700 ring-1 ring-navy-700/10 dark:bg-sky2/10 dark:text-slate-200 dark:ring-sky2/20">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand dark:text-sky2" aria-hidden />
          <span>
            Aplikasi internal khusus <strong>Team GTG COMPUTER</strong>. Akses hanya untuk pengguna yang
            disetujui admin.
          </span>
        </p>

        <WelcomeSteps menunggu={menunggu} />

        {recheckMsg && (
          <p role="status" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {recheckMsg}
          </p>
        )}

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            disabled={rechecking}
            onClick={onRecheck}
            className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-aurora px-6 py-3 text-sm font-bold text-white shadow-glow transition duration-200 hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 sm:flex-none sm:min-w-[11rem]"
          >
            <RefreshCw className={rechecking ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            {rechecking ? "Memeriksa…" : "Cek Lagi"}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300/90 bg-white/60 px-6 py-3 text-sm font-bold text-slate-600 transition duration-200 hover:-translate-y-0.5 hover:bg-white active:translate-y-0 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800 sm:flex-none sm:min-w-[9rem]"
          >
            <LogOut className="h-4 w-4" /> Keluar
          </button>
        </div>
      </main>

      <p className="relative mt-6 text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">
        GTG Computer · Catatan Kerja &amp; Invoice Digital
      </p>
    </div>
  );
}
