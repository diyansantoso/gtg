import { CheckCheck } from "lucide-react";
import type { SelesaiTuntasInfo } from "../lib/selesai-tuntas";

/** Label Selesai Tuntas hijau teal centang ganda; kekurangan netral. */
export function SelesaiTuntasLabel({ info }: { info: SelesaiTuntasInfo | null }) {
  if (!info) return null;
  if (info.tuntas) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm dark:bg-teal-500">
        <CheckCheck className="h-3.5 w-3.5" aria-hidden /> {info.label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
      {info.label}
    </span>
  );
}
