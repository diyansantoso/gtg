"use client";
import { useMemo, useState } from "react";
import { Shell } from "../../components/Shell";
import { Card, CardBody, ErrorBox, PageTitle } from "../../components/ui";
import { useStore } from "../../lib/store";

const ENTITY_LABEL: Record<string, string> = {
  invoice: "Invoice", pelanggan: "Pelanggan", produk: "Produk", stok: "Stok", pembayaran: "Pembayaran",
};
export default function AuditPage() {
  const { db, user, auditError } = useStore();
  const [entity, setEntity] = useState("semua");
  const [action, setAction] = useState("semua");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const logs = useMemo(() => (db.auditLogs || []).filter((l) =>
    (entity === "semua" || l.entity === entity) &&
    (action === "semua" || l.action === action) &&
    (!from || l.created_at.slice(0, 10) >= from) &&
    (!to || l.created_at.slice(0, 10) <= to) &&
    (!query || `${l.actor_name} ${l.summary}`.toLowerCase().includes(query.toLowerCase()))
  ), [db.auditLogs, entity, action, query, from, to]);
  if (user && user.role !== "admin") return <Shell><PageTitle title="Audit Log" /><ErrorBox text="Menu Audit Log hanya untuk admin." /></Shell>;
  const input = "min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base dark:border-slate-700 dark:bg-slate-900";
  return (
    <Shell>
      <PageTitle title="Audit Log" subtitle="Siapa mengubah invoice, pelanggan, produk, stok, dan pembayaran, kapan, dan ringkasannya. Khusus admin, tidak tampil ke pelanggan." />
      {auditError ? <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">{auditError}</div> : null}
      <Card><CardBody>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm font-medium">Jenis
            <select className={input} value={entity} onChange={(e) => setEntity(e.target.value)}>
              <option value="semua">Semua</option>
              {Object.entries(ENTITY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></label>
          <label className="text-sm font-medium">Aksi
            <select className={input} value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="semua">Semua</option><option value="buat">Buat</option><option value="ubah">Ubah</option>
              <option value="hapus">Hapus</option><option value="status">Status</option><option value="sesuaikan">Sesuaikan stok</option>
              <option value="koreksi">Koreksi pembayaran</option><option value="batalkan">Batalkan pembayaran</option>
            </select></label>
          <label className="text-sm font-medium">Dari tanggal<input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-sm font-medium">Sampai tanggal<input type="date" className={input} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="text-sm font-medium">Cari nama / isi<input className={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nama atau ringkasan" /></label>
        </div>
        <p className="mt-3 text-sm text-slate-500">{logs.length} catatan tampil (maksimal 500 terakhir dimuat).</p>
        {logs.length === 0 ? <p className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">Belum ada catatan audit yang cocok. Perubahan baru akan tercatat sesudah SQL audit dijalankan.</p> : (
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {logs.map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">{ENTITY_LABEL[l.entity] || l.entity}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold dark:bg-slate-800">{l.action}</span>
                  <span className="text-sm text-slate-500">{new Date(l.created_at).toLocaleString("id-ID")}</span>
                </div>
                <p className="mt-1 font-medium">{l.summary}</p>
                <p className="text-sm text-slate-500">Oleh {l.actor_name} ({l.actor_role})</p>
              </li>
            ))}
          </ul>
        )}
      </CardBody></Card>
    </Shell>
  );
}
