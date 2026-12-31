"use client";

import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Btn, Card, CardBody, ErrorBox, Field, FormActions, inputCls } from "./ui";
import { ClientPicker } from "./ClientPicker";
import { ReceiptPreview } from "./ReceiptPreview";
import { DocumentPreviewPane } from "./DocumentPreviewPane";
import { useStore } from "../lib/store";
import { RECEIPT_STATUS_OPTIONS, type DocumentSignature, type ReceiptEstimateEvent, type ReceiptStatus } from "../lib/types";
import { IMAGE_PRESETS, compressImageToDataUrl } from "../lib/imageCompression";
import { clientCompanyName } from "../lib/client";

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
  work_record_id?: string | null;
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
  workRecordId?: string;
  signature?: DocumentSignature | null;
}

export function ReceiptEditor({ previewNo, initial, submitLabel, onSubmit, estimateLocked, estimateHistory }: {
  previewNo: number;
  initial: ReceiptInitial;
  submitLabel: string;
  onSubmit: (values: ReceiptFormValues) => Promise<{ ok: boolean; error?: string }>;
  /** Edit tanda terima lama: estimasi terkunci, ubah lewat Update Estimasi & Berita. */
  estimateLocked?: boolean;
  estimateHistory?: ReceiptEstimateEvent[];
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
  const [workRecordId, setWorkRecordId] = useState(initial.workRecordId || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const client = db.clients.find((c) => c.id === clientId) || null;

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Foto barang harus berupa gambar."); return; }
    if (file.size > 20 * 1024 * 1024) { setError("Foto barang maksimal 20 MB (akan dikompres otomatis)."); return; }
    setBusy(true); setError("");
    try {
      // Kompres otomatis: maks 1280px, target ±250 KB sebelum disimpan.
      setPhotoData(await compressImageToDataUrl(file, IMAGE_PRESETS.receiptPhoto));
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
      work_record_id: workRecordId || null,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || "Gagal menyimpan tanda terima.");
  }

  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardBody className="space-y-4">
          <ClientPicker value={clientId} onChange={setClientId} />
          <Field label="Kartu pekerjaan terhubung" optional
            hint="Pilih kartu pekerjaan supaya tanda terima ini menempel ke satu kartu dan statusnya mengikuti kartu. Kosongkan bila barang titipan tanpa kartu.">
            <select value={workRecordId} onChange={(e) => {
              const id = e.target.value; setWorkRecordId(id);
              const w = db.work.find((x) => x.id === id);
              if (w) {
                if (!clientId && w.client_id) setClientId(w.client_id);
                if (!itemName.trim() && w.device) setItemName(w.device);
                if (!complaint.trim()) setComplaint(w.complaint || w.description);
              }
            }} className={inputCls}>
              <option value="">Tidak terhubung kartu</option>
              {db.work.filter((w) => w.status !== "batal").map((w) => (
                <option key={w.id} value={w.id}>{w.description} · {w.work_date}</option>
              ))}
            </select>
          </Field>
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
            <Field label="Estimasi selesai" optional
              hint={estimateLocked ? "Terkunci di edit biasa. Ubah lewat menu Update Estimasi & Berita di detail, wajib alasan dan tercatat." : undefined}>
              <input type="date" value={estimatedDone} disabled={estimateLocked}
                onChange={(e) => setEstimatedDone(e.target.value)}
                className={`${inputCls} ${estimateLocked ? "cursor-not-allowed opacity-60" : ""}`} />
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

      <DocumentPreviewPane
        header={<p className="mb-3 text-sm font-bold text-slate-500 dark:text-slate-400">Pratinjau dokumen A4</p>}
      >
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
          estimateHistory,
          notes: notes.trim() || null,
          clientName: client?.name || "-", clientSalutation: client?.salutation,
          clientCompanyName: initial.signature ? initial.signature.companyName ?? null : clientCompanyName(client),
          signature: initial.signature ?? null,
          clientAddress: client?.address,
          clientWhatsapp: client?.whatsapp,
        }} />
      </DocumentPreviewPane>
    </div>
  );
}
