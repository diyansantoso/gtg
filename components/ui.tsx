"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Inbox, TriangleAlert, X } from "lucide-react";
import { cx, STATUS_LABEL } from "../lib/utils";

export const inputCls =
  "min-h-12 w-full min-w-0 rounded-[11px] border border-slate-300/90 bg-white px-4 py-3 text-base text-slate-800 shadow-[inset_0_1px_2px_rgba(20,43,74,0.04)] outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-brand/25 sm:text-sm";
export const labelCls = "mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx(
      "min-w-0 rounded-[14px] border border-slate-200/80 bg-white shadow-card transition-shadow dark:border-slate-800 dark:bg-slate-900 dark:shadow-card-dark",
      className,
    )}>{children}</section>
  );
}
export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 dark:border-slate-800 sm:px-5">
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-extrabold tracking-tight text-navy-700 dark:text-slate-50">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="min-w-0 max-w-full">{action}</div>}
    </div>
  );
}
export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("min-w-0 px-3.5 py-4 sm:px-5", className)}>{children}</div>;
}
export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex min-w-0 flex-col gap-3 print:hidden sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0 sm:flex-1 sm:basis-56">
        <h1 className="break-words text-2xl font-extrabold tracking-tight text-navy-700 dark:text-slate-50 sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-xl text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="min-w-0 w-full sm:w-auto sm:max-w-full">{action}</div>}
    </div>
  );
}
export function Btn({ children, onClick, variant = "primary", disabled, type = "button", className }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "navy" | "outline" | "danger" | "ghost";
  disabled?: boolean; type?: "button" | "submit"; className?: string;
}) {
  const styles = {
    primary: "bg-aurora text-white shadow-glow hover:brightness-110 active:brightness-95",
    navy: "bg-navy-700 text-white shadow-card hover:bg-navy-600 dark:bg-navy-600 dark:hover:bg-navy-500",
    outline: "border border-slate-300 bg-white/60 text-slate-700 hover:border-brand/50 hover:bg-brand/5 hover:text-brand dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:text-sky2",
    danger: "bg-red-600 text-white shadow-card hover:bg-red-700",
    ghost: "text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800",
  }[variant];
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[11px] px-4 py-3 text-[15px] font-bold transition duration-200 hover:-translate-y-px active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 sm:text-sm",
        styles, className,
      )}>
      {children}
    </button>
  );
}
export function StatusBadge({ status }: { status: string }) {
  const color =
    status === "lunas" || status === "selesai" || status === "disetujui" || status === "siap_diambil" ? "bg-emerald-100 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300" :
    status === "dp" || status === "menunggu" || status === "diterima" ? "bg-amber-100 text-amber-700 ring-amber-600/25 dark:bg-amber-950/60 dark:text-amber-300" :
    status === "terjadwal" || status === "terkirim" || status === "proses" ? "bg-sky-100 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300" :
    status === "belum_lunas" ? "bg-red-100 text-red-700 ring-red-600/20 dark:bg-red-950/60 dark:text-red-300" :
    "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300";
  const dot =
    status === "lunas" || status === "selesai" || status === "disetujui" || status === "siap_diambil" ? "bg-emerald-500" :
    status === "dp" || status === "menunggu" || status === "diterima" ? "bg-amber-500" :
    status === "terjadwal" || status === "terkirim" || status === "proses" ? "bg-sky-500" :
    status === "belum_lunas" ? "bg-red-500" :
    "bg-slate-400";
  return (
    <span className={cx("inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset", color)}>
      <span className={cx("h-1.5 w-1.5 rounded-full", dot)} aria-hidden />
      {STATUS_LABEL[status] || status}
    </span>
  );
}
export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  // Portal ke document.body: modal di dalam pembungkus animate-fade-up
  // (transform) membuat elemen fixed menempel ke area konten, bukan layar,
  // sehingga header/menu bawah tetap terlihat di HP.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-navy-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div
        className={cx("h-[100dvh] max-h-[100dvh] w-full min-w-0 animate-sheet-up overflow-y-auto overscroll-contain bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-0 shadow-lift [scroll-padding-bottom:8.5rem] [scroll-padding-top:5rem] dark:bg-slate-900 dark:shadow-card-dark sm:h-auto sm:max-h-[92dvh] sm:max-w-xl sm:animate-pop-in sm:rounded-[28px] sm:px-6 sm:pb-5 md:max-w-2xl", wide && "sm:max-w-[880px] md:max-w-[880px]")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between gap-3 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:-mx-6 sm:px-6 sm:pt-5">
          <h3 className="text-lg font-extrabold tracking-tight text-navy-700 dark:text-slate-50">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Tutup"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
export function Empty({ text }: { text: string }) {
  return (
    <div className="col-span-full flex flex-col items-center px-4 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-aurora-soft text-brand dark:text-sky2">
        <Inbox className="h-7 w-7" />
      </span>
      <p className="mt-3 max-w-sm text-sm font-medium text-slate-500 dark:text-slate-400">{text}</p>
    </div>
  );
}
export function ErrorBox({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  ) : null;
}
export function Field({ label, optional, hint, children }: {
  label: string; optional?: boolean; hint?: string; children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label className={labelCls}>
        {label}
        {optional && <span className="ml-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">(opsional)</span>}
      </label>
      {children}
      {hint && <span className="mt-1 block text-xs font-normal text-slate-400 dark:text-slate-500">{hint}</span>}
    </div>
  );
}
/**
 * Bilah aksi form yang selalu terlihat: lengket di dasar modal
 * (full-screen di HP) atau di atas navigasi bawah untuk form halaman.
 * `summary` menampilkan total ringkas di samping tombol simpan.
 */
export function FormActions({ children, summary, inModal = true }: {
  children: ReactNode; summary?: ReactNode; inModal?: boolean;
}) {
  return (
    <div className={cx(
      "sticky z-30 mt-5 border-t border-slate-200/90 bg-white/95 px-4 py-3 shadow-[0_-10px_28px_rgba(15,35,65,0.10)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95",
      inModal
        ? "-mx-4 bottom-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6"
        : "-mx-3.5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] rounded-b-3xl sm:-mx-5 lg:bottom-4",
    )}>
      {summary && <div className="mb-2 flex items-center justify-between gap-3 text-sm">{summary}</div>}
      <div className="flex gap-2">{children}</div>
    </div>
  );
}
/** Bilah pencarian/filter yang lengket di bawah header saat digulir. */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx(
      "glass sticky top-[4.25rem] z-30 mb-4 flex flex-col gap-2 rounded-3xl border border-slate-200/80 p-2.5 shadow-card dark:border-slate-800 dark:shadow-card-dark sm:flex-row sm:items-center lg:top-[5.25rem]",
      className,
    )}>{children}</div>
  );
}
