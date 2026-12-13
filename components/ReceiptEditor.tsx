"use client";

import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Btn, Card, CardBody, ErrorBox, Field, FormActions, inputCls } from "./ui";
import { ClientPicker } from "./ClientPicker";
import { ReceiptPreview } from "./ReceiptPreview";
import { useStore } from "../lib/store";
import { RECEIPT_STATUS_OPTIONS, type ReceiptStatus } from "../lib/types";

export interface ReceiptFormValues {
  client_id: string | null;
  item_name: string;
  accessories: string | null;
  condition: string | null;
  complaint: string | null;
  purpose: string | null;
  received_date: string;
  estimated_done: string | null;
  photo_data: string | null;
  status: ReceiptStatus;
  notes: string | null;
}

export interface ReceiptInitial {
  clientId: string;
  itemName: string;
  accessories: string;
  condition: string;
  complaint: string;
  purpose: string;
  receivedDate: string;
  estimatedDone: string;
  photoData: string | null;
  status: ReceiptStatus;
  notes: string;
}

/** Kompres foto barang di browser: maks sisi 1024px, JPEG. */
async function compressPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Foto gagal dibaca."));
      el.src = url;
    });
    const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Foto gagal diproses.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ReceiptEditor({ previewNo, initial, submitLabel, onSubmit }: {
  previewNo: number;
  initial: ReceiptInitial;
  submitLabel: string;
  onSubmit: (values: ReceiptFormValues) => Promise<{ ok: boolean; error?: string }>;
}) {
  const { db } = useStore();
  const [clientId, setClientId] = useState(initial.clientId);
  const [itemName, setItemName] = useState(initial.itemName);
  const [accessories, setAccessories] = useState(initial.accessories);
  const [condition, setCondition] = useState(initial.condition);
  const [complaint, setComplaint] = useState(initial.complaint);
  const [purpose, setPurpose] = useState(initial.purpose);
  const [receivedDate, setReceivedDate] = useState(initial.receivedDate);
  const [estimatedDone, setEstimatedDone] = useState(initial.estimatedDone);
  const [photoData, setPhotoData] = useState<string | null>(initial.photoData);
  const [status, setStatus] = useState<ReceiptStatus>(initial.status);
  const [notes, setNotes] = useState(initial.notes);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const client = db.clients.find((c) => c.id === clientId) || null;

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Foto barang harus berupa gambar."); return; }
    setBusy(true); setError("");
    try {
      setPhotoData(await compressPhoto(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Foto gagal diproses.");
    }
    setBusy(false);
  }

  async function submit() {
    if (!itemName.trim()) { setError("Nama barang wajib diisi, contoh: Laptop ASUS A409."); return; }
    if (!receivedDate) { setError("Tanggal terima wajib diisi."); return; }
    setBusy(true); setError("");
    const res = await onSubmit({
      client_id: clientId || null,
      item_name: itemName.trim(),
      accessories: accessories.trim() || null,
      condition: condition.trim() || null,
      complaint: complaint.trim() || null,
      purpose: purpose.trim() || null,
      received_date: receivedDate,
      estimated_done: estimatedDone || null,
      photo_data: photoData,
      status,
      notes: notes.trim() || null,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan tanda terima.");
  }

  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardBody className="space-y-4">
          <ClientPicker value={clientId} onChange={setClientId} />
          <Field label="Barang *">
            <input value={itemName} onChange={(e) => setItemName(e.target.value)}
              className={inputCls} placeholder="cth. Laptop ASUS A409 / Printer Epson L14150" />
          </Field>
          <Field label="Kelengkapan" optional>
            <input value={accessories} onChange={(e) => setAccessories(e.target.value)}
              className={inputCls} placeholder="cth. Charger, tas, kabel power" />
          </Field>
          <Field label="Kondisi saat diterima" optional>
            <textarea rows={2} value={condition} onChange={(e) => setCondition(e.target.value)}
              className={inputCls} placeholder="cth. Layar bergaris, baterai lemah, bodi lecet" />
          </Field>
          <Field label="Keluhan" optional>
            <textarea rows={2} value={complaint} onChange={(e) => setComplaint(e.target.value)}
              className={inputCls} placeholder="cth. Tidak bisa masuk Windows" />
          </Field>
          <Field label="Keperluan" optional>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)}
              className={inputCls} placeholder="cth. Pemeriksaan / perbaikan" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tanggal terima *">
              <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Estimasi selesai" optional>
              <input type="date" value={estimatedDone} onChange={(e) => setEstimatedDone(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value as ReceiptStatus)} className={inputCls}>
                {RECEIPT_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Foto barang" optional hint="Foto kondisi barang saat diterima, dikompres otomatis.">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            {photoData ? (
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoData} alt="Foto barang" className="max-h-52 w-full rounded-2xl border border-slate-200 object-cover dark:border-slate-800" />
                <div className="flex gap-2">
                  <Btn variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
                    <Camera className="h-4 w-4" /> Ganti Foto
                  </Btn>
                  <Btn variant="outline" disabled={busy} onClick={() => setPhotoData(null)}>
                    <Trash2 className="h-4 w-4" /> Hapus Foto
                  </Btn>
                </div>
              </div>
            ) : (
              <Btn variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Camera className="h-4 w-4" /> Ambil / Pilih Foto Barang
              </Btn>
            )}
          </Field>
          <Field label="Catatan" optional>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
              className={inputCls} placeholder="Catatan tambahan di dokumen" />
          </Field>
          <ErrorBox text={error} />
          <FormActions inModal={false}>
            <Btn variant="navy" disabled={busy} className="flex-1" onClick={() => void submit()}>
              {busy ? "Menyimpan…" : submitLabel}
            </Btn>
          </FormActions>
        </CardBody>
      </Card>

      <div className="min-w-0">
        <p className="mb-3 text-sm font-bold text-slate-500 dark:text-slate-400">Pratinjau dokumen A4</p>
        <ReceiptPreview settings={db.settings} data={{
          no: previewNo,
          itemName: itemName.trim() || "Nama barang",
          accessories: accessories.trim() || null,
          condition: condition.trim() || null,
          complaint: complaint.trim() || null,
          purpose: purpose.trim() || null,
          receivedDate: receivedDate || new Date().toISOString().slice(0, 10),
          estimatedDone: estimatedDone || null,
          photoData,
          status,
          notes: notes.trim() || null,
          clientName: client?.name || "-",
          clientAddress: client?.address,
          clientWhatsapp: client?.whatsapp,
        }} />
      </div>
    </div>
  );
}
