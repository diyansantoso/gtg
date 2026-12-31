-- ============================================================
-- GTG COMPUTER — Pilihan urut (sort) per akun (Tahap J)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Fondasi preferensi per akun (tabel user_preferences, Tahap F)
-- SUDAH sukses dijalankan dan TIDAK perlu diulang. File ini
-- hanya menambah satu kolom jsonb sort_preferences untuk
-- mengingat pilihan "Urutkan" tiap halaman per akun, cth:
--   {"invoice": {"key": "total", "dir": "turun"},
--    "jadwal": null}
-- null per halaman = urutan bawaan halaman itu.
--
-- Sebelum SQL ini, aplikasi tetap aman: pilihan urut tersimpan
-- di perangkat itu saja (localStorage per akun) dan menu
-- Urutkan menyebut sinkron antarperangkat belum aktif.
-- RLS baris sendiri dari Tahap F tetap berlaku untuk kolom ini:
-- tiap akun hanya membaca/menulis preferensinya sendiri.
-- ============================================================

alter table public.user_preferences
  add column if not exists sort_preferences jsonb not null default '{}'::jsonb;

comment on column public.user_preferences.sort_preferences is
  'Pilihan urut per halaman per akun GTG (Tahap J). null per halaman = urutan bawaan.';

-- Bukti hasil (tampil di SQL Editor sesudah Run):
-- kolom_sort_ada = true berarti pilihan urut sudah sinkron
-- antarperangkat; akun_dengan_pilihan_sort = akun yang sudah
-- menyimpan pilihan urut ke server (0 wajar tepat sesudah SQL).
select
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'user_preferences'
      and column_name = 'sort_preferences'
  ) as kolom_sort_ada,
  count(*) filter (where sort_preferences <> '{}'::jsonb)
    as akun_dengan_pilihan_sort
from public.user_preferences;
