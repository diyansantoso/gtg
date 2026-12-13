-- ============================================================
-- GTG COMPUTER — Papan proses kerja (Menunggu / Proses / Selesai)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Menambah status 'batal' untuk pekerjaan dan kolom waktu
-- mulai/selesai. Tanpa SQL ini papan tetap jalan untuk
-- Menunggu/Proses/Selesai; hanya status Batal yang ditolak.
-- ============================================================

alter table public.work_records add column if not exists started_at timestamptz;
alter table public.work_records add column if not exists completed_at timestamptz;

alter table public.work_records drop constraint if exists work_records_status_check;
alter table public.work_records
  add constraint work_records_status_check
  check (status in ('menunggu', 'proses', 'selesai', 'batal'));

-- Isi waktu untuk data lama sebisa mungkin.
update public.work_records
   set started_at = coalesce(started_at, created_at)
 where status in ('proses', 'selesai') and started_at is null;

update public.work_records
   set completed_at = coalesce(completed_at, updated_at, created_at)
 where status = 'selesai' and completed_at is null;

create index if not exists work_records_status_idx
  on public.work_records(status, work_date);
