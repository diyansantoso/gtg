"use client";

import { useMemo } from "react";
import { Field, inputCls } from "./ui";
import { CLIENT_SALUTATIONS, NO_CLIENT_SALUTATION, normalizeClientSalutation } from "../lib/client";
import { useStore } from "../lib/store";
import type { ClientSalutation } from "../lib/types";

/**
 * Pilihan sapaan pelanggan dari master yang dikelola admin.
 * Sebelum SQL master dijalankan, dropdown memakai seed
 * Bapak/Ibu/Kak/Bapak/Ibu. Nilai lama/nonaktif pelanggan tetap
 * tampil agar data lama tidak berubah diam-diam.
 */
export function ClientSalutationField({
  value,
  onChange,
}: {
  value?: string | null;
  onChange: (salutation: ClientSalutation) => void;
}) {
  const { db, salutationMasterError } = useStore();
  const current = normalizeClientSalutation(value);
  const options = useMemo(() => {
    const master = salutationMasterError
      ? CLIENT_SALUTATIONS.map((name) => ({ name, is_active: true }))
      : (db.clientSalutations || []).map((row) => ({ name: row.name, is_active: row.is_active }));
    const result = master.filter((row) => row.is_active).map((row) => row.name);
    // Tanpa Sapaan selalu tersedia untuk pelanggan unit/perusahaan,
    // walau master di database belum punya barisnya.
    if (!result.some((name) => name.toLowerCase() === NO_CLIENT_SALUTATION.toLowerCase())) {
      result.push(NO_CLIENT_SALUTATION);
    }
    if (!result.some((name) => name.toLowerCase() === current.toLowerCase())) {
      const inactive = master.some((row) => row.name.toLowerCase() === current.toLowerCase());
      result.push(inactive ? `${current} (nonaktif)` : `${current} (lama)`);
    }
    return result;
  }, [current, db.clientSalutations, salutationMasterError]);

  return (
    <Field label="Sapaan" optional hint="Dipakai di WhatsApp, email, dan penerima dokumen. Contoh: Selamat siang, Bapak Budi. Pilih Tanpa Sapaan untuk unit/perusahaan, nama tampil apa adanya.">
      <select
        value={options.find((name) => name.toLowerCase().startsWith(current.toLowerCase())) || current}
        onChange={(e) => onChange(normalizeClientSalutation(e.target.value.replace(/ \((nonaktif|lama)\)$/, "")))}
        className={inputCls}
        aria-label="Pilih sapaan pelanggan"
      >
        {options.map((salutation) => (
          <option key={salutation} value={salutation}>{salutation}</option>
        ))}
      </select>
    </Field>
  );
}
