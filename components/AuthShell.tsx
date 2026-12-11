"use client";

import type { ReactNode } from "react";
import { CalendarDays, FileText, ShieldCheck, Wrench } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

const HIGHLIGHTS = [
  { icon: FileText, title: "Invoice digital", text: "Buat, cetak A4/A5, dan bagikan tautan invoice ke pelanggan." },
  { icon: CalendarDays, title: "Jadwal pekerjaan", text: "Agenda kunjungan rapi dengan pengingat WhatsApp." },
  { icon: ShieldCheck, title: "Data aman", text: "Login per pengguna, hak akses Admin dan Teknisi terpisah." },
];

/** Kerangka halaman masuk/daftar: panel aurora di desktop, ringkas di HP. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -right-32 -top-32 h-96 w-96 animate-aurora-drift rounded-full bg-sky2/25 blur-3xl dark:bg-sky2/15" />
        <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-brand/20 blur-3xl dark:bg-brand/25" />
      </div>
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <div className="relative mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_1fr] lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:py-16">
        {/* Panel merek — desktop */}
        <section className="relative hidden overflow-hidden rounded-[32px] bg-navy-900 p-8 text-white shadow-lift md:block lg:p-10">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -left-24 -top-24 h-72 w-72 animate-aurora-drift rounded-full bg-brand/45 blur-3xl" />
            <div className="absolute -bottom-32 -right-16 h-80 w-80 rounded-full bg-sky2/30 blur-3xl" />
            <div className="absolute inset-0 bg-gradient-to-b from-navy-800/30 via-transparent to-navy-950/70" />
          </div>
          <div className="relative">
            <span className="flex h-14 w-14 items-center justify-center rounded-3xl bg-aurora shadow-glow ring-1 ring-white/25">
              <Wrench className="h-8 w-8" />
            </span>
            <h2 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight lg:text-4xl">
              GTG COMPUTER
            </h2>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-slate-300">
              Catatan pekerjaan harian dan invoice digital untuk usaha jasa komputer yang rapi dan profesional.
            </p>
            <ul className="mt-9 space-y-4">
              {HIGHLIGHTS.map((h) => (
                <li key={h.title} className="flex items-start gap-3.5 rounded-3xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-aurora shadow-glow">
                    <h.icon className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block font-extrabold">{h.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-slate-300">{h.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Kartu formulir */}
        <section className="glass mx-auto w-full max-w-md animate-fade-up rounded-[32px] border border-white/60 p-6 shadow-lift dark:border-slate-800 sm:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-3xl bg-aurora text-white shadow-glow md:hidden">
            <Wrench className="h-8 w-8" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 md:mt-0">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{subtitle}</p>
          {children}
        </section>
      </div>
    </div>
  );
}
