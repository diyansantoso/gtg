"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity, BarChart3, Bot, Boxes, Briefcase, Calculator, CalendarDays, ChevronDown, FileText,
  Home, LogOut, Menu, Package, PackageCheck, PanelLeftClose, PanelLeftOpen, Plus, Receipt,
  Search, Settings, ShieldCheck, Users, Wallet, Wrench, X,
} from "lucide-react";
import { useStore } from "../lib/store";
import { profileApprovalStatus } from "../lib/types";
import { clientDisplayName } from "../lib/client";
import { guestForWork, resolveScheduleGuest } from "../lib/schedule-guest";
import {
  applyThemePreference, fetchServerThemePreference, loadThemePreference, saveThemePreference,
} from "../lib/theme";
import { cx, invoiceNoLabel, rabNoLabel, receiptNoLabel } from "../lib/utils";
import { ThemeToggle } from "./ThemeToggle";
import { AppLogo } from "./Brand";
import { WelcomeGate } from "./WelcomeGate";

/**
 * Kerangka aplikasi tahap visual Prototype 02: sidebar berkelompok
 * Operasional/Transaksi/Inventaris/Keuangan/Sistem, header pencarian
 * Ctrl K + Buat Baru + profil, drawer HP, menu bawah HP.
 * Rute, hak Admin/Teknisi, dan logika existing dipertahankan.
 * Menu Pembayaran (halaman kas, khusus admin) aktif Tahap C:
 * kas harian/bulanan, DP belum teralokasi, verifikasi, refund.
 * Teknisi tidak melihat menu keuangan kas.
 */
type MenuItem = {
  href?: string; label: string; icon: typeof Home; admin?: boolean;
  concept?: string;
};
const MENU_GROUPS: { label: string; items: MenuItem[] }[] = [
  {
    label: "Operasional",
    items: [
      { href: "/pekerjaan", label: "Pekerjaan", icon: Briefcase },
      { href: "/jadwal", label: "Jadwal", icon: CalendarDays },
      { href: "/pelanggan", label: "Pelanggan", icon: Users },
    ],
  },
  {
    label: "Transaksi",
    items: [
      { href: "/tanda-terima", label: "Tanda Terima", icon: PackageCheck },
      { href: "/rab", label: "RAB", icon: Calculator },
      { href: "/invoice", label: "Invoice", icon: FileText },
    ],
  },
  {
    label: "Inventaris",
    items: [
      { href: "/produk-jasa", label: "Produk & Jasa", icon: Package },
      { href: "/persediaan", label: "Persediaan", icon: Boxes, admin: true },
    ],
  },
  {
    label: "Keuangan",
    items: [
      { href: "/pembayaran", label: "Pembayaran", icon: Wallet, admin: true },
      { href: "/laporan", label: "Laporan", icon: BarChart3 },
      { href: "/traffic", label: "Traffic", icon: Activity, admin: true },
    ],
  },
  {
    label: "Sistem",
    items: [
      { href: "/pengguna", label: "Pengguna", icon: ShieldCheck, admin: true },
      { href: "/bot-ai", label: "Bot AI", icon: Bot, admin: true },
      { href: "/pengaturan", label: "Pengaturan", icon: Settings },
      { href: "/audit", label: "Audit Log", icon: Receipt, admin: true },
    ],
  },
];
const HOME_ITEM: MenuItem = { href: "/", label: "Beranda", icon: Home };
const MENUS = [HOME_ITEM, ...MENU_GROUPS.flatMap((g) => g.items)];

const CREATE_ITEMS = [
  { href: "/pekerjaan?baru=1", label: "Pekerjaan", icon: Briefcase },
  { href: "/jadwal?baru=1", label: "Jadwal", icon: CalendarDays },
  { href: "/pelanggan", label: "Pelanggan", icon: Users },
  { href: "/tanda-terima/baru", label: "Tanda Terima", icon: PackageCheck },
  { href: "/rab/baru", label: "RAB", icon: Calculator },
  { href: "/invoice/baru", label: "Invoice", icon: FileText },
  { href: "/produk-jasa?tab=produk", label: "Produk", icon: Package },
  { href: "/produk-jasa?tab=jasa", label: "Jasa", icon: Wrench },
];

function isActive(pathname: string, href?: string): boolean {
  if (!href) return false;
  // Detail produk lama /produk/[id] tetap menyalakan menu Produk & Jasa.
  if (href === "/produk-jasa") {
    return pathname === href || pathname.startsWith("/produk/");
  }
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "G";
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const APP_SEGMENTS = new Set(["baru", "detail", "edit"]);

/** Rute tanpa sidebar: login/daftar, status pelanggan, dan tautan publik invoice/RAB/tanda terima. */
function isPublicPath(pathname: string): boolean {
  if (pathname === "/login" || pathname === "/daftar" || pathname === "/status") return true;
  const seg = pathname.split("/").filter(Boolean);
  return (seg[0] === "invoice" || seg[0] === "rab" || seg[0] === "tanda-terima") && seg.length === 2 && !APP_SEGMENTS.has(seg[1]);
}

/**
 * Pembungkus lama di tiap halaman: kini hanya meneruskan isi.
 * Chrome aplikasi (sidebar/header/nav bawah) dipasang SEKALI oleh
 * AppShell di root layout.
 */
export function Shell({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user, pendingUser, recheckApproval, isDemo, logout, db } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transaksiOpen, setTransaksiOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [concept, setConcept] = useState<MenuItem | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const createRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDrawerOpen(false); setTransaksiOpen(false); setCreateOpen(false);
    setUserOpen(false); setSearchOpen(false); setConcept(null);
  }, [pathname]);
  const publicPath = isPublicPath(pathname);
  useEffect(() => {
    if (!publicPath && ready && !user && !pendingUser) router.replace("/login");
  }, [publicPath, ready, user, pendingUser, router]);
  const [rechecking, setRechecking] = useState(false);
  const [recheckMsg, setRecheckMsg] = useState("");
  useIsoLayoutEffect(() => {
    try {
      setCollapsed(localStorage.getItem("gtg-sidebar") === "ciut");
      const saved = JSON.parse(localStorage.getItem("gtg-sidebar-groups") || "[]");
      if (Array.isArray(saved)) setClosedGroups(saved.filter((x) => typeof x === "string"));
    } catch { /* abaikan */ }
  }, []);

  // Tema personal per akun + ikuti perubahan mode sistem.
  // Salinan perangkat tampil dulu (tanpa kedip), lalu salinan
  // resmi server akun ini menang bila ada (Tahap F). Sebelum SQL
  // preferensi-per-akun, server menjawab belum aktif dan salinan
  // perangkat tetap dipakai.
  useEffect(() => {
    if (!user) return;
    applyThemePreference(loadThemePreference(user.id));
    let alive = true;
    void fetchServerThemePreference(user.id).then(({ pref }) => {
      if (!alive || !pref) return;
      saveThemePreference(user.id, pref);
      applyThemePreference(pref);
    });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const pref = loadThemePreference(user.id);
      if (pref.mode === "system") applyThemePreference(pref);
    };
    mq.addEventListener("change", onChange);
    return () => { alive = false; mq.removeEventListener("change", onChange); };
  }, [user]);

  // Pencarian Ctrl K / Cmd K.
  useEffect(() => {
    if (publicPath) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") {
        setSearchOpen(false); setDrawerOpen(false); setTransaksiOpen(false); setConcept(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [publicPath]);
  useEffect(() => {
    if (searchOpen) {
      setQuery("");
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!userOpen && !createOpen) return;
    const onClick = (e: MouseEvent) => {
      if (userOpen && userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserOpen(false);
      if (createOpen && createRef.current && !createRef.current.contains(e.target as Node)) setCreateOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [userOpen, createOpen]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const clientName = (id: string | null) => clientDisplayName(db.clients.find((c) => c.id === id), "");
    const all: Array<{ label: string; sub: string; href: string; type: string }> = [
      ...db.clients.map((c) => ({ label: clientDisplayName(c), sub: c.whatsapp || c.email || "", href: `/pelanggan/${c.id}`, type: "Pelanggan" })),
      ...db.invoices.map((i) => ({ label: invoiceNoLabel(i.no), sub: clientName(i.client_id), href: `/invoice/detail/${i.id}`, type: "Invoice" })),
      ...db.rabs.map((r) => ({ label: `${rabNoLabel(r.no)} · ${r.title}`, sub: clientName(r.client_id), href: `/rab/detail/${r.id}`, type: "RAB" })),
      ...db.receipts.map((r) => ({ label: `${receiptNoLabel(r.no)} · ${r.item_name}`, sub: clientName(r.client_id), href: `/tanda-terima/detail/${r.id}`, type: "Tanda Terima" })),
      ...db.work.map((w) => {
        const guest = w.client_id ? null : guestForWork(db.schedules, w.id);
        return {
          label: w.description,
          sub: `${guest ? `${guest.name} (Pelanggan Umum)${guest.whatsapp ? ` · ${guest.whatsapp}` : ""}` : clientName(w.client_id)} · ${w.job_type}`,
          href: "/pekerjaan", type: "Pekerjaan",
        };
      }),
      ...db.schedules.map((s) => {
        const guest = s.client_id ? null : resolveScheduleGuest(s).guest;
        return {
          label: s.title,
          sub: guest ? `${guest.name} (Pelanggan Umum)${guest.whatsapp ? ` · ${guest.whatsapp}` : ""}` : clientName(s.client_id),
          href: `/jadwal?tanggal=${s.scheduled_date}`, type: "Jadwal",
        };
      }),
      ...db.products.map((p) => ({ label: p.name, sub: p.category, href: "/produk-jasa?tab=produk", type: "Produk" })),
      ...db.services.map((s) => ({ label: s.name, sub: s.category, href: "/produk-jasa?tab=jasa", type: "Jasa" })),
    ];
    const padat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    return all.filter((x) =>
      `${x.label} ${x.sub} ${x.type}`.toLowerCase().includes(q)
      || (padat(q).length >= 2 && padat(`${x.label} ${x.sub}`).includes(padat(q))),
    ).slice(0, 12);
  }, [db, query]);

  if (publicPath) return <>{children}</>;

  if (ready && !user && pendingUser) {
    return (
      <WelcomeGate
        settings={db.settings}
        name={pendingUser.name}
        email={pendingUser.email}
        menunggu={profileApprovalStatus(pendingUser) === "menunggu"}
        rechecking={rechecking}
        recheckMsg={recheckMsg}
        onRecheck={() => {
          setRechecking(true); setRecheckMsg("");
          void recheckApproval().then((res) => {
            setRechecking(false);
            if (!res.ok) setRecheckMsg(res.error || "Belum aktif. Coba lagi nanti.");
          });
        }}
        onLogout={() => void logout().then(() => router.push("/login"))}
      />
    );
  }

  if (!ready || !user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
        <span className="flex h-16 w-16 animate-pulse items-center justify-center rounded-3xl gtg-accent-bg text-white shadow-glow">
          <Wrench className="h-8 w-8" />
        </span>
        <p className="font-bold text-navy-700 dark:text-slate-50">GTG COMPUTER</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {!ready ? "Memuat aplikasi…" : "Mengarahkan ke halaman masuk…"}
        </p>
      </div>
    );
  }

  const isAdmin = user.role === "admin";
  const visible = (m: MenuItem) => !m.admin || isAdmin;
  const menus = MENUS.filter(visible);
  const menuGroups = MENU_GROUPS
    .map((g) => ({ ...g, items: g.items.filter(visible) }))
    .filter((g) => g.items.length > 0);
  const pageTitle = menus.find((m) => isActive(pathname, m.href))?.label || "GTG COMPUTER";
  const roleLabel = isAdmin ? "Admin" : "Teknisi";
  const transaksiActive = ["/tanda-terima", "/rab", "/invoice"].some((h) => isActive(pathname, h));

  function toggleSidebar() {
    setCollapsed((v) => {
      try { localStorage.setItem("gtg-sidebar", v ? "penuh" : "ciut"); } catch { /* abaikan */ }
      return !v;
    });
  }
  const doLogout = () => void logout().then(() => router.push("/login"));

  const renderItem = (m: MenuItem, opts: { collapsed?: boolean; dark?: boolean } = {}) => {
    const active = isActive(pathname, m.href);
    const cls = cx(
      "group relative flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition duration-200",
      opts.collapsed && "justify-center px-0",
      opts.dark
        ? active ? "bg-white/12 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
        : active ? "gtg-accent-soft-bg gtg-accent-text" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    );
    const inner = (
      <>
        {active && opts.dark && !opts.collapsed && (
          <span aria-hidden className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-full" style={{ backgroundColor: "var(--gtg-accent-2)" }} />
        )}
        <m.icon className={cx("h-5 w-5 shrink-0", active ? (opts.dark ? "text-white" : "gtg-accent-text") : opts.dark ? "text-slate-400" : "text-slate-400")} />
        {!opts.collapsed && <span className="min-w-0 flex-1 truncate">{m.label}</span>}
        {!opts.collapsed && m.concept && (
          <span className="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-amber-300">
            Konsep
          </span>
        )}
      </>
    );
    if (m.concept) {
      return (
        <button key={m.label} type="button" title={opts.collapsed ? `${m.label} (konsep)` : undefined}
          onClick={() => { setConcept(m); setDrawerOpen(false); }} className={cls}>
          {inner}
        </button>
      );
    }
    return (
      <Link key={m.href} href={m.href!} title={opts.collapsed ? m.label : undefined}
        aria-current={active ? "page" : undefined} className={cls}>
        {inner}
      </Link>
    );
  };

  function toggleGroup(label: string) {
    setClosedGroups((prev) => {
      const next = prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label];
      try { localStorage.setItem("gtg-sidebar-groups", JSON.stringify(next)); } catch { /* abaikan */ }
      return next;
    });
  }

  const navGroups = (opts: { collapsed?: boolean; dark?: boolean }) => (
    <>
      <div className="space-y-1">{renderItem(HOME_ITEM, opts)}</div>
      {menuGroups.map((group) => {
        const hasActive = group.items.some((m) => isActive(pathname, m.href));
        const open = opts.collapsed || hasActive || !closedGroups.includes(group.label);
        const panelId = `menu-grup-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}${opts.dark ? "" : "-terang"}`;
        return (
          <div key={group.label} className={opts.collapsed ? "mt-5" : "mt-2"}>
            {opts.collapsed ? (
              <div className="mx-3 mb-3 border-t border-white/10" aria-hidden />
            ) : (
              <button type="button" onClick={() => toggleGroup(group.label)}
                aria-expanded={open} aria-controls={panelId}
                aria-label={`${open ? "Tutup" : "Buka"} grup menu ${group.label}`}
                className={cx("flex min-h-[48px] w-full items-center justify-between rounded-xl px-3.5 py-2 text-left text-[10px] font-extrabold uppercase tracking-[0.18em] transition",
                  opts.dark ? "text-slate-400 hover:bg-white/10 hover:text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200")}>
                <span>{group.label}</span>
                <ChevronDown aria-hidden className={cx("h-4 w-4 shrink-0 transition-transform duration-300", !open && "-rotate-90")} />
              </button>
            )}
            <div id={panelId} aria-hidden={!open}
              className={cx("grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
              <div className="min-h-0 overflow-hidden">
                <div className="space-y-1 pb-1">{group.items.map((m) => renderItem(m, opts))}</div>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );

  const profileBlock = (dark: boolean) => (
    <Link href="/pengaturan#profil"
      className={cx("flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2.5 transition",
        dark ? "bg-white/5 ring-1 ring-white/10 hover:bg-white/10" : "bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700/70")}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full gtg-accent-bg text-sm font-extrabold text-white">
        {initials(user.name)}
      </span>
      <span className="min-w-0 leading-tight">
        <span className={cx("block truncate text-sm font-bold", dark ? "text-white" : "text-navy-700 dark:text-slate-50")}>{user.name}</span>
        <span className={cx("block truncate text-xs", dark ? "text-slate-300" : "text-slate-500 dark:text-slate-400")}>
          {roleLabel} · {user.email}
        </span>
      </span>
    </Link>
  );

  return (
    <div className="min-h-dvh w-full min-w-0">
      {/* Sidebar desktop */}
      <aside className={cx(
        "gtg-sidebar-bg fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden text-white transition-[width] duration-300 lg:flex print:hidden",
        collapsed ? "w-20" : "w-64",
      )}>
        <div className={cx("flex items-center gap-3 px-5 pb-4 pt-6", collapsed && "justify-center px-2")}>
          <AppLogo settings={db.settings} size={44} />
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-lg font-extrabold tracking-tight">GTG COMPUTER</span>
              <span className="block text-[11px] font-semibold tracking-widest text-slate-300">Business System</span>
            </span>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Menu utama">
          {navGroups({ collapsed, dark: true })}
        </nav>
        <div className="border-t border-white/10 p-3">
          {!collapsed && profileBlock(true)}
          <div className={cx("mt-2 flex gap-1", collapsed && "flex-col items-center")}>
            <button type="button" onClick={toggleSidebar}
              aria-label={collapsed ? "Lebarkan menu samping" : "Ciutkan menu samping"}
              title={collapsed ? "Lebarkan menu" : "Ciutkan menu"}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white">
              {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <><PanelLeftClose className="h-5 w-5" /> Ciutkan</>}
            </button>
            <button type="button" onClick={doLogout} title="Keluar"
              className={cx("flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-slate-300 transition hover:bg-red-500/15 hover:text-red-200", collapsed ? "w-11" : "flex-1")}>
              <LogOut className="h-5 w-5" /> {!collapsed && "Keluar"}
            </button>
          </div>
        </div>
      </aside>

      <div className={cx("w-full min-w-0 transition-[padding] duration-300", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        {/* Header lengket */}
        <header className="glass sticky top-0 z-40 border-b border-slate-200/70 dark:border-slate-800 print:hidden">
          <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-1.5 px-3 sm:gap-3 sm:px-6 md:px-8 xl:px-10">
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Buka menu"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
              <Menu className="h-6 w-6" />
            </button>
            <h2 className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight text-navy-700 dark:text-slate-50 lg:text-lg">
              {pageTitle}
            </h2>
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Cari data"
              className="hidden min-h-[48px] w-56 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-3.5 text-sm text-slate-400 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-500 md:flex xl:w-72">
              <Search className="h-4 w-4 shrink-0" />
              <span className="flex-1 text-left">Cari data…</span>
              <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">Ctrl K</kbd>
            </button>
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Cari data"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden">
              <Search className="h-5 w-5" />
            </button>
            <div className="relative shrink-0" ref={createRef}>
              <button type="button" onClick={() => setCreateOpen((v) => !v)} aria-haspopup="menu" aria-expanded={createOpen}
                aria-label="Buat Baru"
                className="flex min-h-[48px] items-center gap-1.5 rounded-xl gtg-accent-solid px-3 py-3 text-sm font-bold text-white shadow-glow transition hover:-translate-y-px hover:brightness-110 sm:px-4">
                <Plus className="h-5 w-5 shrink-0" />
                <span className="hidden sm:inline">Buat Baru</span>
              </button>
              {createOpen && (
                <div role="menu" aria-label="Buat Baru"
                  className="absolute right-0 top-[calc(100%+8px)] w-56 max-w-[calc(100vw-1.5rem)] animate-pop-in rounded-2xl border border-slate-200/90 bg-white p-2 shadow-lift dark:border-slate-800 dark:bg-slate-900">
                  {CREATE_ITEMS.map((item) => (
                    <Link key={item.label} href={item.href} role="menuitem"
                      className="flex min-h-[48px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                      <item.icon className="h-[18px] w-[18px] gtg-accent-text" /> {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <ThemeToggle />
            <div className="relative shrink-0" ref={userMenuRef}>
              <button type="button" onClick={() => setUserOpen((v) => !v)} aria-haspopup="menu" aria-expanded={userOpen}
                aria-label="Menu profil"
                className="flex min-h-[48px] items-center gap-2 rounded-full border border-slate-200/90 bg-white/70 py-1 pl-1 pr-1 shadow-card transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/70 sm:pr-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full gtg-accent-bg text-xs font-extrabold text-white">{initials(user.name)}</span>
                <ChevronDown className={cx("hidden h-4 w-4 shrink-0 text-slate-400 transition sm:block", userOpen && "rotate-180")} />
              </button>
              {userOpen && (
                <div role="menu" className="absolute right-0 top-[calc(100%+8px)] w-64 max-w-[calc(100vw-1.5rem)] animate-pop-in rounded-2xl border border-slate-200/90 bg-white p-2 shadow-lift dark:border-slate-800 dark:bg-slate-900">
                  <div className="px-3 py-2.5">
                    <p className="truncate text-sm font-extrabold text-navy-700 dark:text-slate-50">{user.name}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                    <span className="mt-1.5 inline-flex rounded-full gtg-accent-soft-bg px-2 py-0.5 text-[11px] font-extrabold gtg-accent-text">{roleLabel}</span>
                  </div>
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  <Link href="/pengaturan#profil" role="menuitem" className="flex min-h-[48px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Users className="h-[18px] w-[18px] gtg-accent-text" /> Profil akun
                  </Link>
                  <Link href="/pengaturan" role="menuitem" className="flex min-h-[48px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Settings className="h-[18px] w-[18px] gtg-accent-text" /> Pengaturan
                  </Link>
                  <button type="button" role="menuitem" onClick={doLogout}
                    className="flex min-h-[48px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">
                    <LogOut className="h-[18px] w-[18px]" /> Keluar
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {isDemo && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 print:hidden">
            Mode Demo — data contoh tersimpan di browser ini saja. Isi environment Supabase untuk mode penuh (lihat README).
          </div>
        )}
        <main className="mx-auto w-full min-w-0 max-w-[1600px] px-3 pb-28 pt-5 sm:px-6 md:px-8 lg:pb-12 lg:pt-7 xl:px-10">
          <div key={pathname} className="min-w-0 animate-fade-up">{children}</div>
        </main>
      </div>

      {/* Drawer menu HP */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/55 backdrop-blur-[2px] lg:hidden print:hidden" onClick={() => setDrawerOpen(false)}>
          <div className="gtg-sidebar-bg absolute inset-y-0 left-0 flex w-[85vw] max-w-xs flex-col text-white shadow-lift"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Menu utama">
            <div className="flex items-center gap-3 px-5 pb-3 pt-6">
              <AppLogo settings={db.settings} size={42} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-extrabold tracking-tight">GTG COMPUTER</span>
                <span className="block text-[11px] font-semibold tracking-widest text-slate-300">Business System</span>
              </span>
              <button type="button" aria-label="Tutup menu" onClick={() => setDrawerOpen(false)}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/10 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Menu utama HP">
              {navGroups({ dark: true })}
            </nav>
            <div className="border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {profileBlock(true)}
              <button type="button" onClick={doLogout}
                className="mt-2 flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-slate-300 transition hover:bg-red-500/15 hover:text-red-200">
                <LogOut className="h-5 w-5 shrink-0" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hub Transaksi HP (Admin) */}
      {transaksiOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/55 backdrop-blur-[2px] lg:hidden print:hidden" onClick={() => setTransaksiOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-2xl animate-sheet-up rounded-t-[28px] bg-white p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift dark:bg-slate-900 sm:p-5"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Transaksi">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden />
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-extrabold text-navy-700 dark:text-slate-50">Transaksi</h3>
              <button type="button" aria-label="Tutup" onClick={() => setTransaksiOpen(false)}
                className="flex h-12 w-12 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MENU_GROUPS[1].items.filter(visible).map((m) => renderItem(m, {}))}
            </div>
          </div>
        </div>
      )}

      {/* Pencarian Ctrl K */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/55 p-3 backdrop-blur-[2px] print:hidden" onClick={() => setSearchOpen(false)}>
          <div className="mx-auto mt-[8dvh] w-full max-w-xl animate-pop-in overflow-hidden rounded-3xl bg-white shadow-lift dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Cari data">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 dark:border-slate-800">
              <Search className="h-5 w-5 shrink-0 text-slate-400" />
              <input ref={searchInputRef} value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari pelanggan, invoice, RAB, pekerjaan…"
                aria-label="Cari data"
                className="min-h-[56px] min-w-0 flex-1 bg-transparent text-base font-semibold text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100" />
              <button type="button" aria-label="Tutup pencarian" onClick={() => setSearchOpen(false)}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[55dvh] overflow-y-auto p-2">
              {query.trim() === "" ? (
                <p className="px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500">
                  Ketik nama pelanggan, nomor dokumen, atau kata kunci pekerjaan.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500">
                  Tidak ada hasil untuk “{query.trim()}”.
                </p>
              ) : searchResults.map((r, i) => (
                <Link key={`${r.href}-${i}`} href={r.href}
                  className="flex min-h-[52px] items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-slate-100 dark:hover:bg-slate-800">
                  <span className="shrink-0 rounded-full gtg-accent-soft-bg px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide gtg-accent-text">{r.type}</span>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-sm font-bold text-navy-700 dark:text-slate-50">{r.label}</span>
                    {r.sub && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{r.sub}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Menu konsep belum aktif */}
      {concept && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/55 p-3 backdrop-blur-[2px] print:hidden sm:items-center" onClick={() => setConcept(null)}>
          <div className="w-full max-w-md animate-pop-in rounded-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-lift dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${concept.label} konsep`}>
            <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              Konsep / Belum Aktif
            </span>
            <h3 className="mt-3 text-lg font-extrabold text-navy-700 dark:text-slate-50">{concept.label}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{concept.concept}</p>
            <button type="button" onClick={() => setConcept(null)}
              className="mt-4 min-h-[48px] w-full rounded-xl gtg-accent-solid px-5 py-3 text-sm font-bold text-white shadow-glow transition hover:brightness-110">
              Mengerti
            </button>
          </div>
        </div>
      )}

      {/* Navigasi bawah HP: Admin 4 tujuan, Teknisi 3 tanpa Transaksi */}
      <nav className="glass fixed inset-x-0 bottom-0 z-40 w-full border-t border-slate-200/80 pb-[env(safe-area-inset-bottom)] dark:border-slate-800 lg:hidden print:hidden" aria-label="Navigasi bawah">
        <div className={cx("mx-auto grid w-full max-w-lg px-1 md:max-w-xl", isAdmin ? "grid-cols-4" : "grid-cols-3")}>
          {[
            { href: "/", label: "Beranda", icon: Home },
            { href: "/pekerjaan", label: "Pekerjaan", icon: Briefcase },
            { href: "/jadwal", label: "Jadwal", icon: CalendarDays },
          ].map((m) => {
            const active = isActive(pathname, m.href);
            return (
              <Link key={m.href} href={m.href} aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[11px] font-bold transition",
                  active ? "gtg-accent-text" : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
                )}>
                <span className={cx("flex h-8 w-12 items-center justify-center rounded-full transition min-[400px]:w-14",
                  active && "gtg-accent-soft-bg")}>
                  <m.icon className="h-5 w-5" />
                </span>
                {m.label}
              </Link>
            );
          })}
          {isAdmin && (
            <button type="button" onClick={() => setTransaksiOpen(true)} aria-haspopup="dialog"
              className={cx(
                "flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[11px] font-bold transition",
                transaksiActive ? "gtg-accent-text" : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
              )}>
              <span className={cx("flex h-8 w-12 items-center justify-center rounded-full transition min-[400px]:w-14",
                transaksiActive && "gtg-accent-soft-bg")}>
                <Receipt className="h-5 w-5" />
              </span>
              Transaksi
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
