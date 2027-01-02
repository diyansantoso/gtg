/**
 * Panel Perlu Perhatian (Tahap E, 31 Desember 2026).
 *
 * Satu logika bersama untuk Beranda dan Pekerjaan agar isinya tidak
 * berbeda antar halaman. Murni membaca data yang sudah dimuat store:
 * batas peran teknisi mengikuti data yang terlihat akun itu
 * (scopeOwnData di lib/store.tsx), dan item keuangan/stok hanya
 * untuk admin.
 *
 * Isi panel:
 * - jadwal hari ini yang belum berangkat (+ jadwal lama yang masih
 *   terjadwal, agar tidak hilang dari Beranda),
 * - sparepart yang estimasi datangnya sudah lewat (pengingat saja,
 *   tidak mengunci: tetap bisa diperbarui/ditandai datang),
 * - invoice yang tanggal jatuh temponya tiba/terlewati dan belum
 *   lunas — ditampilkan netral dengan tanggal jatuh temponya,
 *   TANPA label lewat jatuh tempo yang belum disetujui Diyan,
 * - RAB menunggu persetujuan lewat masa berlaku, siap diantar dan
 *   tanda terima lewat estimasi (sudah ada sejak Bab 27.17),
 * - stok habis/menipis (admin).
 *
 * Tiap item menaut langsung ke kartu/jadwal/dokumennya.
 */
import { clientDisplayName } from "./client";
import { guestForWork, scheduleGuestDisplayName } from "./schedule-guest";
import { WAITING_KIND_LABEL, effectiveFlow, type Client, type Invoice, type InvoiceItem, type Payment, type Product, type RabDocument, type Receipt, type Schedule, type WorkRecord } from "./types";
import { deriveStatus, formatDateId, formatRp, invoiceNoLabel, invoiceTotal, paidTotal, rabNoLabel, receiptNoLabel } from "./utils";
import { lateDays, lateLabel } from "./terlewat";

export type PerluPerhatianKind =
  | "jadwal_hari_ini"
  | "sparepart"
  | "menunggu_follow_up"
  | "invoice_jatuh_tempo"
  | "jadwal_terlewat"
  | "rab"
  | "siap_diantar"
  | "tanda_terima"
  | "stok";

export interface PerluPerhatianItem {
  id: string;
  kind: PerluPerhatianKind;
  /** Baris utama, contoh: "Jadwal hari ini belum berangkat". */
  title: string;
  /** Rincian satu baris: siapa/apa + tanggal yang relevan. */
  detail: string;
  href: string;
}

export interface PerluPerhatianData {
  clients: Client[];
  work: WorkRecord[];
  schedules: Schedule[];
  invoices: Invoice[];
  items: InvoiceItem[];
  payments: Payment[];
  rabs: RabDocument[];
  receipts: Receipt[];
  products: Product[];
}

/** Alur kartu yang berarti teknisi sudah bergerak/mengerjakan. */
const SUDAH_BERANGKAT = new Set([
  "berangkat", "dikerjakan_lokasi", "barang_workshop",
  "menunggu_sparepart", "siap_diantar", "selesai", "invoice_dibuat",
]);

function jamLabel(startTime: string | null): string {
  return startTime ? `${startTime.slice(0, 5).replace(":", ".")} WITA` : "tanpa jam";
}

export function buildPerluPerhatian(
  db: PerluPerhatianData,
  opts: { today: string; isAdmin: boolean },
): PerluPerhatianItem[] {
  const { today, isAdmin } = opts;
  const clientName = (id: string | null) =>
    clientDisplayName(db.clients.find((c) => c.id === id), "-");
  const workClientName = (w: WorkRecord): string => {
    if (w.client_id) return clientName(w.client_id);
    const guest = guestForWork(db.schedules, w.id);
    return guest ? `${guest.name} (Pelanggan Umum)` : clientName(w.client_id);
  };
  const scheduleClientName = (s: Schedule): string =>
    s.client_id ? clientName(s.client_id) : scheduleGuestDisplayName(s) || clientName(s.client_id);

  const jadwalHariIni: PerluPerhatianItem[] = [];
  const jadwalTerlewat: PerluPerhatianItem[] = [];
  const schedules = [...db.schedules]
    .filter((s) => s.status === "terjadwal" && s.scheduled_date <= today)
    .sort((a, b) =>
      a.scheduled_date.localeCompare(b.scheduled_date) ||
      (a.start_time || "").localeCompare(b.start_time || ""));
  for (const s of schedules) {
    const work = s.work_record_id ? db.work.find((w) => w.id === s.work_record_id) : undefined;
    if (work && (work.status === "batal" || SUDAH_BERANGKAT.has(effectiveFlow(work)))) continue;
    const item: PerluPerhatianItem = {
      id: `jadwal-${s.id}`,
      kind: s.scheduled_date === today ? "jadwal_hari_ini" : "jadwal_terlewat",
      title: s.scheduled_date === today
        ? "Jadwal hari ini belum berangkat"
        : "Jadwal belum berangkat",
      detail: `${jamLabel(s.start_time)} · ${s.title} (${scheduleClientName(s)})${s.scheduled_date === today ? "" : ` · ${formatDateId(s.scheduled_date)} · ${lateLabel(lateDays(s.scheduled_date, today))}, bisa diproses dari kartu Jadwal`}`,
      href: `/jadwal?tanggal=${s.scheduled_date}`,
    };
    (s.scheduled_date === today ? jadwalHariIni : jadwalTerlewat).push(item);
  }

  const sparepart: PerluPerhatianItem[] = [];
  const rab: PerluPerhatianItem[] = [];
  const siapDiantar: PerluPerhatianItem[] = [];
  for (const w of db.work) {
    if (w.status === "batal") continue;
    const flow = effectiveFlow(w);
    if (flow === "menunggu_sparepart" && w.sparepart_eta && w.sparepart_eta < today) {
      sparepart.push({
        id: `sparepart-${w.id}`,
        kind: "sparepart",
        title: "Estimasi datang sparepart sudah lewat",
        detail: `${w.sparepart_name || "Sparepart"} untuk ${w.description} (${workClientName(w)}), estimasi ${formatDateId(w.sparepart_eta)}. Tetap bisa diperbarui atau ditandai datang dari kartunya.`,
        href: `/pekerjaan?kartu=${w.id}`,
      });
    }
    if (w.waiting_kind && w.waiting_follow_up && w.waiting_follow_up <= today
      && ["ditunda", "menunggu_sparepart", "menunggu_persetujuan_rab"].includes(flow)) {
      sparepart.push({
        id: `menunggu-${w.id}`,
        kind: "menunggu_follow_up",
        title: `Follow-up Menunggu ${WAITING_KIND_LABEL[w.waiting_kind] || ""} ${w.waiting_follow_up === today ? "hari ini" : "sudah lewat"}`,
        detail: `${w.description} (${workClientName(w)}) — ditunggu ${w.waiting_party || "-"}, follow-up ${formatDateId(w.waiting_follow_up)}${w.waiting_next_step ? `. Langkah berikutnya: ${w.waiting_next_step}` : ""}`,
        href: `/pekerjaan?kartu=${w.id}`,
      });
    }
    if (flow === "menunggu_persetujuan_rab") {
      const linked = w.rab_id
        ? db.rabs.find((r) => r.id === w.rab_id)
        : db.rabs.find((r) => r.work_record_id === w.id);
      if (linked?.valid_until && linked.valid_until < today) {
        rab.push({
          id: `rab-${w.id}`,
          kind: "rab",
          title: "RAB menunggu persetujuan, masa berlaku sudah lewat",
          detail: `${rabNoLabel(linked.no)} · ${w.description} (${workClientName(w)}), berlaku sampai ${formatDateId(linked.valid_until)}`,
          href: `/rab/detail/${linked.id}`,
        });
      }
    }
    if (flow === "siap_diantar" && w.estimated_done && w.estimated_done < today) {
      siapDiantar.push({
        id: `antar-${w.id}`,
        kind: "siap_diantar",
        title: "Siap diantar, estimasi sudah lewat",
        detail: `${w.description} (${workClientName(w)}), estimasi ${formatDateId(w.estimated_done)}. Tetap bisa diantar dan estimasinya diperbarui dari kartunya.`,
        href: `/pekerjaan?kartu=${w.id}`,
      });
    }
  }

  // Invoice jatuh tempo: hanya admin (keuangan), wording netral —
  // tanggal jatuh tempo + perlu tindak lanjut, tanpa label lewat
  // jatuh tempo yang belum disetujui.
  const invoiceJatuhTempo: PerluPerhatianItem[] = [];
  if (isAdmin) {
    const due = db.invoices
      .filter((inv) => inv.due_date && inv.due_date <= today)
      .sort((a, b) => (a.due_date || "").localeCompare(b.due_date || ""));
    for (const inv of due) {
      const items = db.items.filter((i) => i.invoice_id === inv.id);
      const status = deriveStatus(inv, items, db.payments.filter((p) => p.invoice_id === inv.id));
      if (status !== "belum_lunas" && status !== "dp") continue;
      const remaining = Math.max(
        invoiceTotal(inv, items) - paidTotal(db.payments.filter((p) => p.invoice_id === inv.id)), 0);
      if (remaining <= 0) continue;
      invoiceJatuhTempo.push({
        id: `invoice-${inv.id}`,
        kind: "invoice_jatuh_tempo",
        title: "Invoice jatuh tempo — perlu tindak lanjut",
        detail: `${invoiceNoLabel(inv.no)} · ${clientName(inv.client_id)}, jatuh tempo ${formatDateId(inv.due_date)}, sisa ${formatRp(remaining)}`,
        href: `/invoice/detail/${inv.id}`,
      });
    }
  }

  const tandaTerima: PerluPerhatianItem[] = db.receipts
    .filter((r) => r.status !== "sudah_diambil" && r.estimated_done && r.estimated_done < today)
    .map((r) => ({
      id: `tt-${r.id}`,
      kind: "tanda_terima" as const,
      title: "Tanda terima, estimasi sudah lewat",
      detail: `${receiptNoLabel(r.no)} · ${r.item_name} (${clientName(r.client_id)}), estimasi ${formatDateId(r.estimated_done)}. Tetap bisa diperbarui dari tanda terimanya.`,
      href: `/tanda-terima/detail/${r.id}`,
    }));

  const stok: PerluPerhatianItem[] = [];
  if (isAdmin) {
    const habis = db.products.filter((p) => p.is_active && p.track_stock && p.stock <= 0);
    const menipis = db.products.filter((p) => p.is_active && p.track_stock && p.stock > 0 && p.stock <= p.min_stock);
    if (habis.length || menipis.length) {
      stok.push({
        id: "stok",
        kind: "stok",
        title: `Stok habis ${habis.length} · menipis ${menipis.length}`,
        detail: [
          ...(habis.length ? [`Habis: ${habis.map((p) => p.name).join(", ")}`] : []),
          ...(menipis.length ? [`Menipis: ${menipis.map((p) => `${p.name} sisa ${p.stock} ${p.unit}`).join(", ")}`] : []),
        ].join(". "),
        href: "/persediaan",
      });
    }
  }

  return [
    ...jadwalHariIni,
    ...sparepart,
    ...invoiceJatuhTempo,
    ...jadwalTerlewat,
    ...rab,
    ...siapDiantar,
    ...tandaTerima,
    ...stok,
  ];
}
