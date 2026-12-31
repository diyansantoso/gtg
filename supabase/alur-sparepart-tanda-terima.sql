-- ============================================================
-- GTG COMPUTER — Menunggu Sparepart resmi + Tanda Terima
-- terhubung kartu pekerjaan (Tahap 16 rekomendasi alur detail)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Menambah:
-- 1. flow_status 'menunggu_sparepart' (status resmi di papan)
-- 2. work_records.sparepart_name/status/eta + estimated_done
-- 3. receipts.work_record_id : tanda terima menempel ke satu
--    kartu pekerjaan; statusnya mengikuti kartu
-- Sebelum SQL ini, aplikasi tetap jalan; menyimpan Menunggu
-- Sparepart atau tanda terima terhubung kartu ditolak dengan
-- pesan menjalankan SQL ini (tidak hilang diam-diam).
-- ============================================================

alter table public.work_records add column if not exists sparepart_name text;
alter table public.work_records add column if not exists sparepart_status text;
alter table public.work_records add column if not exists sparepart_eta date;
alter table public.work_records add column if not exists estimated_done date;

alter table public.receipts
  add column if not exists work_record_id uuid
    references public.work_records(id) on delete set null;

alter table public.work_records drop constraint if exists work_records_flow_status_check;
alter table public.work_records
  add constraint work_records_flow_status_check
  check (flow_status is null or flow_status in (
    'booking','survey','rab_dibuat','menunggu_persetujuan_rab',
    'rab_disetujui','terjadwal','berangkat','dikerjakan_lokasi',
    'barang_workshop','menunggu_sparepart','siap_diantar',
    'kunjungan_lagi','ditunda','selesai','invoice_dibuat'));

alter table public.work_records drop constraint if exists work_records_sparepart_status_check;
alter table public.work_records
  add constraint work_records_sparepart_status_check
  check (sparepart_status is null or sparepart_status in
    ('belum_dipesan','sudah_dipesan','dalam_pengiriman'));

create index if not exists work_records_sparepart_eta_idx
  on public.work_records(sparepart_eta)
  where flow_status = 'menunggu_sparepart';
create index if not exists receipts_work_record_idx
  on public.receipts(work_record_id);
