-- ============================================================
-- GTG COMPUTER — Modal per item invoice (keuntungan nyata)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- GTG tidak stok: harga beli dicatat per item transaksi karena
-- modal tiap penjualan bisa berbeda. cost_price = modal per unit
-- (null = belum diisi). item_kind = 'produk' / 'jasa' untuk
-- laporan keuntungan terpisah.
--
-- PRIVASI: kolom ini INTERNAL. RPC publik get_public_invoice
-- memilih field item secara eksplisit (description/detail/
-- warranty/qty/unit/unit_price/subtotal/sort_order) sehingga
-- cost_price dan item_kind TIDAK ikut ke tautan pelanggan.
-- ============================================================

alter table public.invoice_items
  add column if not exists cost_price numeric;

alter table public.invoice_items
  add column if not exists item_kind text;

-- Item lama: jenis diturunkan dari katalog produk.
update public.invoice_items
   set item_kind = case when product_id is not null then 'produk' else 'jasa' end
 where item_kind is null or item_kind not in ('produk', 'jasa');

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'invoice_items_item_kind_check'
       and conrelid = 'public.invoice_items'::regclass
  ) then
    alter table public.invoice_items
      add constraint invoice_items_item_kind_check
      check (item_kind is null or item_kind in ('produk', 'jasa'));
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'invoice_items_cost_price_check'
       and conrelid = 'public.invoice_items'::regclass
  ) then
    alter table public.invoice_items
      add constraint invoice_items_cost_price_check
      check (cost_price is null or cost_price >= 0);
  end if;
end $$;

comment on column public.invoice_items.cost_price is
  'Modal/harga beli per unit transaksi ini. INTERNAL admin, tidak tampil ke pelanggan.';
comment on column public.invoice_items.item_kind is
  'produk/jasa untuk laporan keuntungan nyata. INTERNAL.';

-- Cek hasil: tampil sebagai NOTICE di SQL Editor.
do $$
declare v_total bigint; v_modal bigint;
begin
  select count(*), count(cost_price) into v_total, v_modal
    from public.invoice_items;
  raise notice 'modal item invoice: % item total, % item modalnya sudah terisi', v_total, v_modal;
end $$;
