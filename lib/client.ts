import type { Client, ClientSalutation } from "./types";
import { waNumber } from "./utils";

type ClientIdentity = Pick<Client, "name"> & { company_name?: string | null };

/** Pilihan sapaan pelanggan, urutan tampil di dropdown. */
export const CLIENT_SALUTATIONS: ClientSalutation[] = ["Bapak", "Ibu", "Kak", "Bapak/Ibu"];
export const DEFAULT_CLIENT_SALUTATION: ClientSalutation = "Bapak/Ibu";

/** Rapikan nilai sapaan dari database/form; tidak dikenal -> Bapak/Ibu. */
export function normalizeClientSalutation(value?: string | null): ClientSalutation {
  const clean = value?.trim();
  return CLIENT_SALUTATIONS.includes(clean as ClientSalutation)
    ? (clean as ClientSalutation)
    : DEFAULT_CLIENT_SALUTATION;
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
