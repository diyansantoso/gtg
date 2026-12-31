-- ============================================================
-- GTG COMPUTER — Pelanggan Umum Jadwal: kolom resmi
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Menambah:
-- 1. schedules.guest_name     : nama panggilan pelanggan umum
-- 2. schedules.guest_whatsapp : nomor WA pelanggan umum
--    (mengikuti konvensi clients.whatsapp)
-- Lalu memindahkan data lama yang berlabel di awal catatan
-- jadwal ("Pelanggan umum: ..." / "WA pelanggan umum: ...")
-- ke kolom resmi itu dan membersihkan label dari catatan.
-- Kolom yang sudah terisi TIDAK ditimpa label lama.
--
-- Sebelum SQL ini, aplikasi tetap aman: nama/WA pelanggan umum
-- disimpan berlabel di catatan dan tampil seperti biasa, dengan
-- notice di form Jadwal bahwa kolom resmi belum ada. Sesudah
-- SQL ini, kartu Jadwal, pencarian, laporan, dan tombol WA
-- membaca kolom resmi; catatan tampil bersih.
-- ============================================================

alter table public.schedules add column if not exists guest_name text;
alter table public.schedules add column if not exists guest_whatsapp text;

alter table public.schedules drop constraint if exists schedules_guest_name_check;
alter table public.schedules
  add constraint schedules_guest_name_check
  check (guest_name is null or btrim(guest_name) <> '');

create index if not exists schedules_guest_name_idx
  on public.schedules (guest_name)
  where guest_name is not null;

-- Pindahkan label lama dari catatan ke kolom resmi, lalu
-- bersihkan baris label dari catatan (catatan bebas tetap utuh).
update public.schedules
   set guest_name = coalesce(
         nullif(btrim(guest_name), ''),
         nullif(btrim((regexp_match(
           description,
           '(?i)^Pelanggan umum:[[:blank:]]*([^\r\n]+)'))[1]), '')),
       guest_whatsapp = coalesce(
         nullif(btrim(guest_whatsapp), ''),
         nullif(btrim((regexp_match(
           description,
           '(?im)^WA pelanggan umum:[[:blank:]]*([^\r\n]+)'))[1]), '')),
       description = nullif(
         btrim(
           regexp_replace(
             regexp_replace(
               description,
               '(?i)^Pelanggan umum:[^\r\n]*(\r\n|\n|\r)?', ''),
             '(?i)^WA pelanggan umum:[^\r\n]*(\r\n|\n|\r)?', ''),
           E' \t\r\n'),
         '')
 where description ~* '^Pelanggan umum:';

-- Muat ulang cache skema API supaya kolom baru langsung dikenal.
notify pgrst, 'reload schema';

-- Bukti hasil (tampil di SQL Editor sesudah Run):
-- pelanggan_umum_kolom_resmi = jadwal yang nama pelanggan
-- umumnya sudah di kolom resmi; label_tersisa_di_catatan harus 0.
select
  count(*) filter (where guest_name is not null)
    as pelanggan_umum_kolom_resmi,
  count(*) filter (where description ~* '^Pelanggan umum:')
    as label_tersisa_di_catatan
from public.schedules;

-- ============================================================
-- CARA MENGEMBALIKAN LABEL KE CATATAN (hanya bila kode lama
-- sebelum tahap ini harus dipakai lagi; jangan jalankan dalam
-- keadaan normal):
--
-- update public.schedules
--    set description = 'Pelanggan umum: ' || guest_name
--          || case when guest_whatsapp is not null
--                  then E'\nWA pelanggan umum: ' || guest_whatsapp
--                  else '' end
--          || case when description is not null
--                  then E'\n\n' || description else '' end
--  where guest_name is not null
--    and coalesce(description, '') !~* '^Pelanggan umum:';
-- ============================================================
