-- ============================================================
-- GTG COMPUTER — Jenis jadwal "Datang ke Workshop"
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data,
-- nilai lama tetap sah.
--
-- Pelanggan datang sendiri ke workshop (tanpa Berangkat dan
-- tanpa Antar Kembali):
--   Booking -> Pelanggan Datang -> Dikerjakan di Workshop ->
--   Siap Diambil -> Diambil Pelanggan -> Selesai -> Invoice
--   -> Lunas. Lokasi otomatis Workshop GTG.
--
-- Memperluas 3 constraint nilai:
-- 1. schedules.kind           + 'datang_workshop'
-- 2. work_records.flow_status + pelanggan_datang,
--    dikerjakan_workshop, siap_diambil, diambil_pelanggan
-- 3. work_stage_events.stage  + 4 tahap yang sama (bila tabel
--    catatan tahap sudah ada; dilewati aman bila belum)
-- Aturan satu jadwal aktif per jenis per kartu tidak berubah.
-- Sebelum SQL ini UI tetap aman: menyimpan jenis/status baru
-- ditolak dengan pesan menjalankan SQL ini, data lama utuh.
-- ============================================================

alter table public.schedules drop constraint if exists schedules_kind_check;
alter table public.schedules
  add constraint schedules_kind_check
  check (kind is null or kind in
    ('keluar','antar_kembali','survey','kunjungan_lagi','datang_workshop'));

alter table public.work_records drop constraint if exists work_records_flow_status_check;
alter table public.work_records
  add constraint work_records_flow_status_check
  check (flow_status is null or flow_status in (
    'booking','survey','rab_dibuat','menunggu_persetujuan_rab',
    'rab_disetujui','terjadwal','berangkat','dikerjakan_lokasi',
    'barang_workshop','menunggu_sparepart','siap_diantar',
    'kunjungan_lagi','ditunda','selesai','invoice_dibuat',
    'pelanggan_datang','dikerjakan_workshop','siap_diambil',
    'diambil_pelanggan'));

do $$
begin
  if to_regclass('public.work_stage_events') is not null then
    execute 'alter table public.work_stage_events '
      || 'drop constraint if exists work_stage_events_stage_check';
    execute 'alter table public.work_stage_events '
      || 'add constraint work_stage_events_stage_check check (stage in ('
      || '''booking'',''survey'',''rab_dibuat'',''menunggu_persetujuan_rab'','
      || '''rab_disetujui'',''terjadwal'',''berangkat'',''dikerjakan_lokasi'','
      || '''selesai_lokasi'',''barang_workshop'',''menunggu_sparepart'','
      || '''sparepart_datang'',''siap_diantar'',''antar_kembali'','
      || '''kunjungan_lagi'',''ditunda'',''selesai'',''invoice_dibuat'','
      || '''pembayaran_pertama'',''belum_lunas'',''lunas'','
      || '''pelanggan_datang'',''dikerjakan_workshop'',''siap_diambil'','
      || '''diambil_pelanggan''))';
  end if;
end $$;

-- Bukti: ketiga constraint sudah mengenal nilai baru.
select
  (select pg_get_constraintdef(oid) like '%datang_workshop%'
     from pg_constraint where conname = 'schedules_kind_check')
    as jenis_datang_workshop_ada,
  (select pg_get_constraintdef(oid) like '%pelanggan_datang%'
     from pg_constraint where conname = 'work_records_flow_status_check')
    as alur_datang_workshop_ada,
  (select count(*) from public.schedules where kind = 'datang_workshop')
    as jadwal_datang_workshop;
