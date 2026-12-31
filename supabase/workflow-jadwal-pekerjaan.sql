-- ============================================================
-- GTG COMPUTER — Workflow jadwal & pekerjaan (satu kartu)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Menambah:
-- 1. work_records.flow_status : status alur booking -> RAB ->
--    jadwal keluar -> lokasi/workshop -> antar kembali -> invoice
-- 2. work_records.rab_id      : RAB terhubung kartu pekerjaan
-- 3. rabs.work_record_id      : kartu pekerjaan asal RAB
-- 4. schedules.kind           : keluar / antar_kembali / survey /
--    kunjungan_lagi
-- Sebelum SQL ini, aplikasi tetap jalan; menyimpan status alur
-- selain Booking / RAB terhubung / jenis jadwal selain Keluar
-- ditolak dengan pesan menjalankan SQL ini (tidak hilang diam-diam).
-- ============================================================

alter table public.work_records add column if not exists flow_status text;
alter table public.work_records add column if not exists rab_id uuid references public.rabs(id) on delete set null;
alter table public.rabs add column if not exists work_record_id uuid references public.work_records(id) on delete set null;
alter table public.schedules add column if not exists kind text;

alter table public.work_records drop constraint if exists work_records_flow_status_check;
alter table public.work_records
  add constraint work_records_flow_status_check
  check (flow_status is null or flow_status in (
    'booking','survey','rab_dibuat','menunggu_persetujuan_rab',
    'rab_disetujui','terjadwal','berangkat','dikerjakan_lokasi',
    'barang_workshop','siap_diantar','kunjungan_lagi','ditunda',
    'selesai','invoice_dibuat'));

alter table public.schedules drop constraint if exists schedules_kind_check;
alter table public.schedules
  add constraint schedules_kind_check
  check (kind is null or kind in ('keluar','antar_kembali','survey','kunjungan_lagi'));

-- Isi status alur data lama dari status papan.
update public.work_records
   set flow_status = case status
     when 'selesai' then 'selesai'
     when 'proses' then 'dikerjakan_lokasi'
     else 'booking' end
 where flow_status is null;

update public.schedules set kind = 'keluar' where kind is null;

-- Hubungkan RAB lama yang kartunya sudah menunjuk RAB itu.
update public.rabs r
   set work_record_id = w.id
  from public.work_records w
 where w.rab_id = r.id and r.work_record_id is null;

create index if not exists work_records_flow_idx
  on public.work_records(flow_status, work_date);
create index if not exists work_records_rab_idx
  on public.work_records(rab_id);
create index if not exists rabs_work_record_idx
  on public.rabs(work_record_id);
create index if not exists schedules_kind_idx
  on public.schedules(kind, scheduled_date);
