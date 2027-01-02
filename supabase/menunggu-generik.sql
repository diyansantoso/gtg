-- Menunggu generik workflow simple it.gtg.my.id (2 Jan 2027)
-- Jalankan SEKALI di Supabase SQL Editor project gtg. Idempoten:
-- aman dijalankan ulang, tidak mengubah data lama.
--
-- Status utama kartu cukup 6 (Booking, Terjadwal, Dikerjakan,
-- Menunggu, Selesai, Selesai Tuntas) sebagai turunan tampilan.
-- Kolom waiting_* menyimpan substatus/keterangan Menunggu kini:
-- Konfirmasi Owner, Persetujuan RAB, Sparepart, Alat Tidak Dibawa,
-- Jadwal Ulang, Pembayaran. Flow kartu tetap memakai nilai lama
-- (ditunda / menunggu_sparepart / menunggu_persetujuan_rab),
-- riwayat lama tidak disentuh.

alter table public.work_records add column if not exists waiting_kind text;
alter table public.work_records add column if not exists waiting_party text;
alter table public.work_records add column if not exists waiting_note text;
alter table public.work_records add column if not exists waiting_tool text;
alter table public.work_records add column if not exists waiting_follow_up date;
alter table public.work_records add column if not exists waiting_next_step text;
alter table public.work_records add column if not exists waiting_since timestamptz;

alter table public.work_records drop constraint if exists work_records_waiting_kind_check;
alter table public.work_records
  add constraint work_records_waiting_kind_check
  check (waiting_kind is null or waiting_kind in (
    'konfirmasi_owner', 'persetujuan_rab', 'sparepart',
    'alat_tidak_dibawa', 'jadwal_ulang', 'pembayaran'
  ));

create index if not exists work_records_waiting_follow_up_idx
  on public.work_records (waiting_follow_up)
  where waiting_kind is not null;

comment on column public.work_records.waiting_kind is
  'Substatus Menunggu workflow simple: konfirmasi_owner/persetujuan_rab/sparepart/alat_tidak_dibawa/jadwal_ulang/pembayaran';
comment on column public.work_records.waiting_note is
  'Keterangan menunggu 1-2 kalimat, tampil di kartu ringkas';
comment on column public.work_records.waiting_follow_up is
  'Tanggal estimasi follow-up pihak yang ditunggu';
