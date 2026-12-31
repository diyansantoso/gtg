-- GTG COMPUTER — Audit Log internal (Tahap 3 sesudah Pembayaran & Persediaan)
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman diulang, tidak menghapus data.
-- Khusus admin membaca; pengguna aktif mencatat aksinya sendiri.
-- Tidak tampil ke pelanggan, tidak bisa diubah/dihapus dari aplikasi.

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_name text not null,
  actor_role text not null,
  entity text not null,
  entity_id text,
  action text not null,
  summary text not null,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity, created_at desc);
comment on table public.audit_logs is 'Audit log internal GTG. Khusus admin, tidak tampil ke pelanggan.';

create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and approval_status = 'aktif' and is_active);
end;
$$ language plpgsql security definer set search_path = public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.audit_logs enable row level security;
drop policy if exists "audit_logs_admin_read" on public.audit_logs;
create policy "audit_logs_admin_read" on public.audit_logs
  for select to authenticated using (public.is_admin());
drop policy if exists "audit_logs_insert_own" on public.audit_logs;
create policy "audit_logs_insert_own" on public.audit_logs
  for insert to authenticated
  with check (actor_id = auth.uid() and exists (
    select 1 from public.profiles where id = auth.uid() and approval_status = 'aktif' and is_active));
-- Sengaja tidak ada policy update/delete: catatan audit tidak diubah dari aplikasi.
