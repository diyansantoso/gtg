import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Enkripsi catatan pelanggan di server (AES-256-GCM).
 * Kunci hanya dari env server CLIENT_SECRET_NOTES_KEY dan dipakai
 * bersama Catatan Rahasia + Catatan Umum. AAD membedakan jenis
 * catatan + pelanggan, sehingga ciphertext tidak bisa dipindah
 * antar pelanggan/jenis. Plaintext tidak pernah ditulis ke log.
 */
export function clientNotesEncryptionKey(): Buffer | null {
  const raw = (process.env.CLIENT_SECRET_NOTES_KEY || "").trim();
  if (!raw || raw.includes("your-")) return null;
  if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
  try {
    const b = Buffer.from(raw, "base64");
    if (b.length === 32) return b;
  } catch { /* lanjut hash di bawah */ }
  if (raw.length < 32) return null;
  return createHash("sha256").update(raw).digest();
}

export type EncryptedClientNote = {
  ciphertext: string;
  iv: string;
  auth_tag: string;
};

export function encryptClientNote(
  key: Buffer,
  aad: string,
  plaintext: string,
): EncryptedClientNote {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    auth_tag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptClientNote(
  key: Buffer,
  aad: string,
  row: EncryptedClientNote,
): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(row.iv, "base64"),
  );
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(row.auth_tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(row.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
