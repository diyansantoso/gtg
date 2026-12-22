-- Catatan Umum per pelanggan: terlihat di aplikasi oleh admin dan
-- teknisi yang berhak melihat pelanggan itu, tetapi isi HANYA
-- ciphertext AES-256-GCM dari server; plaintext tidak pernah masuk
-- tabel ini. RLS aktif tanpa policy: anon/authenticated tidak bisa
-- membaca/menulis langsung, hanya API server (service_role)
-- sesudah verifikasi sesi + hak akses pelanggan. Kunci enkripsi
-- env server CLIENT_SECRET_NOTES_KEY (sama dengan Catatan Rahasia).
-- Catatan lama clients.notes dimigrasikan aplikasi ke tabel ini
-- lalu kolom lama dikosongkan. Idempoten, aman dijalankan ulang,
-- tidak menyentuh RPC dokumen.
create table if not exists public.client_general_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  auth_tag text not null,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.client_general_notes enable row level security;
revoke all on table public.client_general_notes from public, anon, authenticated;
grant all on table public.client_general_notes to service_role;
