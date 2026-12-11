"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart3, Briefcase, CalendarDays, FileText, Home, LogOut, Menu, Package, Settings, ShieldCheck, Users, Wrench, X,
} from "lucide-react";
import { useStore } from "../lib/store";
import { cx } from "../lib/utils";

const MENUS = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/pekerjaan", label: "Catatan Pekerjaan", icon: Briefcase },
  { href: "/jadwal", label: "Jadwal", icon: CalendarDays },
  { href: "/invoice", label: "Invoice", icon: FileText },
  { href: "/produk", label: "Produk", icon: Package },
  { href: "/jasa", label: "Jasa", icon: Wrench },
  { href: "/pelanggan", label: "Pelanggan", icon: Users },
  { href: "/pengguna", label: "Pengguna", icon: ShieldCheck, admin: true },
  { href: "/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings, admin: true },
];
const BOTTOM = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/pekerjaan", label: "Pekerjaan", icon: Briefcase },
  { href: "/invoice", label: "Invoice", icon: FileText },
  { href: "/pelanggan", label: "Pelanggan", icon: Users },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function Shell({ children }: { children: ReactNode }) {
  const { ready, user, isDemo, logout } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => { setMoreOpen(false); }, [pathname]);
  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  if (!ready) return <div className="flex min-h-screen items-center justify-center text-slate-500">Memuat GTG COMPUTER…</div>;
  if (!user) return <div className="flex min-h-screen items-center justify-center text-slate-500">Mengarahkan ke halaman masuk…</div>;

  const menus = MENUS.filter((m) => !m.admin || user.role === "admin");
  const moreMenus = menus.filter((m) => !BOTTOM.some((b) => b.href === m.href));

  return (
    <div className="min-h-screen">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-navy-700 text-white lg:flex print:hidden">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
            <Wrench className="h-6 w-6 text-sky2" />
          </span>
          <span className="leading-tight">
            <span className="block text-lg font-extrabold">GTG COMPUTER</span>
            <span className="block text-[11px] font-semibold tracking-wide text-slate-300">CATATAN KERJA &amp; INVOICE</span>
          </span>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {menus.map((m) => (
            <Link key={m.href} href={m.href}
              className={cx("flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
                isActive(pathname, m.href) ? "bg-brand text-white" : "text-slate-200 hover:bg-white/10")}>
              <m.icon className="h-5 w-5" /> {m.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4">
          <p className="truncate text-sm font-bold">{user.name}</p>
          <p className="truncate text-xs text-slate-300">{user.email} · {user.role === "admin" ? "Admin" : "Teknisi"}</p>
          <button type="button" onClick={() => void logout().then(() => router.push("/login"))}
            className="mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10">
            <LogOut className="h-4 w-4" /> Keluar
          </button>
        </div>
      </aside>

      {/* Header HP */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden print:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <span className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-700 text-white">
              <Wrench className="h-5 w-5" />
            </span>
            <span className="font-extrabold text-navy-700">GTG COMPUTER</span>
          </span>
          <span className="max-w-[45%] truncate text-xs font-semibold text-slate-500">{user.name} · {user.role === "admin" ? "Admin" : "Teknisi"}</span>
        </div>
      </header>

      <div className="lg:pl-64">
        {isDemo && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-800 print:hidden">
            Mode Demo — data contoh tersimpan di browser ini saja. Isi environment Supabase untuk mode penuh (lihat README).
          </div>
        )}
        <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-5 sm:px-6 lg:pb-10">{children}</main>
      </div>

      {/* Menu Lainnya (HP) */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 lg:hidden print:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-extrabold text-navy-700">Menu Lainnya</p>
              <button type="button" aria-label="Tutup" onClick={() => setMoreOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-1">
              {moreMenus.map((m) => (
                <Link key={m.href} href={m.href} className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                  <m.icon className="h-5 w-5 text-brand" /> {m.label}
                </Link>
              ))}
              <button type="button" onClick={() => void logout().then(() => router.push("/login"))}
                className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50">
                <LogOut className="h-5 w-5" /> Keluar ({user.name})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigasi bawah HP */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white lg:hidden print:hidden">
        <div className="grid grid-cols-5">
          {BOTTOM.map((m) => (
            <Link key={m.href} href={m.href}
              className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold",
                isActive(pathname, m.href) ? "text-brand" : "text-slate-500")}>
              <m.icon className="h-5 w-5" /> {m.label}
            </Link>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)}
            className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold",
              moreMenus.some((m) => isActive(pathname, m.href)) ? "text-brand" : "text-slate-500")}>
            <Menu className="h-5 w-5" /> Lainnya
          </button>
        </div>
      </nav>
    </div>
  );
}
