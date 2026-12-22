-- ============================================================
-- GTG COMPUTER — Master Kategori & Satuan Jasa
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Admin mengelola kategori/satuan dari halaman Jasa
--   (tombol "Kelola Kategori & Satuan"): tambah, edit nama,
--   urutan naik/turun, aktif/nonaktif, hapus.
-- - Ganti nama ikut memperbarui jasa yang memakai nama lama
--   (dikerjakan aplikasi; kolom services.category/unit tetap
--   teks agar dokumen lama tidak berubah).
-- - Hapus ditolak aplikasi bila masih dipakai jasa.
-- - Teknisi (akun aktif) hanya membaca master untuk form jasa.
-- - File ini TIDAK menyentuh RPC dokumen, aman dijalankan
--   sesudah pelanggan-perusahaan-tempat.sql dan boleh sebelum/
--   sesudah produk-kategori-satuan.sql.
-- - Sebelum SQL ini dijalankan, form jasa tetap memakai
--   daftar bawaan lama dan menu kelola menampilkan pesan ini.
-- ============================================================

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_units (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nama unik tanpa membedakan huruf besar/kecil dan spasi tepi.
create unique index if not exists service_categories_name_unique_idx
  on public.service_categories (lower(btrim(name)));
create unique index if not exists service_units_name_unique_idx
  on public.service_units (lower(btrim(name)));
create index if not exists service_categories_sort_idx
  on public.service_categories (sort_order, name);
create index if not exists service_units_sort_idx
  on public.service_units (sort_order, name);

-- ---------- Helper akun aktif / admin aktif ----------
-- Definisi sama dengan schema.sql (security definer agar RLS
-- bisa memeriksa profiles tanpa rekursi).
create or replace function public.is_approved()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid()
      and approval_status = 'aktif'
      and is_active
  );
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and approval_status = 'aktif'
      and is_active
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- updated_at otomatis (fungsi yang sama dengan schema.sql).
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_service_categories_updated on public.service_categories;
create trigger trg_service_categories_updated before update on public.service_categories
  for each row execute function public.set_updated_at();
drop trigger if exists trg_service_units_updated on public.service_units;
create trigger trg_service_units_updated before update on public.service_units
  for each row execute function public.set_updated_at();

-- ---------- Seed kategori & satuan bawaan ----------
insert into public.service_categories (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('Instalasi', 10), ('Service', 20), ('Perbaikan', 30),
  ('CCTV', 40), ('Jaringan', 50), ('Komputer', 60),
  ('Laptop', 70), ('Printer', 80), ('Software', 90),
  ('Konsultasi', 100), ('Lainnya', 110)
) as seed(name, sort_order)
where not exists (
  select 1 from public.service_categories existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

insert into public.service_units (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('paket', 10), ('kunjungan', 20), ('unit', 30),
  ('titik', 40), ('jam', 50), ('hari', 60),
  ('perangkat', 70), ('lokasi', 80), ('lot', 90)
) as seed(name, sort_order)
where not exists (
  select 1 from public.service_units existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

-- Kategori/satuan yang sudah dipakai jasa lama ikut masuk master
-- (urutan sesudah seed) agar tidak ada nilai jasa yang yatim.
insert into public.service_categories (name, sort_order)
select distinct btrim(p.category), 1000
from public.services p
where btrim(coalesce(p.category, '')) <> ''
  and not exists (
    select 1 from public.service_categories existing
    where lower(btrim(existing.name)) = lower(btrim(p.category))
  );

insert into public.service_units (name, sort_order)
select distinct btrim(p.unit), 1000
from public.services p
where btrim(coalesce(p.unit, '')) <> ''
  and not exists (
    select 1 from public.service_units existing
    where lower(btrim(existing.name)) = lower(btrim(p.unit))
  );

-- ---------- RLS: baca akun aktif, kelola hanya admin ----------
alter table public.service_categories enable row level security;
alter table public.service_units enable row level security;

drop policy if exists "gtg_kerja_service_categories_baca" on public.service_categories;
create policy "gtg_kerja_service_categories_baca" on public.service_categories
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_service_categories_admin" on public.service_categories;
create policy "gtg_kerja_service_categories_admin" on public.service_categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gtg_kerja_service_units_baca" on public.service_units;
create policy "gtg_kerja_service_units_baca" on public.service_units
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_service_units_admin" on public.service_units;
create policy "gtg_kerja_service_units_admin" on public.service_units
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.service_categories from anon;
revoke all on public.service_units from anon;
grant select, insert, update, delete on public.service_categories to authenticated;
grant select, insert, update, delete on public.service_units to authenticated;

-- Cek hasil: jumlah kategori & satuan aktif tampil sebagai NOTICE.
do $$
declare v_categories bigint; v_units bigint;
begin
  select count(*) into v_categories from public.service_categories where is_active;
  select count(*) into v_units from public.service_units where is_active;
  raise notice 'master jasa: % kategori aktif, % satuan aktif', v_categories, v_units;
end $$;
