-- Edit per tahap progres khusus admin (31 Desember 2026).
-- Menambah kolom keterangan tahap. Izin update/delete admin
-- sudah ada dari SQL 15, tidak diulang di sini.
-- Jalankan sekali di Supabase SQL Editor project gtg.
alter table public.work_stage_events
  add column if not exists note text;
comment on column public.work_stage_events.note is
  'Keterangan satu tahap dari edit per tahap admin. Internal, tidak tampil ke pelanggan.';
select exists (
  select 1 from information_schema.columns
  where table_schema='public' and table_name='work_stage_events'
    and column_name='note'
) as keterangan_tahap_ada;
