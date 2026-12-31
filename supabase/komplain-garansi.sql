-- ============================================================
-- GTG COMPUTER — Alur Komplain Garansi
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Kartu komplain garansi adalah kartu pekerjaan BARU yang
-- terhubung ke kartu asal; riwayat kartu asal tidak diubah.
-- 1. work_records.origin_work_id : kartu asal komplain
-- 2. work_records.complaint      : keluhan pelanggan
-- 3. work_records.warranty_status: berlaku / luar_garansi /
--    perlu_cek (berlaku = invoice Rp0 garansi)
-- 4. work_records.warranty_until : garansi sampai tanggal
-- Sebelum SQL ini, kartu biasa tetap jalan; menyimpan kartu
-- komplain ditolak dengan pesan menjalankan SQL ini.
-- ============================================================

alter table public.work_records
  add column if not exists origin_work_id uuid
    references public.work_records(id) on delete set null;
alter table public.work_records add column if not exists complaint text;
alter table public.work_records add column if not exists warranty_status text;
alter table public.work_records add column if not exists warranty_until date;

alter table public.work_records drop constraint if exists work_records_warranty_status_check;
alter table public.work_records
  add constraint work_records_warranty_status_check
  check (warranty_status is null or warranty_status in
    ('berlaku','luar_garansi','perlu_cek'));

create index if not exists work_records_origin_idx
  on public.work_records(origin_work_id);
