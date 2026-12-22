-- Catatan Rahasia per pelanggan (username/password), khusus admin.
-- Isi HANYA ciphertext AES-256-GCM dari server; plaintext tidak pernah
-- masuk database. RLS aktif tanpa policy: anon/authenticated tidak bisa
-- membaca/menulis langsung, hanya API server (service_role) sesudah
-- verifikasi admin aktif. Idempoten, aman dijalankan ulang.
create table if not exists public.client_secret_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  auth_tag text not null,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.client_secret_notes enable row level security;
revoke all on table public.client_secret_notes from public, anon, authenticated;
grant all on table public.client_secret_notes to service_role;
