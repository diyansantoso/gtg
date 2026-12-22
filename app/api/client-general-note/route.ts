import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireActiveUser, type ActiveUser } from "../../../lib/server/require-active-user";
import {
  clientNotesEncryptionKey,
  decryptClientNote,
  encryptClientNote,
} from "../../../lib/server/client-note-crypto";

/**
 * Catatan Umum per pelanggan: boleh terlihat di aplikasi oleh
 * admin dan teknisi yang berhak melihat pelanggan itu, tetapi di
 * database hanya ciphertext AES-256-GCM (kunci server yang sama
 * dengan Catatan Rahasia). Tidak tampil ke pelanggan, dokumen
 * publik, atau WhatsApp. Edit hanya admin/pembuat pelanggan,
 * mengikuti aturan ubah pelanggan; teknisi penerima berbagi
 * hanya membaca.
 *
 * Catatan lama `clients.notes` (plaintext) ditampilkan sebagai
 * Catatan Umum agar tidak hilang, lalu dimigrasikan: sesudah
 * tersimpan terenkripsi, kolom lama dikosongkan server-side.
 * Plaintext tidak pernah ditulis ke log.
 */
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NOTE = 8000;
const aad = (clientId: string) => `client-general-note:${clientId}`;

type ClientRow = {
  id: string;
  created_by?: string | null;
  shared_with_technicians?: boolean | null;
  notes?: string | null;
};

function setupPayload(note: string, canEdit: boolean, legacy: boolean) {
  return {
    ok: true,
    setup: true,
    note,
    can_edit: canEdit,
    legacy,
    error: "Catatan Umum terenkripsi belum aktif. Jalankan supabase/pelanggan-catatan-umum.sql di Supabase SQL Editor project gtg dan isi CLIENT_SECRET_NOTES_KEY di Vercel (kunci acak yang sama dengan Catatan Rahasia), lalu redeploy. Catatan lama tetap ditampilkan dan tidak hilang.",
  };
}
function tableMissing(msg: string) {
  return /client_general_notes|schema cache|does not exist/i.test(msg);
}

async function loadClient(admin: SupabaseClient, clientId: string): Promise<ClientRow | null> {
  const full = await admin.from("clients")
    .select("id, created_by, shared_with_technicians, notes")
    .eq("id", clientId).maybeSingle();
  if (!full.error) return (full.data as ClientRow | null) ?? null;
  // Kolom berbagi/pemilik belum ada (SQL lama belum dijalankan):
  // perlakukan seperti bawaan aplikasi (dibagikan, tanpa pemilik).
  const basic = await admin.from("clients")
    .select("id, notes").eq("id", clientId).maybeSingle();
  if (basic.error) return null;
  return (basic.data as ClientRow | null) ?? null;
}

/** Teknisi yang dokumennya memakai pelanggan ini boleh membaca namanya. */
async function clientOnOwnDocument(
  admin: SupabaseClient,
  clientId: string,
  userId: string,
): Promise<boolean> {
  for (const table of ["invoices", "rabs", "receipts", "work_records", "schedules"]) {
    const { data, error } = await admin.from(table)
      .select("id").eq("client_id", clientId).eq("created_by", userId).limit(1);
    if (!error && data && data.length > 0) return true;
  }
  return false;
}

async function access(admin: SupabaseClient, user: ActiveUser, client: ClientRow) {
  const isAdmin = user.role === "admin";
  const isCreator = !!client.created_by && client.created_by === user.id;
  const canEdit = isAdmin || isCreator;
  const canView = canEdit
    || client.shared_with_technicians !== false
    || await clientOnOwnDocument(admin, client.id, user.id);
  return { canView, canEdit };
}

async function readState(
  admin: SupabaseClient,
  client: ClientRow,
  canEdit: boolean,
) {
  const legacyNote = (client.notes || "").trim();
  const key = clientNotesEncryptionKey();
  if (!key) return setupPayload(legacyNote, canEdit, !!legacyNote);
  const { data, error } = await admin.from("client_general_notes")
    .select("ciphertext, iv, auth_tag, updated_at")
    .eq("client_id", client.id).maybeSingle();
  if (error) {
    if (tableMissing(error.message)) return setupPayload(legacyNote, canEdit, !!legacyNote);
    return null;
  }
  if (!data) {
    return {
      ok: true, setup: false, note: legacyNote, can_edit: canEdit,
      legacy: !!legacyNote, updated_at: null as string | null,
    };
  }
  let note: string;
  try {
    note = decryptClientNote(key, aad(client.id), data);
  } catch {
    return {
      ok: false, setup: false, note: "", can_edit: canEdit, legacy: false,
      error: "Catatan Umum tidak bisa dibuka. Kunci CLIENT_SECRET_NOTES_KEY mungkin berubah sejak catatan disimpan.",
    };
  }
  // Dua sumber sekaligus (mis. simpan lama terputus di tengah):
  // gabungkan agar tidak ada isi yang hilang, tandai legacy agar
  // kartu memigrasikan + mengosongkan kolom plaintext.
  const legacyPending = !!legacyNote && !note.includes(legacyNote);
  return {
    ok: true, setup: false,
    note: legacyPending ? `${note}\n\n${legacyNote}` : note,
    can_edit: canEdit, legacy: legacyPending || !!legacyNote,
    updated_at: data.updated_at as string | null,
  };
}

async function saveEncrypted(
  admin: SupabaseClient,
  user: ActiveUser,
  clientId: string,
  note: string,
) {
  const key = clientNotesEncryptionKey();
  if (!key) return { setup: true as const };
  if (!note.trim()) {
    const { error } = await admin.from("client_general_notes")
      .delete().eq("client_id", clientId);
    if (error) return tableMissing(error.message) ? { setup: true as const } : { error: true as const };
  } else {
    const encrypted = encryptClientNote(key, aad(clientId), note);
    const { error } = await admin.from("client_general_notes").upsert({
      client_id: clientId,
      ...encrypted,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "client_id" });
    if (error) return tableMissing(error.message) ? { setup: true as const } : { error: true as const };
  }
  // Plaintext lama tidak boleh tertinggal di database.
  const { error: clearError } = await admin.from("clients")
    .update({ notes: null }).eq("id", clientId);
  return { ok: true as const, legacyCleared: !clearError };
}

export async function GET(req: Request) {
  const auth = await requireActiveUser(req);
  if ("error" in auth) return auth.error;
  const clientId = new URL(req.url).searchParams.get("client_id") || "";
  if (!UUID_RE.test(clientId)) {
    return NextResponse.json({ error: "Pelanggan tidak sah." }, { status: 400, headers: NO_STORE });
  }
  const client = await loadClient(auth.admin, clientId);
  if (!client) return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404, headers: NO_STORE });
  const { canView, canEdit } = await access(auth.admin, auth.user, client);
  if (!canView) return NextResponse.json({ error: "Kamu tidak berhak melihat pelanggan ini." }, { status: 403, headers: NO_STORE });
  const state = await readState(auth.admin, client, canEdit);
  if (!state) return NextResponse.json({ error: "Gagal membaca Catatan Umum." }, { status: 500, headers: NO_STORE });
  return NextResponse.json(state, { status: state.ok ? 200 : 500, headers: NO_STORE });
}

export async function POST(req: Request) {
  const auth = await requireActiveUser(req);
  if ("error" in auth) return auth.error;
  let body: { action?: string; client_id?: string; note?: unknown };
  try { body = await req.json(); } catch { body = {}; }
  const clientId = String(body.client_id || "");
  if (!UUID_RE.test(clientId)) {
    return NextResponse.json({ error: "Pelanggan tidak sah." }, { status: 400, headers: NO_STORE });
  }
  const client = await loadClient(auth.admin, clientId);
  if (!client) return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404, headers: NO_STORE });
  const { canView, canEdit } = await access(auth.admin, auth.user, client);
  if (!canView) return NextResponse.json({ error: "Kamu tidak berhak melihat pelanggan ini." }, { status: 403, headers: NO_STORE });
  if (!canEdit) {
    return NextResponse.json(
      { error: "Pelanggan ini dibagikan admin — Catatan Umum hanya bisa diubah admin/pembuatnya." },
      { status: 403, headers: NO_STORE },
    );
  }

  if (body.action === "migrate") {
    // Migrasi membaca isi lama dari database sendiri, bukan kiriman
    // browser, lalu menyimpan terenkripsi + mengosongkan plaintext.
    const state = await readState(auth.admin, client, canEdit);
    if (!state) return NextResponse.json({ error: "Gagal membaca Catatan Umum." }, { status: 500, headers: NO_STORE });
    if (state.setup) return NextResponse.json(state, { headers: NO_STORE });
    if (!state.legacy) return NextResponse.json(state, { headers: NO_STORE });
    const saved = await saveEncrypted(auth.admin, auth.user, clientId, state.note.slice(0, MAX_NOTE));
    if ("setup" in saved) return NextResponse.json(setupPayload(state.note, canEdit, true), { headers: NO_STORE });
    if ("error" in saved) return NextResponse.json({ error: "Gagal memigrasikan Catatan Umum." }, { status: 500, headers: NO_STORE });
    return NextResponse.json(
      { ok: true, setup: false, note: state.note, can_edit: canEdit, legacy: !saved.legacyCleared, migrated: saved.legacyCleared },
      { headers: NO_STORE },
    );
  }

  if (body.action === "save") {
    const note = String(body.note ?? "").slice(0, MAX_NOTE);
    const saved = await saveEncrypted(auth.admin, auth.user, clientId, note);
    if ("setup" in saved) {
      return NextResponse.json(
        { ...setupPayload(note, canEdit, !!(client.notes || "").trim()), saved: false },
        { status: 503, headers: NO_STORE },
      );
    }
    if ("error" in saved) return NextResponse.json({ error: "Gagal menyimpan Catatan Umum." }, { status: 500, headers: NO_STORE });
    return NextResponse.json(
      {
        ok: true, setup: false, note, can_edit: canEdit,
        legacy: !saved.legacyCleared,
        warning: saved.legacyCleared ? undefined
          : "Catatan tersimpan terenkripsi, tetapi catatan lama belum terhapus dari kolom lama. Muat ulang halaman agar migrasi dicoba lagi.",
      },
      { headers: NO_STORE },
    );
  }
  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400, headers: NO_STORE });
}
