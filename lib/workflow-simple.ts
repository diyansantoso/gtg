import {
  WAITING_KIND_LABEL, effectiveFlow,
  type Invoice, type InvoiceItem, type Payment, type RabDocument,
  type Receipt, type Schedule, type WorkRecord,
} from "./types";
import { selesaiTuntasInfo } from "./selesai-tuntas";
import { formatDateId } from "./utils";

/**
 * Workflow simple (disetujui Diyan 2 Jan 2027): tampilan utama kartu
 * cukup 6 status. Status alur lama (flow_status) TIDAK diganti —
 * status utama + substatus di sini murni turunan dari flow lama,
 * dokumen terhubung, dan pembayaran, supaya data/riwayat lama utuh.
 * Detail lengkap tetap di riwayat tahap dan tab Detail.
 */
export const MAIN_STATUS_STEPS = [
  "Booking", "Terjadwal", "Dikerjakan", "Menunggu", "Selesai", "Selesai Tuntas",
] as const;
export type MainStatus = (typeof MAIN_STATUS_STEPS)[number] | "Batal";

export interface SimpleStatus {
  /** Status utama yang terlihat di kartu. */
  main: MainStatus;
  /** Indeks di MAIN_STATUS_STEPS (-1 untuk Batal). */
  stepIndex: number;
  /** Substatus singkat, mis. "Konfirmasi Owner". */
  sub: string;
  /** Label gabungan "Menunggu • Konfirmasi Owner". */
  label: string;
  /** Keterangan 1 baris untuk kartu ringkas (boleh kosong). */
  noteLine: string;
  /** Langkah berikutnya dalam kata-kata (tombolnya di halaman). */
  nextHint: string;
}

export interface SimpleStatusInput {
  work: WorkRecord;
  invoice?: Invoice | null;
  items?: InvoiceItem[];
  payments?: Payment[];
  schedules?: Schedule[];
  receipts?: Receipt[];
  rab?: RabDocument | null;
}

function waitingNoteLine(w: WorkRecord): string {
  const parts = [
    w.waiting_note?.trim(),
    w.waiting_tool?.trim() ? `Alat/part: ${w.waiting_tool.trim()}` : "",
    w.waiting_party?.trim() ? `Ditunggu: ${w.waiting_party.trim()}` : "",
    w.waiting_follow_up ? `Follow-up ${formatDateId(w.waiting_follow_up)}` : "",
  ].filter(Boolean);
  return parts.join(" · ");
}

export function simpleStatus(input: SimpleStatusInput): SimpleStatus {
  const w = input.work;
  if (w.status === "batal") {
    return { main: "Batal", stepIndex: -1, sub: "", label: "Batal", noteLine: "", nextHint: "Kartu batal bisa dipulihkan ke Menunggu." };
  }
  const flow = effectiveFlow(w);
  const make = (main: MainStatus, sub: string, noteLine: string, nextHint: string): SimpleStatus => ({
    main,
    stepIndex: (MAIN_STATUS_STEPS as readonly string[]).indexOf(main),
    sub,
    label: sub ? `${main} • ${sub}` : main,
    noteLine,
    nextHint,
  });

  switch (flow) {
    case "booking":
      return make("Booking", w.origin_work_id ? "Komplain Garansi" : "Baru Masuk", "",
        "Jadwalkan keluar, atau buat RAB dulu bila perlu penawaran.");
    case "survey":
      return make("Booking", "Survey", "", "Survey lokasi, lalu buat RAB atau jadwalkan keluar.");
    case "rab_dibuat":
      return make("Booking", "RAB Dibuat", "", "Kirim RAB ke pelanggan untuk persetujuan.");
    case "menunggu_persetujuan_rab":
      return make("Menunggu", "Persetujuan RAB",
        waitingNoteLine(w) || "RAB sudah dikirim, belum disetujui pelanggan. Belum boleh dijadwalkan keluar.",
        w.waiting_next_step?.trim() || "Pelanggan setuju → jadwalkan keluar.");
    case "rab_disetujui":
      return make("Booking", "RAB Disetujui", "", "RAB disetujui, siap dijadwalkan keluar.");
    case "terjadwal":
      return make("Terjadwal", "Kunjungan", "", "Berangkat ke lokasi pelanggan.");
    case "berangkat":
      return make("Terjadwal", "Sedang Berangkat", "", "Sampai di lokasi lalu mulai dikerjakan.");
    case "kunjungan_lagi":
      return make("Terjadwal", "Kunjungan Lagi", waitingNoteLine(w), "Jadwalkan kunjungan berikutnya.");
    case "pelanggan_datang":
      return make("Terjadwal", "Pelanggan Datang", "", "Mulai dikerjakan di Workshop GTG.");
    case "dikerjakan_lokasi":
      return make("Dikerjakan", "Di Lokasi Pelanggan", "",
        "Pilih hasil: selesai di lokasi, barang dibawa ke workshop, atau menunggu.");
    case "barang_workshop":
      return make("Dikerjakan", "Di Workshop", "", "Selesaikan di workshop, lalu siap diantar.");
    case "dikerjakan_workshop":
      return make("Dikerjakan", "Di Workshop", "", "Selesaikan, lalu siap diambil/diantar.");
    case "menunggu_sparepart":
      return make("Menunggu", "Sparepart",
        waitingNoteLine(w) || [w.sparepart_name, w.sparepart_eta ? `estimasi datang ${formatDateId(w.sparepart_eta)}` : ""].filter(Boolean).join(" · "),
        w.waiting_next_step?.trim() || "Sparepart datang → lanjut mengerjakan.");
    case "ditunda": {
      const sub = (w.waiting_kind && WAITING_KIND_LABEL[w.waiting_kind]) || "Jadwal Ulang";
      return make("Menunggu", sub,
        waitingNoteLine(w) || "Pekerjaan ditunda, keterangan menunggu belum dicatat.",
        w.waiting_next_step?.trim() || "Selesai menunggu → jadwalkan kunjungan lagi.");
    }
    case "siap_diantar":
      return make("Selesai", "Siap Diantar", "", "Jadwalkan antar kembali ke pelanggan.");
    case "siap_diambil":
      return make("Selesai", "Siap Diambil", "", "Barang diserahkan ke pelanggan.");
    case "diambil_pelanggan":
      return make("Selesai", "Diambil Pelanggan", "", "Tutup pekerjaan, lalu invoice.");
    case "selesai":
    case "invoice_dibuat": {
      const tuntas = selesaiTuntasInfo({
        work: w, invoice: input.invoice, items: input.items,
        payments: input.payments, schedules: input.schedules, receipts: input.receipts,
      });
      if (tuntas?.tuntas) {
        return make("Selesai Tuntas", "Lunas", "", "Pekerjaan dan pembayaran selesai.");
      }
      const inv = input.invoice;
      const sub = !inv || inv.status === "batal"
        ? "Invoice Belum Dibuat"
        : tuntas?.label.replace(/^Selesai · /, "") || "Invoice Belum Lunas";
      return make("Selesai", sub, "",
        !inv || inv.status === "batal" ? "Buat invoice dari kartu ini." : "Menunggu pembayaran lunas.");
    }
    default:
      return make("Booking", "Baru Masuk", "", "");
  }
}
