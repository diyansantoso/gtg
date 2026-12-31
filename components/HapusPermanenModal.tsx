"use client";

/**
 * Modal Hapus Permanen kartu pekerjaan (khusus admin).
 *
 * Pratinjau persis apa yang ikut terhapus dan apa yang
 * dipertahankan, pilihan invoice (pertahankan jadi Belum
 * Terhubung / ikut hapus hanya bila belum ada pembayaran),
 * dan konfirmasi ketik HAPUS. Notice proses + hasil tampil
 * di dalam modal dekat tombolnya; sukses diteruskan ke
 * halaman agar notice bertahan di atas daftar.
 */
import { useMemo, useState } from "react";
import { CheckCircle2, ShieldAlert, Trash2, TriangleAlert } from "lucide-react";
import { Btn, ErrorBox, Field, FormActions, Modal, inputCls } from "./ui";
import { useStore } from "../lib/store";
import { buildWorkDeletePreview, invoiceDeleteBlockReason } from "../lib/hapus-permanen";
import { formatRp, invoiceNoLabel } from "../lib/utils";
import { cx } from "../lib/utils";

export function HapusPermanenModal({ workId, onClose, onDeleted }: {
  workId: string;
  onClose: () => void;
  /** Dipanggil sesudah berhasil; halaman menampilkan notice hasil. */
  onDeleted: (text: string) => void;
}) {
  const { db, deleteWorkPermanent } = useStore();
  const preview = useMemo(() => buildWorkDeletePreview(db, workId), [db, workId]);
  const [deleteInvoice, setDeleteInvoice] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  if (!preview) {
    return (
      <Modal title="Hapus Permanen" onClose={onClose}>
        <ErrorBox text="Pekerjaan tidak ditemukan. Muat ulang halaman lalu coba lagi." />
        <FormActions><Btn variant="outline" onClick={onClose}>Tutup</Btn></FormActions>
      </Modal>
    );
  }

  const blockReason = invoiceDeleteBlockReason(preview);
  const confirmed = typed.trim().toUpperCase() === "HAPUS";

  async function run() {
    if (busy || !confirmed || !preview) return;
    setBusy(true);
    setNotice({ ok: true, text: "Menghapus permanen…" });
    const res = await deleteWorkPermanent(workId, {
      deleteInvoice: deleteInvoice && preview.canDeleteInvoice,
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({ ok: false, text: `Tidak terhapus: ${res.error || "penghapusan gagal. Coba lagi."}` });
      return;
    }
    onDeleted(
      `Berhasil: pekerjaan "${preview.work.description}" dihapus permanen beserta jadwal/dokumen terhubungnya.`
      + (preview.invoice
        ? deleteInvoice && preview.canDeleteInvoice
          ? ` Invoice ${invoiceNoLabel(preview.invoice.no)} ikut dihapus (belum ada pembayaran).`
          : ` Invoice ${invoiceNoLabel(preview.invoice.no)} dipertahankan dan kembali Belum Terhubung.`
        : "")
      + " Tercatat di Audit Log.",
    );
    onClose();
  }

  const listCls = "space-y-1.5 text-sm leading-relaxed";
  return (
    <Modal title="Hapus Permanen Pekerjaan" onClose={onClose}>
      <div className="space-y-4">
        <p className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold leading-relaxed text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <span>
            Khusus admin, untuk data salah/tes. Penghapusan ini permanen dan
            tidak bisa dikembalikan, termasuk status Selesai/Invoice Dibuat.
            Periksa pratinjau di bawah sebelum melanjutkan.
          </span>
        </p>

        <div>
          <h3 className="text-sm font-extrabold text-red-700 dark:text-red-300">Ikut terhapus permanen</h3>
          <ul className={cx(listCls, "mt-1.5 text-slate-700 dark:text-slate-200")}>
            {preview.willDelete.map((line) => (
              <li key={line} className="flex gap-2">
                <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden />
                <span className="min-w-0 break-words">{line}</span>
              </li>
            ))}
            {preview.invoice && deleteInvoice && preview.canDeleteInvoice && (
              <li className="flex gap-2">
                <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden />
                <span className="min-w-0 break-words">
                  Invoice {invoiceNoLabel(preview.invoice.no)} beserta itemnya (belum ada pembayaran/kas)
                </span>
              </li>
            )}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">Dipertahankan</h3>
          <ul className={cx(listCls, "mt-1.5 text-slate-700 dark:text-slate-200")}>
            {(preview.invoice && deleteInvoice && preview.canDeleteInvoice
              ? preview.willKeepIfInvoiceKept.filter((line) => !line.startsWith("Invoice "))
              : preview.willKeepIfInvoiceKept
            ).map((line) => (
              <li key={line} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span className="min-w-0 break-words">{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {preview.invoice && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-extrabold text-navy-700 dark:text-slate-50">
              Invoice {invoiceNoLabel(preview.invoice.no)} bagaimana?
            </legend>
            <label className={cx(
              "flex min-h-[52px] cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 transition",
              !deleteInvoice
                ? "border-transparent gtg-accent-soft-bg ring-2 ring-[var(--gtg-accent)]"
                : "border-slate-200 hover:border-slate-300 dark:border-slate-700",
            )}>
              <input type="radio" name="invoice-hapus-permanen" checked={!deleteInvoice}
                onChange={() => setDeleteInvoice(false)} className="mt-1 h-5 w-5 shrink-0 accent-[#2563eb]" />
              <span className="min-w-0">
                <span className="block text-sm font-extrabold text-navy-700 dark:text-slate-50">
                  Pertahankan invoice (disarankan)
                </span>
                <span className="block text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                  Invoice tetap utuh, tautannya dilepas menjadi Belum Terhubung.
                  Pembayaran, kas, dan stok tidak berubah.
                </span>
              </span>
            </label>
            <label className={cx(
              "flex min-h-[52px] items-start gap-3 rounded-2xl border px-4 py-3 transition",
              !preview.canDeleteInvoice
                ? "cursor-not-allowed border-slate-200 opacity-60 dark:border-slate-700"
                : deleteInvoice
                  ? "cursor-pointer border-red-300 bg-red-50 ring-2 ring-red-400 dark:border-red-800 dark:bg-red-950/40"
                  : "cursor-pointer border-slate-200 hover:border-slate-300 dark:border-slate-700",
            )}>
              <input type="radio" name="invoice-hapus-permanen" checked={deleteInvoice}
                disabled={!preview.canDeleteInvoice}
                onChange={() => setDeleteInvoice(true)} className="mt-1 h-5 w-5 shrink-0 accent-[#dc2626]" />
              <span className="min-w-0">
                <span className="block text-sm font-extrabold text-navy-700 dark:text-slate-50">
                  Ikut hapus invoice permanen
                </span>
                <span className="block text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {preview.canDeleteInvoice
                    ? "Belum ada pembayaran/kas pada invoice ini, jadi aman ikut dihapus. Stok produk terlacak kembali tercatat."
                    : blockReason}
                  {preview.paymentCount > 0 && ` Kas tercatat ${formatRp(preview.paymentTotal)} dari ${preview.paymentCount} pembayaran.`}
                </span>
              </span>
            </label>
          </fieldset>
        )}

        <Field label="Ketik HAPUS untuk mengonfirmasi"
          hint={`Pekerjaan yang dihapus: "${preview.work.description}".`}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)}
            placeholder="HAPUS" autoComplete="off" aria-label="Ketik HAPUS untuk mengonfirmasi"
            className={inputCls} />
        </Field>

        {notice && (
          <p role={notice.ok ? "status" : "alert"} className={cx(
            "flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-bold leading-relaxed",
            notice.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
          )}>
            {notice.ok
              ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
            <span>{notice.text}</span>
          </p>
        )}

        <FormActions>
          <Btn variant="danger" disabled={busy || !confirmed} onClick={() => void run()} className="flex-1">
            <Trash2 className="h-4 w-4" aria-hidden />
            {busy ? "Menghapus permanen…" : "Hapus Permanen Sekarang"}
          </Btn>
          <Btn variant="outline" disabled={busy} onClick={onClose}>Batal</Btn>
        </FormActions>
        {!confirmed && (
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Tombol Hapus Permanen aktif sesudah kata HAPUS diketik persis.
          </p>
        )}
      </div>
    </Modal>
  );
}
