"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownCircle, ArrowUpCircle, Boxes, CheckCircle2, History,
  Minus, Package, Plus, Search, TriangleAlert,
} from "lucide-react";
import { Shell } from "../../components/Shell";
import { Btn, Card, CardBody, CardHeader, Empty, ErrorBox, Field, Modal, PageTitle, inputCls } from "../../components/ui";
import { useStore } from "../../lib/store";
import { cx, formatDateTimeId, formatRp } from "../../lib/utils";
import { SortMenu, useSortPreference } from "../../components/SortControls";
import { sortRows, statusRank, type SortColumn } from "../../lib/sort";
import type { Product, StockMovement } from "../../lib/types";

const REASON_OPTIONS = [
  "Stok awal",
  "Pembelian / stok masuk",
  "Terjual di toko",
  "Dipakai pekerjaan",
  "Retur pelanggan",
  "Retur ke supplier",
  "Rusak / hilang",
  "Koreksi hitung fisik",
  "Lainnya",
];

type Filter = "semua" | "ada" | "menipis" | "habis" | "belum";

function stockState(p: Product): { key: Filter; label: string; cls: string } {
  if (!p.track_stock) return { key: "belum", label: "Belum dilacak", cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" };
  if (p.stock <= 0) return { key: "habis", label: "Stok habis", cls: "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300" };
  if (p.stock <= p.min_stock) return { key: "menipis", label: "Stok menipis", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" };
  return { key: "ada", label: "Stok ada", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" };
}

export default function PersediaanPage() {
  const { db, user, stockError, adjustStock } = useStore();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [selected, setSelected] = useState<Product | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const products = useMemo(
    () => db.products.filter((p) => p.is_active).sort((a, b) => a.name.localeCompare(b.name, "id")),
    [db.products],
  );
  const movements = db.stockMovements ?? [];
  const tracked = products.filter((p) => p.track_stock);
  const low = tracked.filter((p) => p.stock > 0 && p.stock <= p.min_stock);
  const empty = tracked.filter((p) => p.stock <= 0);
  const stockValue = tracked.reduce((sum, p) => sum + Math.max(p.stock, 0) * (p.cost_price ?? 0), 0);

  const sortColumns: SortColumn<Product>[] = [
    { key: "nama", label: "Nama Produk", value: (p) => p.name },
    { key: "kategori", label: "Kategori", value: (p) => p.category },
    { key: "stok", label: "Stok", kind: "angka", ascLabel: "Stok paling sedikit dulu", descLabel: "Stok paling banyak dulu", value: (p) => p.track_stock ? p.stock : null },
    { key: "harga-jual", label: "Harga Jual", kind: "angka", alignRight: true, value: (p) => p.sell_price },
    { key: "modal", label: "Modal Terakhir", kind: "angka", alignRight: true, value: (p) => p.cost_price },
    { key: "status-stok", label: "Status Stok", ascLabel: "Habis dulu", descLabel: "Ada dulu", value: (p) => statusRank(["habis", "menipis", "ada", "belum"], stockState(p).key) },
  ];
  const sortPref = useSortPreference("persediaan", sortColumns);
  const movementColumns: SortColumn<StockMovement>[] = [
    { key: "tanggal", label: "Tanggal Pergerakan", kind: "tanggal", value: (m) => m.created_at },
    { key: "produk", label: "Nama Produk", value: (m) => m.product_name },
    { key: "perubahan", label: "Perubahan Stok", kind: "angka", ascLabel: "Keluar terbesar dulu", descLabel: "Masuk terbesar dulu", value: (m) => m.delta },
    { key: "sisa", label: "Sisa Stok", kind: "angka", value: (m) => m.balance_after },
  ];
  const movementSortPref = useSortPreference("persediaan-riwayat", movementColumns);
  const filteredVisible = products.filter((p) => {
    if (filter !== "semua" && stockState(p).key !== filter) return false;
    const q = search.trim().toLowerCase();
    return !q || `${p.name} ${p.sku || ""} ${p.category}`.toLowerCase().includes(q);
  });
  // Bawaan daftar stok = nama A-Z seperti sekarang.
  const visible = sortRows(filteredVisible, sortColumns, sortPref.sort);
  const visibleMovements = sortRows(movements, movementColumns, movementSortPref.sort);

  if (user && user.role !== "admin") {
    return (
      <Shell>
        <PageTitle title="Persediaan" subtitle="Stok barang dan riwayat pergerakannya." />
        <ErrorBox text="Menu Persediaan hanya untuk admin." />
      </Shell>
    );
  }

  return (
    <Shell>
      <PageTitle
        title="Persediaan"
        subtitle="Stok barang siap pakai untuk nanti. GTG belum stok real tidak apa-apa: invoice tidak dipaksa memakai stok, dan keuntungan modal per item tetap jalan seperti sekarang."
        action={(
          <Link href="/produk-jasa?tab=produk"
            className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-[11px] border border-slate-300 bg-white/60 px-4 py-3 text-sm font-bold text-slate-700 transition hover:border-brand/50 hover:text-brand dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 sm:w-auto">
            <Package className="h-4 w-4" /> Produk &amp; Jasa
          </Link>
        )}
      />

      {notice && (
        <p role="status" className={cx(
          "mb-4 flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold",
          notice.ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
            : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
        )}>
          {notice.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{notice.text}</span>
        </p>
      )}
      {stockError && (
        <div className="mb-4"><ErrorBox text={stockError} /></div>
      )}
      {(low.length > 0 || empty.length > 0) && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {empty.length > 0 && `${empty.length} produk stoknya habis (${empty.map((p) => p.name).join(", ")}). `}
            {low.length > 0 && `${low.length} produk stoknya menipis (${low.map((p) => `${p.name} sisa ${p.stock}`).join(", ")}).`}
          </span>
        </p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Produk dilacak stoknya", value: `${tracked.length} dari ${products.length}`, icon: Boxes },
          { label: "Stok menipis", value: String(low.length), icon: TriangleAlert },
          { label: "Stok habis", value: String(empty.length), icon: ArrowDownCircle },
          { label: "Nilai stok (modal terakhir)", value: formatRp(stockValue), icon: ArrowUpCircle },
        ].map((k) => (
          <Card key={k.label}>
            <CardBody>
              <k.icon className="h-5 w-5 text-brand dark:text-sky2" />
              <p className="mt-2 break-words text-lg font-extrabold text-navy-700 dark:text-slate-50 sm:text-xl">{k.value}</p>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{k.label}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card className="mb-4">
        <CardHeader title="Daftar Stok Produk" subtitle="Klik Sesuaikan Stok untuk menambah atau mengurangi stok manual beserta alasannya." />
        <CardBody>
          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, kode, kategori…"
                aria-label="Cari produk" className={cx(inputCls, "pl-10")} />
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
            <SortMenu label="Persediaan" columns={sortColumns} sort={sortPref.sort}
              onToggle={sortPref.toggle} onReset={sortPref.reset}
              notice={sortPref.notice} syncStatus={sortPref.syncStatus} />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter stok">
              {([
                ["semua", "Semua"], ["ada", "Ada"], ["menipis", "Menipis"], ["habis", "Habis"], ["belum", "Belum dilacak"],
              ] as Array<[Filter, string]>).map(([key, label]) => (
                <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
                  className={cx(
                    "min-h-12 rounded-[11px] px-3.5 py-2 text-sm font-bold transition",
                    filter === key
                      ? "gtg-accent-solid text-white shadow-glow"
                      : "border border-slate-300 bg-white/60 text-slate-600 hover:border-brand/50 hover:text-brand dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300",
                  )}>
                  {label}
                </button>
              ))}
            </div>
            </div>
          </div>

          {visible.length === 0 ? (
            <Empty text={products.length === 0
              ? "Belum ada produk aktif. Tambah produk dulu di menu Produk & Jasa, sesudah itu stoknya bisa diatur di sini."
              : "Tidak ada produk yang cocok dengan pencarian/filter ini."} />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.map((p) => {
                const state = stockState(p);
                return (
                  <li key={p.id} className="flex min-w-0 flex-col gap-3 py-3.5 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-bold text-navy-700 dark:text-slate-50">{p.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {p.category}{p.sku ? ` · ${p.sku}` : ""} · jual {formatRp(p.sell_price)}/{p.unit}
                        {p.cost_price != null ? ` · modal terakhir ${formatRp(p.cost_price)}` : " · modal terakhir belum diisi"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className={cx("inline-flex min-h-[28px] items-center rounded-full px-2.5 py-1 text-xs font-extrabold", state.cls)}>
                        {state.label}
                      </span>
                      <span className="min-w-[92px] text-right">
                        <span className={cx("block text-lg font-extrabold leading-none",
                          p.track_stock && p.stock <= 0 ? "text-red-600 dark:text-red-400"
                            : p.track_stock && p.stock <= p.min_stock ? "text-amber-600 dark:text-amber-400"
                            : "text-navy-700 dark:text-slate-50")}>
                          {p.track_stock ? `${p.stock} ${p.unit}` : "—"}
                        </span>
                        {p.track_stock && <span className="text-[11px] font-semibold text-slate-400">minimum {p.min_stock}</span>}
                      </span>
                      <Btn variant="outline" onClick={() => { setNotice(null); setSelected(p); }}>
                        Sesuaikan Stok
                      </Btn>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
            Produk yang stoknya dilacak dan dipakai di invoice berkurang otomatis dan pergerakannya tercatat di riwayat bawah berlabel nomor invoice (keluar, koreksi, kembali saat dibatalkan/dihapus). Stok tidak bisa minus: invoice yang memakai melebihi stok tersedia ditolak dengan peringatan di dekat tombol simpan. Jasa dan produk yang belum dilacak tidak dipaksa stok.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Riwayat Pergerakan Stok" subtitle="500 pergerakan terakhir: penyesuaian manual dan keluar/kembali dari invoice."
          action={(
            <SortMenu label="Riwayat Pergerakan Stok" columns={movementColumns} sort={movementSortPref.sort}
              onToggle={movementSortPref.toggle} onReset={movementSortPref.reset}
              notice={movementSortPref.notice} syncStatus={movementSortPref.syncStatus} />
          )} />
        <CardBody>
          {movements.length === 0 ? (
            <Empty text={stockError
              ? "Riwayat belum aktif sebelum SQL Persediaan dijalankan."
              : "Belum ada pergerakan stok tercatat. Penyesuaian manual pertamamu akan tampil di sini."} />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleMovements.map((m) => (
                <li key={m.id} className="flex min-w-0 items-start gap-3 py-3">
                  {m.delta > 0
                    ? <ArrowUpCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                    : <ArrowDownCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />}
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-bold text-navy-700 dark:text-slate-50">
                      {m.product_name}
                      <span className={cx("ml-2 font-extrabold", m.delta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                        {m.delta > 0 ? `+${m.delta}` : m.delta}
                      </span>
                      <span className="ml-2 text-xs font-semibold text-slate-400">sisa {m.balance_after}</span>
                    </p>
                    <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">
                      {m.reason}{m.note ? ` — ${m.note}` : ""}
                      {m.cost_price != null ? ` · modal ${formatRp(m.cost_price)}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-xs font-semibold text-slate-400">
                    {formatDateTimeId(m.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
            <History className="h-3.5 w-3.5" /> Riwayat hanya terlihat admin dan tidak tampil ke pelanggan.
          </p>
        </CardBody>
      </Card>

      {selected && (
        <AdjustStockModal
          product={selected}
          disabled={Boolean(stockError)}
          onClose={() => setSelected(null)}
          onSubmit={async (input) => {
            const res = await adjustStock({ product_id: selected.id, ...input });
            if (res.ok) {
              setSelected(null);
              setNotice({
                ok: true,
                text: `Stok ${selected.name} berhasil disesuaikan ${input.delta > 0 ? `+${input.delta}` : input.delta} (${input.reason}). Sisa stok sekarang ${selected.stock + input.delta} ${selected.unit}.`,
              });
            }
            return res;
          }}
        />
      )}
    </Shell>
  );
}

function AdjustStockModal({ product, disabled, onClose, onSubmit }: {
  product: Product;
  disabled: boolean;
  onClose: () => void;
  onSubmit: (input: { delta: number; reason: string; note: string | null; cost_price: number | null }) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [direction, setDirection] = useState<"masuk" | "keluar">("masuk");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState(REASON_OPTIONS[1]);
  const [customReason, setCustomReason] = useState("");
  const [note, setNote] = useState("");
  const [cost, setCost] = useState(product.cost_price != null ? String(product.cost_price) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const amount = Math.max(0, Math.round(Number(qty.replace(/[^\d]/g, "")) || 0));
  const delta = direction === "masuk" ? amount : -amount;
  const balance = product.stock + delta;

  async function submit() {
    setError("");
    if (disabled) { setError("Riwayat stok belum aktif. Jalankan SQL Persediaan dulu, lalu coba lagi."); return; }
    if (!amount) { setError("Jumlah stok wajib diisi lebih dari nol."); return; }
    const finalReason = reason === "Lainnya" ? customReason.trim() : reason;
    if (!finalReason) { setError("Alasan perubahan stok wajib diisi."); return; }
    if (balance < 0) { setError(`Stok ${product.name} hanya ${product.stock} ${product.unit}, tidak bisa dikurangi ${amount}.`); return; }
    setBusy(true);
    const res = await onSubmit({
      delta,
      reason: finalReason,
      note: note.trim() || null,
      cost_price: cost.trim() === "" ? null : Math.max(0, Math.round(Number(cost.replace(/[^\d]/g, "")) || 0)),
    });
    setBusy(false);
    if (!res.ok) setError(res.error || "Stok gagal disesuaikan. Coba lagi.");
  }

  return (
    <Modal title={`Sesuaikan Stok — ${product.name}`} onClose={onClose}>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Stok sekarang: <b className="text-navy-700 dark:text-slate-50">{product.track_stock ? `${product.stock} ${product.unit}` : "belum dilacak (dianggap 0)"}</b>
        {product.track_stock ? ` · minimum ${product.min_stock}` : " · penyesuaian pertama akan mulai melacak stok produk ini"}.
      </p>
      {error && <div className="mb-4"><ErrorBox text={error} /></div>}
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Arah perubahan stok">
          <button type="button" onClick={() => setDirection("masuk")} aria-pressed={direction === "masuk"}
            className={cx("flex min-h-12 items-center justify-center gap-1.5 rounded-[11px] px-3 py-3 text-sm font-bold transition",
              direction === "masuk" ? "bg-emerald-600 text-white shadow-card" : "border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300")}>
            <Plus className="h-4 w-4" /> Stok Masuk
          </button>
          <button type="button" onClick={() => setDirection("keluar")} aria-pressed={direction === "keluar"}
            className={cx("flex min-h-12 items-center justify-center gap-1.5 rounded-[11px] px-3 py-3 text-sm font-bold transition",
              direction === "keluar" ? "bg-red-600 text-white shadow-card" : "border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300")}>
            <Minus className="h-4 w-4" /> Stok Keluar
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Jumlah (${product.unit})`}>
            <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} aria-label="Jumlah perubahan stok" />
          </Field>
          <Field label="Modal terakhir per unit" optional hint="Kosongkan bila tidak berubah. Internal admin.">
            <input inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="cth. 340000" className={inputCls} aria-label="Modal terakhir per unit" />
          </Field>
        </div>
        <Field label="Alasan">
          <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} aria-label="Alasan perubahan stok">
            {REASON_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        {reason === "Lainnya" && (
          <Field label="Alasan lainnya">
            <input value={customReason} onChange={(e) => setCustomReason(e.target.value)} placeholder="Tulis alasannya" className={inputCls} />
          </Field>
        )}
        <Field label="Catatan" optional>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="cth. beli di toko X, nota 12/30" className={inputCls} />
        </Field>
        <p role="status" className={cx(
          "rounded-2xl border px-4 py-3 text-sm font-semibold",
          balance < 0
            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300",
        )}>
          {busy
            ? "Menyimpan penyesuaian stok…"
            : balance < 0
              ? `Tidak bisa: stok akan minus (${balance} ${product.unit}). Kurangi jumlah keluarnya.`
              : `Sesudah disimpan stok menjadi ${balance} ${product.unit} dan tercatat di riwayat pergerakan.`}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn variant="outline" onClick={onClose} disabled={busy}>Batal</Btn>
          <Btn onClick={() => void submit()} disabled={busy || disabled}>
            {busy ? "Menyimpan…" : "Simpan Penyesuaian Stok"}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
