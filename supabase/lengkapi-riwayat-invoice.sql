-- ============================================================
-- GTG COMPUTER — Lengkapi Riwayat dari Invoice (Tahap G)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Menambah penanda resmi "dicatat belakangan":
-- 1. work_records.backfilled_at : kartu dibuat belakangan dari
--    invoice yang sudah terbit (tombol Lengkapi Riwayat)
-- 2. schedules.backfilled_at    : jadwal pasangannya
--
-- Sebelum SQL ini aplikasi tetap jalan: penanda disimpan berlabel
-- jelas di catatan kartu/jadwal ("[Dicatat belakangan dari Invoice
-- INV/xxxxx] ...") dan notice di dekat tombol menyebut SQL ini
-- belum aktif. SQL ini juga memindahkan label cadangan yang sudah
-- ada ke kolom resmi (waktu label tidak diketahui persis, memakai
-- created_at barisnya) TANPA menghapus label di catatan, supaya
-- riwayat lama tetap terbaca manusia.
--
-- Urutan paket Diyan: jalankan sesudah SQL workflow-jadwal-
-- pekerjaan dan alur-sparepart-tanda-terima (kolom flow_status dan
-- penghubung tanda terima), bebas terhadap SQL lain. Tidak ada
-- dependensi ke SQL katalog, dan SQL yang sudah sukses tidak
-- perlu diulang untuk tahap ini.
-- ============================================================

alter table public.work_records add column if not exists backfilled_at timestamptz;
alter table public.schedules add column if not exists backfilled_at timestamptz;

-- Pindahkan label cadangan yang sudah terlanjur tersimpan.
update public.work_records
   set backfilled_at = created_at
 where backfilled_at is null
   and notes like '%[Dicatat belakangan dari Invoice %';

update public.schedules
   set backfilled_at = created_at
 where backfilled_at is null
   and description like '%[Dicatat belakangan dari Invoice %';

create index if not exists work_records_backfilled_idx
  on public.work_records(backfilled_at)
  where backfilled_at is not null;
create index if not exists schedules_backfilled_idx
  on public.schedules(backfilled_at)
  where backfilled_at is not null;

-- Bukti hasil: jumlah kartu/jadwal dicatat belakangan yang kolom
-- resminya sudah terisi.
select
  (select count(*) from public.work_records where backfilled_at is not null)
    as kartu_dicatat_belakangan,
  (select count(*) from public.schedules where backfilled_at is not null)
    as jadwal_dicatat_belakangan;
