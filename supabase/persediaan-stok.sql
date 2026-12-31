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

-- Pergerakan otomatis dari invoice (Tahap B, sama seperti
-- supabase/pergerakan-stok-invoice.sql): produk terlacak
-- berkurang saat masuk invoice tidak batal, kembali saat item
-- dihapus/invoice dibatalkan, riwayat berlabel nomor invoice,
-- dan stok tidak bisa minus. Jasa dan produk tidak terlacak
-- tidak dipaksa stok.
drop function if exists public.adjust_product_stock(uuid, integer);

create or replace function public.adjust_product_stock(
  p_product_id uuid,
  p_delta integer,
  p_reason text default null
)
returns void as $$
declare
  v_product public.products%rowtype;
  v_balance integer;
begin
  if p_product_id is null or p_delta = 0 then
    return;
  end if;

  select * into v_product from public.products
   where id = p_product_id for update;
  -- Produk tidak ada atau stoknya tidak dilacak: tidak dipaksa.
  if not found or not v_product.track_stock then
    return;
  end if;

  v_balance := coalesce(v_product.stock, 0) + p_delta;
  if p_delta < 0 and v_balance < 0 then
    raise exception 'Stok % tidak cukup: tersedia % %, invoice memakai %. Kurangi qty, tambah stok di menu Persediaan, atau matikan Lacak Stok produk ini bila memang beli per penjualan.',
      v_product.name, coalesce(v_product.stock, 0), v_product.unit, abs(p_delta);
  end if;

  update public.products
     set stock = v_balance
   where id = p_product_id;

  if to_regclass('public.stock_movements') is not null then
    insert into public.stock_movements
      (product_id, product_name, delta, balance_after, reason, created_by)
    values
      (p_product_id, v_product.name, p_delta, v_balance,
       coalesce(nullif(trim(coalesce(p_reason, '')), ''),
         case when p_delta < 0 then 'Keluar — invoice'
              else 'Kembali — invoice diubah/dibatalkan' end),
       auth.uid());
  end if;
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.invoice_item_stock()
returns trigger as $$
declare
  v_status text;
  v_no integer;
  v_label text;
begin
  if tg_op = 'INSERT' then
    select status, no into v_status, v_no
      from public.invoices where id = new.invoice_id;
    if coalesce(v_status, '') <> 'batal' then
      v_label := 'INV/' || lpad(coalesce(v_no, 0)::text, 5, '0');
      perform public.adjust_product_stock(
        new.product_id, -round(new.qty)::integer,
        'Keluar — invoice ' || v_label);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    select status, no into v_status, v_no
      from public.invoices where id = old.invoice_id;
    -- Invoice sedang dihapus (cascade): baris invoice sudah
    -- tidak ada, stok tetap dikembalikan agar tidak hilang.
    if coalesce(v_status, '') <> 'batal' then
      if v_no is null then
        perform public.adjust_product_stock(
          old.product_id, round(old.qty)::integer,
          'Kembali — invoice dihapus');
      else
        v_label := 'INV/' || lpad(v_no::text, 5, '0');
        perform public.adjust_product_stock(
          old.product_id, round(old.qty)::integer,
          'Kembali — invoice ' || v_label || ' diubah');
      end if;
    end if;
    return old;
  elsif tg_op = 'UPDATE' then
    select status, no into v_status, v_no
      from public.invoices where id = new.invoice_id;
    if coalesce(v_status, '') <> 'batal' then
      v_label := 'INV/' || lpad(coalesce(v_no, 0)::text, 5, '0');
      if old.product_id is distinct from new.product_id then
        perform public.adjust_product_stock(
          old.product_id, round(old.qty)::integer,
          'Kembali — invoice ' || v_label || ' diubah');
        perform public.adjust_product_stock(
          new.product_id, -round(new.qty)::integer,
          'Keluar — invoice ' || v_label || ' diubah');
      elsif old.qty is distinct from new.qty then
        perform public.adjust_product_stock(
          new.product_id, round(old.qty - new.qty)::integer,
          'Koreksi — invoice ' || v_label || ' diubah');
      end if;
    end if;
    return new;
  end if;
  return null;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_invoice_item_stock on public.invoice_items;
create trigger trg_invoice_item_stock
  after insert or update or delete on public.invoice_items
  for each row execute function public.invoice_item_stock();

create or replace function public.invoice_status_stock()
returns trigger as $$
declare
  r record;
  v_label text;
begin
  if old.status is distinct from new.status then
    v_label := 'INV/' || lpad(new.no::text, 5, '0');
    if new.status = 'batal' and old.status <> 'batal' then
      for r in select product_id, qty from public.invoice_items
                where invoice_id = new.id loop
        perform public.adjust_product_stock(
          r.product_id, round(r.qty)::integer,
          'Kembali — invoice ' || v_label || ' dibatalkan');
      end loop;
    elsif old.status = 'batal' and new.status <> 'batal' then
      for r in select product_id, qty from public.invoice_items
                where invoice_id = new.id loop
        perform public.adjust_product_stock(
          r.product_id, -round(r.qty)::integer,
          'Keluar — invoice ' || v_label || ' diaktifkan lagi');
      end loop;
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_invoice_status_stock on public.invoices;
create trigger trg_invoice_status_stock
  after update of status on public.invoices
  for each row execute function public.invoice_status_stock();

-- Cek hasil: tampil sebagai NOTICE di SQL Editor.
do $$
declare v_total bigint;
begin
  select count(*) into v_total from public.stock_movements;
  raise notice 'persediaan: tabel stock_movements siap, % riwayat tercatat', v_total;
end $$;
