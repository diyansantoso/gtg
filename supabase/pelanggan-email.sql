-- Email pelanggan + riwayat kirim dokumen via email.
-- Kolom clients.email opsional untuk tujuan kirim RAB/Invoice/
-- Tanda Terima dari it@gtg.my.id (SMTP env server, lihat
-- .env.example). Tabel document_email_sends hanya diakses API
-- server (service_role) sesudah verifikasi pengguna login berhak
-- dokumen; RLS aktif tanpa policy. Idempoten, aman dijalankan
-- ulang, tidak menyentuh RPC dokumen.
alter table public.clients
  add column if not exists email text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'clients_email_format'
      and conrelid = 'public.clients'::regclass
  ) then
    alter table public.clients
      add constraint clients_email_format
      check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$');
  end if;
end $$;

create table if not exists public.document_email_sends (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invoice', 'rab', 'receipt')),
  document_id uuid not null,
  to_email text not null,
  subject text not null,
  status text not null check (status in ('terkirim', 'gagal')),
  error text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists document_email_sends_document_idx
  on public.document_email_sends (kind, document_id, created_at desc);
alter table public.document_email_sends enable row level security;
revoke all on table public.document_email_sends from public, anon, authenticated;
grant all on table public.document_email_sends to service_role;
