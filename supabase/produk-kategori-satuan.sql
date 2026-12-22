-- ============================================================
-- GTG COMPUTER — Master Kategori & Satuan Produk
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Admin mengelola kategori/satuan dari halaman Produk
--   (tombol "Kelola Kategori & Satuan"): tambah, edit nama,
--   urutan naik/turun, aktif/nonaktif, hapus.
-- - Ganti nama ikut memperbarui produk yang memakai nama lama
--   (dikerjakan aplikasi; kolom products.category/unit tetap
--   teks agar dokumen lama tidak berubah).
-- - Hapus ditolak aplikasi bila masih dipakai produk.
-- - Teknisi (akun aktif) hanya membaca master untuk form produk.
-- - File ini TIDAK menyentuh RPC dokumen, aman dijalankan
--   sesudah pelanggan-perusahaan-tempat.sql.
-- - Sebelum SQL ini dijalankan, form produk tetap memakai
--   daftar bawaan lama dan menu kelola menampilkan pesan ini.
-- ============================================================

create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_units (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nama unik tanpa membedakan huruf besar/kecil dan spasi tepi.
create unique index if not exists product_categories_name_unique_idx
  on public.product_categories (lower(btrim(name)));
create unique index if not exists product_units_name_unique_idx
  on public.product_units (lower(btrim(name)));
create index if not exists product_categories_sort_idx
  on public.product_categories (sort_order, name);
create index if not exists product_units_sort_idx
  on public.product_units (sort_order, name);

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

drop trigger if exists trg_product_categories_updated on public.product_categories;
create trigger trg_product_categories_updated before update on public.product_categories
  for each row execute function public.set_updated_at();
drop trigger if exists trg_product_units_updated on public.product_units;
create trigger trg_product_units_updated before update on public.product_units
  for each row execute function public.set_updated_at();

-- ---------- Seed kategori & satuan bawaan ----------
insert into public.product_categories (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('Komputer', 10), ('Laptop', 20), ('Sparepart', 30),
  ('Aksesori', 40), ('Printer', 50), ('CCTV', 60),
  ('Jaringan', 70), ('Penyimpanan', 80), ('Monitor', 90),
  ('Keyboard & Mouse', 100), ('Kabel & Adaptor', 110),
  ('Tinta & Toner', 120), ('Software', 130), ('Lainnya', 140)
) as seed(name, sort_order)
where not exists (
  select 1 from public.product_categories existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

insert into public.product_units (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('pcs', 10), ('unit', 20), ('set', 30), ('paket', 40),
  ('box', 50), ('roll', 60), ('meter', 70), ('liter', 80),
  ('botol', 90), ('lembar', 100), ('pasang', 110),
  ('titik', 120), ('lot', 130)
) as seed(name, sort_order)
where not exists (
  select 1 from public.product_units existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

-- Kategori/satuan yang sudah dipakai produk lama ikut masuk master
-- (urutan sesudah seed) agar tidak ada nilai produk yang yatim.
insert into public.product_categories (name, sort_order)
select distinct btrim(p.category), 1000
from public.products p
where btrim(coalesce(p.category, '')) <> ''
  and not exists (
    select 1 from public.product_categories existing
    where lower(btrim(existing.name)) = lower(btrim(p.category))
  );

insert into public.product_units (name, sort_order)
select distinct btrim(p.unit), 1000
from public.products p
where btrim(coalesce(p.unit, '')) <> ''
  and not exists (
    select 1 from public.product_units existing
    where lower(btrim(existing.name)) = lower(btrim(p.unit))
  );

-- ---------- RLS: baca akun aktif, kelola hanya admin ----------
alter table public.product_categories enable row level security;
alter table public.product_units enable row level security;

drop policy if exists "gtg_kerja_product_categories_baca" on public.product_categories;
create policy "gtg_kerja_product_categories_baca" on public.product_categories
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_product_categories_admin" on public.product_categories;
create policy "gtg_kerja_product_categories_admin" on public.product_categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gtg_kerja_product_units_baca" on public.product_units;
create policy "gtg_kerja_product_units_baca" on public.product_units
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_product_units_admin" on public.product_units;
create policy "gtg_kerja_product_units_admin" on public.product_units
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.product_categories from anon;
revoke all on public.product_units from anon;
grant select, insert, update, delete on public.product_categories to authenticated;
grant select, insert, update, delete on public.product_units to authenticated;

-- Cek hasil: jumlah kategori & satuan aktif tampil sebagai NOTICE.
do $$
declare v_categories bigint; v_units bigint;
begin
  select count(*) into v_categories from public.product_categories where is_active;
  select count(*) into v_units from public.product_units where is_active;
  raise notice 'master produk: % kategori aktif, % satuan aktif', v_categories, v_units;
end $$;
