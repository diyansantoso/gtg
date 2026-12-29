-- ============================================================
-- GTG COMPUTER — Pilihan "Tanpa Sapaan" untuk pelanggan
-- unit/perusahaan (mis. Unit 5 Subdit 3 Ditreskrimum Polda Bali)
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Invoice/RAB/Tanda Terima/WhatsApp/email pelanggan
--   "Tanpa Sapaan" menampilkan nama saja tanpa Bapak/Ibu.
-- - SQL ini berdiri sendiri: tidak wajib menjalankan
--   pelanggan-sapaan-master.sql dulu. Bila tabel master
--   client_salutations sudah ada, baris "Tanpa Sapaan"
--   ditambahkan ke master; bila belum ada, pilihan tetap
--   tampil dari aplikasi.
-- - Batas lama clients_salutation_check yang hanya
--   mengizinkan Bapak/Ibu/Kak/Bapak/Ibu dilepas dan diganti
--   batas panjang 1-60 karakter.
-- ============================================================

alter table public.clients
  add column if not exists salutation text not null default 'Bapak/Ibu';

update public.clients
   set salutation = 'Bapak/Ibu'
 where salutation is null or btrim(salutation) = '';

alter table public.clients
  alter column salutation set default 'Bapak/Ibu';
alter table public.clients
  alter column salutation set not null;

alter table public.clients
  drop constraint if exists clients_salutation_check;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'clients_salutation_length_check'
      and conrelid = 'public.clients'::regclass
  ) then
    alter table public.clients
      add constraint clients_salutation_length_check
      check (btrim(salutation) <> '' and char_length(btrim(salutation)) <= 60);
  end if;
end $$;

-- Tambahkan ke master sapaan bila tabelnya sudah ada.
do $$
begin
  if to_regclass('public.client_salutations') is not null then
    insert into public.client_salutations (name, sort_order)
    select 'Tanpa Sapaan', 50
    where not exists (
      select 1 from public.client_salutations existing
      where lower(btrim(existing.name)) = 'tanpa sapaan'
    );
  end if;
end $$;

do $$
declare v_count bigint;
begin
  select count(*) into v_count from public.clients
   where lower(btrim(salutation)) = 'tanpa sapaan';
  raise notice 'pelanggan Tanpa Sapaan saat ini: %', v_count;
end $$;
