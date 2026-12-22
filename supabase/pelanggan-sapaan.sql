-- ============================================================
-- GTG COMPUTER — Sapaan pelanggan (Bapak/Ibu/Kak/Bapak/Ibu)
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - clients.salutation dipakai template WhatsApp:
--   "Selamat siang, Bapak Budi," / Ibu / Kak / Bapak/Ibu.
-- - Bawaan 'Bapak/Ibu' untuk data lama dan pelanggan baru.
-- - Tanda tangan dokumen tetap nama bersih tanpa gelar.
-- - File ini TIDAK menyentuh RPC dokumen, jadi aman dijalankan
--   sesudah pelanggan-perusahaan-tempat.sql dan tidak menimpa
--   perilaku perusahaan/tempat.
-- ============================================================

alter table public.clients
  add column if not exists salutation text not null default 'Bapak/Ibu';

-- Rapikan nilai lama/kosong/tidak dikenal ke bawaan.
update public.clients
   set salutation = 'Bapak/Ibu'
 where salutation is null
    or btrim(salutation) not in ('Bapak', 'Ibu', 'Kak', 'Bapak/Ibu');

alter table public.clients
  alter column salutation set default 'Bapak/Ibu';

alter table public.clients
  alter column salutation set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'clients_salutation_check'
      and conrelid = 'public.clients'::regclass
  ) then
    alter table public.clients
      add constraint clients_salutation_check
      check (salutation in ('Bapak', 'Ibu', 'Kak', 'Bapak/Ibu'));
  end if;
end $$;
