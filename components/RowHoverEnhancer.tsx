"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Baris daftar mudah dipilih (permintaan Diyan 31 Dec 2026):
 * kursor di baris mana pun -> baris ter-highlight lembut GTG dan
 * klik/ketuk di mana saja membuka detail, tidak harus judulnya.
 * Tombol/link/input di dalam baris tetap bekerja sendiri.
 * Hanya halaman dengan detail yang tidak ambigu yang dibuat
 * bisa diklik; halaman lain cukup highlight hover dari CSS.
 */
const CLICKABLE_PATHS = ["/", "/invoice", "/rab", "/tanda-terima", "/pelanggan", "/pembayaran", "/laporan", "/produk-jasa", "/jadwal", "/pekerjaan", "/persediaan"];
const DETAIL_LINK = 'a[href*="/invoice/detail/"], a[href*="/rab/detail/"], a[href*="/tanda-terima/detail/"], a[href^="/pelanggan/"], a[href^="/produk/"], a[href^="/pekerjaan?kartu="]';
const INTERACTIVE = 'a, button, input, select, textarea, label, [role="menuitem"], [role="button"]';

function rowOf(link: HTMLAnchorElement): HTMLElement | null {
  const tr = link.closest("tr");
  if (tr) return tr as HTMLElement;
  let el: HTMLElement | null = link.parentElement;
  while (el && el.tagName !== "MAIN") {
    const cls = el.className || "";
    if (typeof cls === "string" && cls.includes("rounded-3xl") && cls.includes("border")) return el;
    if (typeof cls === "string" && cls.includes("border-b") && el.getBoundingClientRect().height < 220) return el;
    el = el.parentElement;
  }
  return null;
}

export function RowHoverEnhancer() {
  const router = useRouter();
  const pathname = usePathname() || "";
  useEffect(() => {
    if (!CLICKABLE_PATHS.some((p) => pathname === p || (p !== "/" && pathname.startsWith(p + "/")))) return;
    if (pathname.includes("/detail/") || pathname.includes("/baru") || pathname.includes("/edit")) return;
    const main = document.querySelector("main");
    if (!main) return;
    const scan = () => {
      main.querySelectorAll<HTMLAnchorElement>(DETAIL_LINK).forEach((link) => {
        const row = rowOf(link);
        if (!row || row.dataset.gtgRowLink) return;
        row.dataset.gtgRowLink = link.getAttribute("href") || "";
        row.classList.add("gtg-row-clickable");
        if (!row.hasAttribute("tabindex")) row.tabIndex = 0;
        row.setAttribute("aria-label", `Buka detail: ${(link.textContent || "").trim().slice(0, 80)}`);
      });
    };
    const scanExtra = () => {
      // Kartu Pekerjaan: klik area kosong membuka Detail Kartu.
      if (pathname === "/pekerjaan") {
        main.querySelectorAll<HTMLElement>('[id^="kartu-"]').forEach((row) => {
          if (row.dataset.gtgRowLink) return;
          const id = row.id.replace("kartu-", "");
          row.dataset.gtgRowLink = `/pekerjaan?kartu=${id}&detail=1`;
          row.classList.add("gtg-row-clickable");
          if (!row.hasAttribute("tabindex")) row.tabIndex = 0;
        });
      }
      // Persediaan: klik baris membuka Sesuaikan Stok produk itu.
      if (pathname === "/persediaan") {
        main.querySelectorAll<HTMLElement>("li").forEach((row) => {
          if (row.dataset.gtgRowLink) return;
          const btn = Array.from(row.querySelectorAll("button")).find((b) => (b.textContent || "").includes("Sesuaikan Stok"));
          if (!btn) return;
          row.dataset.gtgRowLink = "#sesuaikan-stok";
          row.classList.add("gtg-row-clickable");
          if (!row.hasAttribute("tabindex")) row.tabIndex = 0;
        });
      }
    };
    const scanAll = () => { scan(); scanExtra(); };
    scanAll();
    const obs = new MutationObserver(scanAll);
    obs.observe(main, { childList: true, subtree: true });
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(INTERACTIVE)) return;
      const row = t.closest<HTMLElement>("[data-gtg-row-link]");
      const href = row?.dataset.gtgRowLink;
      if (href === "#sesuaikan-stok" && row) {
        Array.from(row.querySelectorAll("button")).find((b) => (b.textContent || "").includes("Sesuaikan Stok"))?.click();
      } else if (href) router.push(href);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const t = e.target as HTMLElement;
      if (t.closest(INTERACTIVE)) return;
      const row = t.closest<HTMLElement>("[data-gtg-row-link]");
      const href = row?.dataset.gtgRowLink;
      if (href === "#sesuaikan-stok" && row) {
        e.preventDefault();
        Array.from(row.querySelectorAll("button")).find((b) => (b.textContent || "").includes("Sesuaikan Stok"))?.click();
      } else if (href) { e.preventDefault(); router.push(href); }
    };
    main.addEventListener("click", onClick);
    main.addEventListener("keydown", onKey);
    return () => { obs.disconnect(); main.removeEventListener("click", onClick); main.removeEventListener("keydown", onKey); };
  }, [pathname, router]);
  return null;
}
