"use client";

import { Field, inputCls } from "./ui";
import { CLIENT_SALUTATIONS, normalizeClientSalutation } from "../lib/client";
import type { ClientSalutation } from "../lib/types";

/**
 * Pilihan sapaan pelanggan (Bapak/Ibu/Kak/Bapak/Ibu) untuk pesan
 * WhatsApp. Dipakai form tambah/edit pelanggan dan modal pelanggan
 * baru di ClientPicker. Tanda tangan dokumen tetap nama bersih
 * tanpa gelar.
 */
export function ClientSalutationField({
  value,
  onChange,
}: {
  value?: string | null;
  onChange: (salutation: ClientSalutation) => void;
}) {
  return (
    <Field label="Sapaan" optional hint="Dipakai di pesan WhatsApp, contoh: Selamat siang, Bapak Budi.">
      <select
        value={normalizeClientSalutation(value)}
        onChange={(e) => onChange(normalizeClientSalutation(e.target.value))}
        className={inputCls}
        aria-label="Pilih sapaan pelanggan"
      >
        {CLIENT_SALUTATIONS.map((salutation) => (
          <option key={salutation} value={salutation}>{salutation}</option>
        ))}
      </select>
    </Field>
  );
}
