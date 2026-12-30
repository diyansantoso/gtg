-- ============================================================
-- GTG COMPUTER — Menu Persediaan (stok + riwayat pergerakan)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- GTG saat ini tidak stok real (beli dulu tiap penjualan), jadi
-- menu ini SIAP PAKAI untuk nanti: stok hanya berubah bila admin
-- menyesuaikannya manual di menu Persediaan, atau produk memang
-- dilacak stoknya (track_stock) dan dipakai di invoice seperti
-- aturan lama. Keuntungan modal per item invoice tidak berubah.
-- Khusus admin: RLS + RPC menolak teknisi.
-- ============================================================

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  delta integer not null check (delta <> 0),
  balance_after integer not null,
  reason text not null,
  note text,
  cost_price numeric check (cost_price is null or cost_price >= 0),
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists stock_movements_created_idx
  on public.stock_movements (created_at desc);
create index if not exists stock_movements_product_idx
  on public.stock_movements (product_id, created_at desc);

comment on table public.stock_movements is
  'Riwayat pergerakan stok Persediaan. INTERNAL admin, tidak tampil ke pelanggan.';

-- is_admin() sudah ada dari SQL keamanan; buat ulang agar file ini
-- berdiri sendiri bila dijalankan di project baru.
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

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.stock_movements enable row level security;

drop policy if exists "stock_movements_admin" on public.stock_movements;
create policy "stock_movements_admin" on public.stock_movements
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Penyesuaian stok manual atomik: ubah stok produk + catat riwayat
-- dalam satu transaksi. Produk yang belum dilacak otomatis mulai
-- dilacak. Modal terakhir opsional ikut memperbarui cost_price
-- katalog (prefill modal invoice, tetap bisa diubah per transaksi).
create or replace function public.adjust_stock_manual(
  p_product_id uuid,
  p_delta integer,
  p_reason text,
  p_note text default null,
  p_cost_price numeric default null
)
returns public.stock_movements as $$
declare
  v_product public.products%rowtype;
  v_balance integer;
  v_movement public.stock_movements%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Persediaan hanya untuk admin.';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'Jumlah perubahan stok tidak boleh nol.';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Alasan perubahan stok wajib diisi.';
  end if;
  if p_cost_price is not null and p_cost_price < 0 then
    raise exception 'Modal terakhir tidak boleh negatif.';
  end if;

  select * into v_product from public.products
   where id = p_product_id for update;
  if not found then
    raise exception 'Produk tidak ditemukan.';
  end if;

  v_balance := coalesce(v_product.stock, 0) + p_delta;
  if v_balance < 0 then
    raise exception 'Stok % hanya % %, tidak bisa dikurangi %.',
      v_product.name, coalesce(v_product.stock, 0), v_product.unit, abs(p_delta);
  end if;

  update public.products
     set track_stock = true,
         stock = v_balance,
         cost_price = coalesce(p_cost_price, cost_price)
   where id = p_product_id;

  insert into public.stock_movements
    (product_id, product_name, delta, balance_after, reason, note, cost_price, created_by)
  values
    (p_product_id, v_product.name, p_delta, v_balance, trim(p_reason),
     nullif(trim(coalesce(p_note, '')), ''), p_cost_price, auth.uid())
  returning * into v_movement;

  return v_movement;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.adjust_stock_manual(uuid, integer, text, text, numeric) from public;
grant execute on function public.adjust_stock_manual(uuid, integer, text, text, numeric) to authenticated;

-- Pergerakan otomatis dari invoice (aturan lama: produk terlacak
-- berkurang saat masuk invoice tidak batal, kembali saat item
-- dihapus/invoice dibatalkan) ikut tercatat di riwayat Persediaan.
-- Fungsi ini menggantikan versi lama dengan perilaku stok sama
-- persis, hanya menambah catatan riwayat.
create or replace function public.adjust_product_stock(p_product_id uuid, p_delta integer)
returns void as $$
declare
  v_name text;
  v_balance integer;
begin
  if p_product_id is null or p_delta = 0 then
    return;
  end if;
  update public.products
     set stock = stock + p_delta
   where id = p_product_id and track_stock
  returning name, stock into v_name, v_balance;
  if found and to_regclass('public.stock_movements') is not null then
    insert into public.stock_movements
      (product_id, product_name, delta, balance_after, reason, created_by)
    values
      (p_product_id, v_name, p_delta, v_balance,
       case when p_delta < 0 then 'Keluar — invoice' else 'Kembali — invoice diubah/dibatalkan' end,
       auth.uid());
  end if;
end;
$$ language plpgsql security definer set search_path = public;

-- Cek hasil: tampil sebagai NOTICE di SQL Editor.
do $$
declare v_total bigint;
begin
  select count(*) into v_total from public.stock_movements;
  raise notice 'persediaan: tabel stock_movements siap, % riwayat tercatat', v_total;
end $$;
