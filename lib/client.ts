import type { Client, ClientSalutation } from "./types";
import { waNumber } from "./utils";

type ClientIdentity = Pick<Client, "name"> & { company_name?: string | null };

/** Sapaan bawaan/seed master; admin dapat menambah sapaan lain. */
export const CLIENT_SALUTATIONS: ClientSalutation[] = ["Bapak", "Ibu", "Kak", "Bapak/Ibu", "Tanpa Sapaan"];
export const DEFAULT_CLIENT_SALUTATION: ClientSalutation = "Bapak/Ibu";
/**
 * Pilihan untuk pelanggan unit/perusahaan (mis. Unit 5 Subdit 3
 * Ditreskrimum Polda Bali): dokumen, WhatsApp, dan email
 * menampilkan nama saja tanpa Bapak/Ibu.
 */
export const NO_CLIENT_SALUTATION: ClientSalutation = "Tanpa Sapaan";

/** True bila sapaan pelanggan adalah pilihan Tanpa Sapaan. */
export function isNoClientSalutation(value?: string | null): boolean {
  return normalizeClientSalutation(value).toLowerCase() === NO_CLIENT_SALUTATION.toLowerCase();
}

/** Rapikan sapaan custom dari database/form; kosong -> Bapak/Ibu. */
export function normalizeClientSalutation(value?: string | null): ClientSalutation {
  const clean = value?.trim().replace(/\s+/g, " ").slice(0, 60).trim();
  return clean || DEFAULT_CLIENT_SALUTATION;
}

/** Nama penerima formal: sapaan + nama, tanpa mengulang sapaan di awal nama. */
export function clientRecipientName(
  name?: string | null,
  salutation?: string | null,
): string {
  const cleanName = name?.trim() || "-";
  if (cleanName === "-") return cleanName;
  if (isNoClientSalutation(salutation)) return cleanName;
  const cleanSalutation = normalizeClientSalutation(salutation);
  return cleanName.toLowerCase().startsWith(`${cleanSalutation.toLowerCase()} `)
    ? cleanName
    : `${cleanSalutation} ${cleanName}`;
}

/** Sapaan tersimpan pelanggan; data lama/sebelum SQL memakai Bapak/Ibu. */
export function clientSalutation(
  client?: { salutation?: string | null } | null,
): ClientSalutation {
  return normalizeClientSalutation(client?.salutation);
}

/** Nama perusahaan / tempat yang sudah dirapikan; null bila kosong. */
export function clientCompanyName(client?: ClientIdentity | null): string | null {
  const company = client?.company_name?.trim();
  return company || null;
}

/** Gabungan untuk dropdown, pencarian, daftar ringkas, dan ekspor. */
export function clientDisplayName(client?: ClientIdentity | null, fallback = "-"): string {
  if (!client?.name?.trim()) return fallback;
  const company = clientCompanyName(client);
  return company ? `${client.name.trim()} — ${company}` : client.name.trim();
}

/** Teks pencarian pelanggan: nama orang, perusahaan/tempat, WhatsApp, alamat. */
export function clientSearchText(client: Client): string {
  return [client.name, client.company_name || "", clientSalutation(client), client.whatsapp || "", client.address || ""]
    .join(" ")
    .toLowerCase();
}

/**
 * Perusahaan/tempat yang tampil pada dokumen.
 * Dokumen belum ditandatangani mengikuti data pelanggan terbaru.
 * Dokumen sudah ditandatangani memakai salinan yang dibekukan saat
 * tanda tangan; dokumen lama tanpa salinan tidak ditambah perusahaan
 * baru agar tampilannya tidak berubah mengejutkan.
 */
export function documentClientCompanyName(
  document: { signed_at?: string | null; signed_company_name?: string | null },
  client?: ClientIdentity | null,
): string | null {
  if (document.signed_at) return document.signed_company_name?.trim() || null;
  return clientCompanyName(client);
}

/**
 * Cari pelanggan yang kemungkinan sama: gabungan nama orang +
 * perusahaan/tempat sama persis, atau nomor WhatsApp sama
 * (08… dan +628… dianggap nomor yang sama).
 */
export function findClientDuplicate(
  clients: Client[],
  candidate: { name: string; company_name?: string | null; whatsapp?: string | null },
  excludeId?: string,
): { client: Client; reason: "identity" | "whatsapp" } | null {
  const name = candidate.name.trim().toLowerCase();
  const company = (candidate.company_name || "").trim().toLowerCase();
  const whatsapp = waNumber(candidate.whatsapp);
  for (const client of clients) {
    if (excludeId && client.id === excludeId) continue;
    const sameIdentity = client.name.trim().toLowerCase() === name
      && (client.company_name || "").trim().toLowerCase() === company;
    if (sameIdentity) return { client, reason: "identity" };
    if (whatsapp && waNumber(client.whatsapp) === whatsapp) return { client, reason: "whatsapp" };
  }
  return null;
}
