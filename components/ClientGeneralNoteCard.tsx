"use client";

/**
 * Catatan Umum per pelanggan: terlihat di aplikasi oleh admin dan
 * teknisi yang berhak melihat pelanggan ini, tetapi tersimpan
 * terenkripsi di database (API server /api/client-general-note).
 * Tidak tampil ke pelanggan/dokumen publik/WhatsApp. Edit hanya
 * admin/pembuat pelanggan; teknisi penerima berbagi hanya membaca.
 * Catatan lama `clients.notes` ditampilkan apa adanya lalu
 * dimigrasikan otomatis ke penyimpanan terenkripsi.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { NotebookText, Pencil, Save, X } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, ErrorBox, Field, inputCls } from "./ui";
import { getSupabase } from "../lib/supabase";

type NoteState = {
  note: string;
  can_edit: boolean;
  legacy?: boolean;
  setup?: boolean;
  error?: string;
  warning?: string;
  migrated?: boolean;
};

async function api(body?: Record<string, unknown>, query = ""): Promise<NoteState> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Mode demo: Catatan Umum terenkripsi hanya aktif dengan Supabase asli.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`/api/client-general-note${query}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as NoteState & { ok?: boolean };
  // Status setup (SQL/env belum siap) tetap membawa catatan lama
  // agar tidak hilang dari layar; hanya error keras yang dilempar.
  if (!res.ok && !json.setup) throw new Error(json.error || "Gagal memproses Catatan Umum.");
  return json;
}

export function ClientGeneralNoteCard({
  clientId,
  legacyNote,
  canEditHint,
}: {
  clientId: string;
  legacyNote?: string | null;
  canEditHint: boolean;
}) {
  const [note, setNote] = useState((legacyNote || "").trim());
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [canEdit, setCanEdit] = useState(canEditHint);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const migratedRef = useRef(false);

  const apply = useCallback((r: NoteState) => {
    setNote(r.note || "");
    setCanEdit(!!r.can_edit);
    setSetup(!!r.setup);
    if (r.setup && r.error) setError(r.error);
    if (r.warning) setNotice(r.warning);
    return r;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = apply(await api(undefined, `?client_id=${encodeURIComponent(clientId)}`));
        if (cancelled) return;
        // Migrasi plaintext lama sekali, hanya bila berhak edit dan
        // penyimpanan terenkripsi sudah aktif.
        if (r.legacy && r.can_edit && !r.setup && !migratedRef.current) {
          migratedRef.current = true;
          const m = apply(await api({ action: "migrate", client_id: clientId }));
          if (!cancelled && m.migrated) {
            setNotice("Catatan lama sudah dipindah ke penyimpanan terenkripsi.");
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Gagal membaca Catatan Umum.");
      }
    })();
    return () => { cancelled = true; };
  }, [clientId, apply]);

  async function onSimpan() {
    setBusy("simpan"); setError(""); setNotice("");
    try {
      const r = apply(await api({ action: "save", client_id: clientId, note: draft }));
      if (r.setup) return; // pesan setup sudah tampil, draft dipertahankan
      setEditing(false);
      setNotice(r.warning || "Catatan Umum tersimpan terenkripsi.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan Catatan Umum.");
    } finally {
      setBusy("");
    }
  }

  return (
    <Card>
      <CardHeader
        title="Catatan Umum"
        subtitle="Terlihat admin & teknisi yang berhak — tersimpan terenkripsi, tidak tampil ke pelanggan."
      />
      <CardBody className="space-y-3">
        <p className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
          <NotebookText className="mt-0.5 h-4 w-4 shrink-0" />
          Untuk keterangan umum pelanggan ini (akses lokasi, kebiasaan, pengingat). Username/password tetap di Catatan Rahasia khusus admin.
        </p>

        {!editing && (
          note
            ? <p className="whitespace-pre-line rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">{note}</p>
            : <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">Belum ada catatan umum untuk pelanggan ini.</p>
        )}

        {editing && (
          <Field label="Catatan umum" optional>
            <textarea
              rows={5}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className={inputCls}
              placeholder="cth. Parkir di depan villa, hubungi manager dulu sebelum datang, DVR di ruang staff."
              maxLength={8000}
            />
          </Field>
        )}

        {notice && <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{notice}</p>}
        <ErrorBox text={error} />

        <div className="flex flex-wrap gap-2">
          {!editing && canEdit && (
            <Btn variant="outline" onClick={() => { setDraft(note); setEditing(true); setError(setup ? error : ""); setNotice(""); }} disabled={!!busy}>
              <Pencil className="h-4 w-4" /> {note ? "Edit Catatan" : "Tambah Catatan"}
            </Btn>
          )}
          {editing && (
            <>
              <Btn variant="navy" onClick={() => void onSimpan()} disabled={!!busy}>
                <Save className="h-4 w-4" /> {busy === "simpan" ? "Menyimpan…" : "Simpan Catatan"}
              </Btn>
              <Btn variant="outline" onClick={() => setEditing(false)} disabled={!!busy}>
                <X className="h-4 w-4" /> Batal
              </Btn>
            </>
          )}
          {!canEdit && (
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pelanggan dibagikan admin — catatan ini hanya bisa diubah admin/pembuatnya.
            </span>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
