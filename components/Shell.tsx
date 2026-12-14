"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, Briefcase, Calculator, CalendarDays, ChevronDown, FileText, Home, LogOut, Menu,
  Clock, Package, PackageCheck, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, Settings, ShieldCheck, Users, Wrench, X,
} from "lucide-react";
import { useStore } from "../lib/store";
import { profileApprovalStatus } from "../lib/types";
import { cx } from "../lib/utils";
import { ThemeToggle } from "./ThemeToggle";
import { GtgLogo } from "./Brand";

type MenuItem = { href: string; label: string; icon: typeof Home; admin?: boolean };
const MENU_GROUPS: { label: string; items: MenuItem[] }[] = [
  {
    label: "Operasional",
    items: [
      { href: "/", label: "Beranda", icon: Home },
      { href: "/pekerjaan", label: "Pekerjaan", icon: Briefcase },
      { href: "/jadwal", label: "Jadwal", icon: CalendarDays },
    ],
  },
  {
    label: "Dokumen",
    items: [
      { href: "/rab", label: "RAB", icon: Calculator },
      { href: "/invoice", label: "Invoice", icon: FileText },
      { href: "/tanda-terima", label: "Tanda Terima", icon: PackageCheck },
    ],
  },
  {
    label: "Katalog",
    items: [
      { href: "/produk", label: "Produk", icon: Package },
      { href: "/jasa", label: "Jasa", icon: Wrench },
      { href: "/pelanggan", label: "Pelanggan", icon: Users },
    ],
  },
  {
    label: "Sistem",
    items: [
      { href: "/laporan", label: "Laporan", icon: BarChart3 },
      { href: "/pengguna", label: "Pengguna", icon: ShieldCheck, admin: true },
      { href: "/pengaturan", label: "Pengaturan", icon: Settings, admin: true },
    ],
  },
];
const MENUS = MENU_GROUPS.flatMap((g) => g.items);
// Menu bawah HP mengambil label/ikon yang sama persis dari menu utama.
const BOTTOM = ["/", "/pekerjaan", "/rab", "/invoice"]
  .map((href) => MENUS.find((m) => m.href === href)!)
  .filter(Boolean);

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "G";
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const APP_SEGMENTS = new Set(["baru", "detail", "edit"]);

/** Rute tanpa sidebar: login/daftar dan tautan publik invoice/RAB/tanda terima. */
function isPublicPath(pathname: string): boolean {
  if (pathname === "/login" || pathname === "/daftar") return true;
  const seg = pathname.split("/").filter(Boolean);
  return (seg[0] === "invoice" || seg[0] === "rab" || seg[0] === "tanda-terima") && seg.length === 2 && !APP_SEGMENTS.has(seg[1]);
}

/**
 * Pembungkus lama di tiap halaman: kini hanya meneruskan isi.
 * Chrome aplikasi (sidebar/header/nav bawah) dipasang SEKALI oleh
 * AppShell di root layout, jadi tidak dimuat ulang saat pindah menu
 * dan state ciut sidebar tidak berkedip melebar lagi.
 */
export function Shell({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user, pendingUser, recheckApproval, isDemo, logout } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMoreOpen(false); setUserOpen(false); }, [pathname]);
  const publicPath = isPublicPath(pathname);
  useEffect(() => {
    if (!publicPath && ready && !user && !pendingUser) router.replace("/login");
  }, [publicPath, ready, user, pendingUser, router]);
  const [rechecking, setRechecking] = useState(false);
  const [recheckMsg, setRecheckMsg] = useState("");
  useIsoLayoutEffect(() => {
    try { setCollapsed(localStorage.getItem("gtg-sidebar") === "ciut"); } catch { /* abaikan */ }
  }, []);
  useEffect(() => {
    if (!userOpen) return;
    const onClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [userOpen]);

  if (publicPath) return <>{children}</>;

  // Layar sambutan akun menunggu/nonaktif: akun sudah masuk tetapi
  // admin belum mengaktifkan (atau akun nonaktif). Tidak ada menu/data.
  if (ready && !user && pendingUser) {
    const menunggu = profileApprovalStatus(pendingUser) === "menunggu";
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <GtgLogo size={76} />
        <div className="max-w-lg">
          <h1 className="text-3xl font-extrabold uppercase leading-tight tracking-tight text-navy-700 dark:text-slate-50 sm:text-4xl">
            Selamat Datang di GTG Computer
          </h1>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {menunggu ? "Menunggu Persetujuan Admin" : "Akun Nonaktif"}
          </p>
          <p className="mt-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {menunggu
              ? <>Halo <strong>{pendingUser.name}</strong>, pendaftaranmu sudah diterima dan akunmu sedang menunggu persetujuan admin. Belum ada menu atau data yang bisa diakses sampai admin mengaktifkan akun ini. Hubungi admin, lalu tekan Cek Lagi.</>
              : <>Halo <strong>{pendingUser.name}</strong>, akunmu sedang nonaktif dan menunggu persetujuan admin untuk diaktifkan kembali. Belum ada menu atau data yang bisa diakses. Hubungi admin bila ini keliru, lalu tekan Cek Lagi.</>}
          </p>
          <p className="mt-2 truncate text-xs text-slate-400 dark:text-slate-500">{pendingUser.email}</p>
          {recheckMsg && <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{recheckMsg}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button type="button" disabled={rechecking}
            onClick={() => {
              setRechecking(true); setRecheckMsg("");
              void recheckApproval().then((res) => {
                setRechecking(false);
                if (!res.ok) setRecheckMsg(res.error || "Belum aktif. Coba lagi nanti.");
              });
            }}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-aurora px-5 py-3 text-sm font-bold text-white shadow-glow transition hover:brightness-110 disabled:opacity-60">
            <RefreshCw className={rechecking ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> {rechecking ? "Memeriksa…" : "Cek Lagi"}
          </button>
          <button type="button" onClick={() => void logout().then(() => router.push("/login"))}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
            <LogOut className="h-4 w-4" /> Keluar
          </button>
        </div>
      </div>
    );
  }

  if (!ready || !user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
        <span className="flex h-16 w-16 animate-pulse items-center justify-center rounded-3xl bg-aurora text-white shadow-glow">
          <Wrench className="h-8 w-8" />
        </span>
        <p className="font-bold text-navy-700 dark:text-slate-50">GTG COMPUTER</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {!ready ? "Memuat aplikasi…" : "Mengarahkan ke halaman masuk…"}
        </p>
      </div>
    );
  }

  const menus = MENUS.filter((m) => !m.admin || user.role === "admin");
  const menuGroups = MENU_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((m) => !m.admin || user.role === "admin") }))
    .filter((g) => g.items.length > 0);
  const moreMenus = menus.filter((m) => !BOTTOM.some((b) => b.href === m.href));
  const moreGroups = menuGroups
    .map((g) => ({ ...g, items: g.items.filter((m) => !BOTTOM.some((b) => b.href === m.href)) }))
    .filter((g) => g.items.length > 0);
  const pageTitle = menus.find((m) => isActive(pathname, m.href))?.label || "GTG COMPUTER";
  const roleLabel = user.role === "admin" ? "Admin" : "Teknisi";

  function toggleSidebar() {
    setCollapsed((v) => {
      try { localStorage.setItem("gtg-sidebar", v ? "penuh" : "ciut"); } catch { /* abaikan */ }
      return !v;
    });
  }

  const doLogout = () => void logout().then(() => router.push("/login"));

  return (
    <div className="min-h-dvh w-full min-w-0">
      {/* Sidebar desktop */}
      <aside className={cx(
        "fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden bg-navy-900 text-white transition-[width] duration-300 lg:flex print:hidden",
        collapsed ? "w-20" : "w-64",
      )}>
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 -top-24 h-64 w-64 animate-aurora-drift rounded-full bg-brand/40 blur-3xl" />
          <div className="absolute -bottom-32 -right-16 h-72 w-72 rounded-full bg-sky2/25 blur-3xl" />
          <div className="absolute inset-0 bg-gradient-to-b from-navy-800/40 via-transparent to-navy-950/70" />
        </div>
        <div className={cx("relative flex items-center gap-3 px-5 pb-4 pt-6", collapsed && "justify-center px-2")}>
          <GtgLogo size={44} />
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-lg font-extrabold tracking-tight">GTG COMPUTER</span>
              <span className="block text-[11px] font-semibold tracking-widest text-sky2/90">IT SUPPORT CANGGU, BALI</span>
            </span>
          )}
        </div>
        <nav className="relative flex-1 overflow-y-auto px-3 pb-4" aria-label="Menu utama">
          {menuGroups.map((group, gi) => (
            <div key={group.label} className={gi > 0 ? "mt-4" : undefined}>
              {collapsed ? (
                gi > 0 && <div className="mx-3 mb-3 border-t border-white/10" aria-hidden />
              ) : (
                <p className="px-3.5 pb-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">
                  {group.label}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((m) => {
                  const active = isActive(pathname, m.href);
                  return (
                    <Link key={m.href} href={m.href} title={collapsed ? m.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "group flex min-h-[44px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition duration-200",
                        collapsed && "justify-center px-0",
                        active
                          ? "bg-aurora text-white shadow-glow"
                          : "text-slate-300 hover:bg-white/10 hover:text-white",
                      )}>
                      <m.icon className={cx("h-5 w-5 shrink-0 transition group-hover:scale-110", active ? "text-white" : "text-sky2/80")} />
                      {!collapsed && <span className="truncate">{m.label}</span>}
                      {!collapsed && active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-white" aria-hidden />}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="relative border-t border-white/10 p-3">
          {!collapsed && (
            <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-aurora text-sm font-extrabold">{initials(user.name)}</span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-bold">{user.name}</span>
                <span className="block truncate text-xs text-slate-300">{roleLabel} · {user.email}</span>
              </span>
            </div>
          )}
          <div className={cx("mt-2 flex gap-1", collapsed && "flex-col items-center")}>
            <button type="button" onClick={toggleSidebar}
              aria-label={collapsed ? "Lebarkan menu samping" : "Ciutkan menu samping"}
              title={collapsed ? "Lebarkan menu" : "Ciutkan menu"}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white">
              {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <><PanelLeftClose className="h-5 w-5" /> Ciutkan</>}
            </button>
            <button type="button" onClick={doLogout} title="Keluar"
              className={cx("flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-slate-300 transition hover:bg-red-500/15 hover:text-red-200", collapsed ? "w-11" : "flex-1")}>
              <LogOut className="h-5 w-5" /> {!collapsed && "Keluar"}
            </button>
          </div>
        </div>
      </aside>

      <div className={cx("w-full min-w-0 transition-[padding] duration-300", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        {/* Header lengket (HP + desktop) */}
        <header className="glass sticky top-0 z-40 border-b border-slate-200/70 dark:border-slate-800 print:hidden">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-1.5 px-3 sm:gap-3 sm:px-6 md:px-8">
            <span className="flex min-w-0 flex-1 items-center gap-2 lg:hidden">
              <GtgLogo size={38} />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[13px] font-extrabold tracking-tight text-navy-700 dark:text-slate-50 min-[400px]:text-[15px]">GTG COMPUTER</span>
                <span className="block truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">{pageTitle}</span>
              </span>
            </span>
            <h2 className="hidden min-w-0 truncate text-lg font-extrabold tracking-tight text-navy-700 dark:text-slate-50 lg:block">{pageTitle}</h2>
            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <Link href="/invoice/baru"
                className="hidden min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-aurora px-4 py-3 text-sm font-bold text-white shadow-glow transition hover:-translate-y-px hover:brightness-110 sm:inline-flex">
                <Plus className="h-4 w-4 shrink-0" />
                <span>Buat Invoice</span>
              </Link>
              <ThemeToggle />
              <div className="relative" ref={userMenuRef}>
                <button type="button" onClick={() => setUserOpen((v) => !v)} aria-haspopup="menu" aria-expanded={userOpen}
                  className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-slate-200/90 bg-white/70 dark:bg-slate-800/60 py-1 pl-1 pr-1 shadow-card transition hover:border-brand/40 dark:border-slate-700 dark:bg-slate-900/70 dark:shadow-card-dark sm:pr-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aurora text-xs font-extrabold text-white">{initials(user.name)}</span>
                  <span className="hidden max-w-[9rem] truncate text-sm font-bold text-slate-700 dark:text-slate-100 md:block">{user.name}</span>
                  <ChevronDown className={cx("hidden h-4 w-4 shrink-0 text-slate-400 transition sm:block", userOpen && "rotate-180")} />
                </button>
                {userOpen && (
                  <div role="menu" className="absolute right-0 top-[calc(100%+8px)] w-64 max-w-[calc(100vw-1.5rem)] animate-pop-in rounded-3xl border border-slate-200/90 bg-white p-2 shadow-lift dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark">
                    <div className="px-3 py-2.5">
                      <p className="truncate text-sm font-extrabold text-navy-700 dark:text-slate-50">{user.name}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                      <span className="mt-1.5 inline-flex rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-extrabold text-brand dark:bg-brand/20 dark:text-sky2">{roleLabel}</span>
                    </div>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    {user.role === "admin" && (
                      <Link href="/pengaturan" role="menuitem" className="flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                        <Settings className="h-[18px] w-[18px] text-brand dark:text-sky2" /> Pengaturan
                      </Link>
                    )}
                    <button type="button" role="menuitem" onClick={doLogout}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">
                      <LogOut className="h-[18px] w-[18px]" /> Keluar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {isDemo && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 print:hidden">
            Mode Demo — data contoh tersimpan di browser ini saja. Isi environment Supabase untuk mode penuh (lihat README).
          </div>
        )}
        <main className="mx-auto w-full min-w-0 max-w-6xl px-3 pb-28 pt-5 sm:px-6 md:px-8 lg:pb-12 lg:pt-7">
          <div key={pathname} className="min-w-0 animate-fade-up">{children}</div>
        </main>
      </div>

      {/* Sheet Menu (HP) */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/55 backdrop-blur-[2px] lg:hidden print:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-2xl animate-sheet-up rounded-t-[28px] bg-white p-4 sm:p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Menu lainnya">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden />
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-aurora text-sm font-extrabold text-white">{initials(user.name)}</span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate font-extrabold text-navy-700 dark:text-slate-50">{user.name}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{roleLabel} · {user.email}</span>
                </span>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setMoreOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[55dvh] space-y-4 overflow-y-auto pr-0.5">
              {moreGroups.map((group) => (
                <div key={group.label}>
                  <p className="px-1 pb-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {group.items.map((m) => {
                      const active = isActive(pathname, m.href);
                      return (
                        <Link key={m.href} href={m.href}
                          className={cx(
                            "flex min-h-[52px] items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-bold transition",
                            active
                              ? "bg-aurora text-white shadow-glow"
                              : "bg-slate-100/80 text-slate-700 hover:bg-brand/10 hover:text-brand dark:bg-slate-800 dark:text-slate-200 dark:hover:text-sky2",
                          )}>
                          <m.icon className={cx("h-5 w-5 shrink-0", !active && "text-brand dark:text-sky2")} /> {m.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
              <button type="button" onClick={doLogout}
                className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-red-50 px-3.5 py-3 text-left text-sm font-bold text-red-600 transition hover:bg-red-100 dark:bg-red-950/40 dark:text-red-400">
                <LogOut className="h-5 w-5 shrink-0" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigasi bawah HP */}
      <nav className="glass fixed inset-x-0 bottom-0 z-40 w-full border-t border-slate-200/80 pb-[env(safe-area-inset-bottom)] dark:border-slate-800 lg:hidden print:hidden" aria-label="Navigasi bawah">
        <div className="mx-auto grid w-full max-w-lg grid-cols-5 px-1 md:max-w-xl">
          {BOTTOM.map((m) => {
            const active = isActive(pathname, m.href);
            return (
              <Link key={m.href} href={m.href} aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[11px] font-bold transition",
                  active ? "text-brand dark:text-sky2" : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
                )}>
                <span className={cx(
                  "flex h-8 w-12 items-center justify-center rounded-full transition min-[400px]:w-14",
                  active && "bg-aurora text-white shadow-glow",
                )}>
                  <m.icon className="h-5 w-5" />
                </span>
                {m.label}
              </Link>
            );
          })}
          <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog"
            className={cx(
              "flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[11px] font-bold transition",
              moreMenus.some((m) => isActive(pathname, m.href))
                ? "text-brand dark:text-sky2"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
            )}>
            <span className={cx(
              "flex h-8 w-12 items-center justify-center rounded-full transition min-[400px]:w-14",
              moreMenus.some((m) => isActive(pathname, m.href)) && "bg-aurora text-white shadow-glow",
            )}>
              <Menu className="h-5 w-5" />
            </span>
            Menu
          </button>
        </div>
      </nav>
    </div>
  );
}
