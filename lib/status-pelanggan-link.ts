/**
 * Kode status pelanggan (Tahap E, sisi browser + server aman).
 *
 * Kartu pekerjaan tidak punya kode/PIN sendiri, jadi halaman status
 * pelanggan memakai kode + PIN dokumen terhubung yang sudah ada:
 * kode = awalan jenis + share_token acak dokumen (sama dengan bot
 * Telegram), PIN = PIN tanda tangan dokumen yang sama. Tidak ada
 * SQL baru dan tidak ada PIN baru yang harus dihafal pelanggan.
 */

export type StatusDocKind = "invoice" | "rab" | "receipt";

const CODE_PREFIX: Record<StatusDocKind, string> = {
  invoice: "inv_",
  rab: "rab_",
  receipt: "tt_",
};

export const STATUS_DOC_LABEL: Record<StatusDocKind, string> = {
  invoice: "Invoice",
  rab: "RAB",
  receipt: "Tanda Terima",
};

/** Kode yang ditempel pelanggan di halaman /status. */
export function statusCustomerCode(kind: StatusDocKind, shareToken: string): string {
  return `${CODE_PREFIX[kind]}${shareToken}`;
}

/**
 * Teks siap salin untuk dibagikan Diyan ke pelanggan dari kartu
 * Bagikan dokumen. PIN baris sendiri monospace agar mudah disalin,
 * sama pola pesan WhatsApp dokumen. PIN tidak masuk URL.
 */
export function statusCustomerShareText(args: {
  kind: StatusDocKind;
  shareToken: string;
  pin: string;
  origin: string;
}): string {
  const label = STATUS_DOC_LABEL[args.kind];
  return [
    `Cek status pekerjaan Anda (${label} GTG COMPUTER):`,
    `${args.origin.replace(/\/+$/, "")}/status`,
    `Kode: ${statusCustomerCode(args.kind, args.shareToken)}`,
    "PIN:",
    "```",
    args.pin,
    "```",
    "Masukkan kode dan PIN di halaman itu. Jangan bagikan PIN ke orang lain.",
  ].join("\n");
}
