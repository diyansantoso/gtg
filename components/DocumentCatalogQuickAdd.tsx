"use client";

import { useState } from "react";
import { CheckCircle2, PackagePlus, Wrench } from "lucide-react";
import { Btn, Modal } from "./ui";
import { ProductForm } from "./ProductForm";
import { ServiceForm } from "./ServiceForm";
import type { Product, Service } from "../lib/types";

/**
 * Tambah produk/jasa baru langsung dari form Invoice/RAB tanpa pindah
 * halaman. Item dokumen yang sudah diisi tidak hilang karena editor
 * tetap terbuka di belakang modal; sesudah tersimpan, katalog baru
 * langsung dimasukkan sebagai item dokumen oleh editor.
 */
export function DocumentCatalogQuickAdd({
  onProductCreated,
  onServiceCreated,
}: {
  onProductCreated: (product: Product) => void;
  onServiceCreated: (service: Service) => void;
}) {
  const [open, setOpen] = useState<"product" | "service" | null>(null);
  const [notice, setNotice] = useState("");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Btn variant="outline" onClick={() => { setNotice(""); setOpen("product"); }}>
          <PackagePlus className="h-4 w-4" /> Tambah Produk Baru
        </Btn>
        <Btn variant="outline" onClick={() => { setNotice(""); setOpen("service"); }}>
          <Wrench className="h-4 w-4" /> Tambah Jasa Baru
        </Btn>
      </div>
      {notice && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </p>
      )}

      {open === "product" && (
        <Modal title="Tambah Produk Baru" onClose={() => setOpen(null)}>
          <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
            Produk tersimpan ke katalog Produk &amp; Jasa dan langsung masuk sebagai item dokumen ini. Item yang sudah kamu isi tidak hilang.
          </p>
          <ProductForm
            initial={{}}
            onClose={() => setOpen(null)}
            onSaved={(product) => {
              onProductCreated(product);
              setNotice(`Produk "${product.name}" berhasil disimpan dan sudah masuk sebagai item dokumen.`);
            }}
          />
        </Modal>
      )}
      {open === "service" && (
        <Modal title="Tambah Jasa Baru" onClose={() => setOpen(null)}>
          <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
            Jasa tersimpan ke katalog Produk &amp; Jasa dan langsung masuk sebagai item dokumen ini. Item yang sudah kamu isi tidak hilang.
          </p>
          <ServiceForm
            initial={{}}
            onClose={() => setOpen(null)}
            onSaved={(service) => {
              onServiceCreated(service);
              setNotice(`Jasa "${service.name}" berhasil disimpan dan sudah masuk sebagai item dokumen.`);
            }}
            onUseExisting={(service) => {
              onServiceCreated(service);
              setNotice(`Jasa "${service.name}" yang sudah ada sudah masuk sebagai item dokumen.`);
              setOpen(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
