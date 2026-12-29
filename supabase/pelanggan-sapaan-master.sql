-- ============================================================
-- GTG COMPUTER — Master Sapaan Pelanggan
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Admin mengelola sapaan dari halaman Pelanggan (tombol
--   "Kelola Sapaan"): tambah, edit nama, urutan naik/turun,
--   aktif/nonaktif, hapus. Contoh tambahan: Mr., Mrs., Ms.,
--   Pak, Bu, Mas, Mbak, Om.
-- - clients.salutation tetap teks sapaan pelanggan (bukan FK),
--   dipakai WhatsApp, email, dan penerima RAB/Invoice/Tanda
--   Terima. Ganti nama master ikut memperbarui pelanggan
--   pemakai (dikerjakan aplikasi). Hapus ditolak aplikasi
--   bila masih dipakai pelanggan.
-- - Batas lama clients_salutation_check yang hanya mengizinkan
--   Bapak/Ibu/Kak/Bapak/Ibu dilepas dan diganti batas panjang
--   1-60 karakter agar sapaan custom bisa disimpan.
-- - Seed Bapak, Ibu, Kak, Bapak/Ibu, Tanpa Sapaan (untuk
--   pelanggan unit/perusahaan, nama tampil tanpa Bapak/Ibu);
--   nilai sapaan pelanggan
--   yang sudah ada ikut masuk master agar tidak yatim.
-- - Teknisi (akun aktif) hanya membaca master untuk dropdown.
-- - RPC publik RAB/Invoice/Tanda Terima ikut membawa
--   client_salutation; perilaku perusahaan/tempat, tanda
--   tangan, satuan item invoice, dan riwayat tanda terima
--   dipertahankan. Tanda tangan tetap nama bersih.
-- - Sebelum SQL ini dijalankan, dropdown tetap memakai seed
--   Bapak/Ibu/Kak/Bapak/Ibu dan menu Kelola Sapaan menampilkan
--   pesan SQL ini.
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

-- Lepas batas empat nilai lama, ganti batas panjang sapaan custom.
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

create table if not exists public.client_salutations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists client_salutations_name_unique_idx
  on public.client_salutations (lower(btrim(name)));
create index if not exists client_salutations_sort_idx
  on public.client_salutations (sort_order, name);

-- Helper akun aktif / admin aktif (definisi sama dengan schema.sql).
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

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_client_salutations_updated on public.client_salutations;
create trigger trg_client_salutations_updated before update on public.client_salutations
  for each row execute function public.set_updated_at();

-- Seed sapaan bawaan.
insert into public.client_salutations (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('Bapak', 10), ('Ibu', 20), ('Kak', 30), ('Bapak/Ibu', 40), ('Tanpa Sapaan', 50)
) as seed(name, sort_order)
where not exists (
  select 1 from public.client_salutations existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

-- Sapaan yang sudah dipakai pelanggan ikut masuk master.
insert into public.client_salutations (name, sort_order)
select distinct btrim(c.salutation), 1000
from public.clients c
where btrim(coalesce(c.salutation, '')) <> ''
  and not exists (
    select 1 from public.client_salutations existing
    where lower(btrim(existing.name)) = lower(btrim(c.salutation))
  );

-- RLS: baca akun aktif, kelola hanya admin.
alter table public.client_salutations enable row level security;

drop policy if exists "gtg_kerja_client_salutations_baca" on public.client_salutations;
create policy "gtg_kerja_client_salutations_baca" on public.client_salutations
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_client_salutations_admin" on public.client_salutations;
create policy "gtg_kerja_client_salutations_admin" on public.client_salutations
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.client_salutations from anon;
grant select, insert, update, delete on public.client_salutations to authenticated;

-- ---------- RPC publik ikut membawa sapaan penerima ----------
create or replace function public.get_public_invoice(p_token text)
returns jsonb as $$
declare
  v_invoice public.invoices%rowtype;
  v_items jsonb;
  v_total numeric;
  v_paid numeric;
  v_client_name text;
  v_client_salutation text;
  v_client_company_name text;
  v_client_address text;
  v_client_whatsapp text;
  v_settings jsonb;
begin
  if p_token is null or length(p_token) < 16 then
    return null;
  end if;

  select * into v_invoice
    from public.invoices
   where share_token = p_token and share_enabled = true;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'description', description,
           'detail', detail,
           'warranty', warranty,
           'qty', qty,
           'unit', coalesce(nullif(btrim(unit), ''), 'unit'),
           'unit_price', unit_price,
           'subtotal', subtotal
         ) order by created_at), '[]'::jsonb),
         coalesce(sum(subtotal), 0)
    into v_items, v_total
    from public.invoice_items
   where invoice_id = v_invoice.id;

  select coalesce(sum(amount), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id;

  select name, salutation,
         case when v_invoice.signed_at is not null
              then v_invoice.signed_company_name
              else company_name end,
         address, whatsapp
    into v_client_name, v_client_salutation, v_client_company_name, v_client_address, v_client_whatsapp
    from public.clients where id = v_invoice.client_id;
  v_client_company_name := case when v_invoice.signed_at is not null then v_invoice.signed_company_name else nullif(btrim(coalesce(v_client_company_name, '')), '') end;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_settings
    from public.app_settings
   where key in ('business_name','address','whatsapp','phone','email',
                 'tagline','kop_design','kop_show_logo','kop_show_tagline',
                 'kop_show_address','kop_show_whatsapp','kop_show_phone','kop_show_email',
                 'logo_image',
                 'invoice_footer','bank_info','default_paper',
                 'stamp_enabled','stamp_style','stamp_color',
                 'stamp_top','stamp_bottom','stamp_center',
                 'stamp_position','stamp_offset_x','stamp_offset_y','stamp_size',
                 'stamp_layer','stamp_opacity','stamp_image',
                 'bank_name','bank_account','bank_holder',
                 'document_title','invoice_template');

  return jsonb_build_object(
    'no', v_invoice.no,
    'issue_date', v_invoice.issue_date,
    'due_date', v_invoice.due_date,
    'discount', v_invoice.discount,
    'status', v_invoice.status,
    'notes', v_invoice.notes,
    'client_name', coalesce(v_client_name, ''),
    'client_salutation', coalesce(nullif(btrim(coalesce(v_client_salutation, '')), ''), 'Bapak/Ibu'),
    'client_company_name', v_client_company_name,
    'client_address', v_client_address,
    'client_whatsapp', v_client_whatsapp,
    'items', v_items,
    'items_total', v_total,
    'total', greatest(v_total - v_invoice.discount, 0),
    'paid', v_paid,
    'remaining', greatest(v_total - v_invoice.discount - v_paid, 0),
    'sign_available', v_invoice.sign_pin is not null
      and v_invoice.signed_at is null and v_invoice.status <> 'batal',
    'signed_name', v_invoice.signed_name,
    'signed_company_name', v_invoice.signed_company_name,
    'signed_at', v_invoice.signed_at,
    'signature_data', v_invoice.signature_data,
    'settings', v_settings
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.get_public_invoice(text) from public;
grant execute on function public.get_public_invoice(text) to anon, authenticated;

create or replace function public.get_public_rab(p_token text)
returns jsonb as $$
declare
  v_rab public.rabs%rowtype;
  v_items jsonb;
  v_client_name text;
  v_client_salutation text;
  v_client_company_name text;
  v_client_address text;
  v_client_whatsapp text;
  v_settings jsonb;
begin
  if p_token is null or length(p_token) < 16 then
    return null;
  end if;

  select * into v_rab
    from public.rabs
   where share_token = p_token and share_enabled = true;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'group_name', group_name,
           'description', description,
           'detail', detail,
           'warranty', warranty,
           'volume', volume,
           'unit', unit,
           'unit_price', unit_price,
           'subtotal', subtotal
         ) order by created_at), '[]'::jsonb)
    into v_items
    from public.rab_items
   where rab_id = v_rab.id;

  select name, salutation,
         case when v_rab.signed_at is not null
              then v_rab.signed_company_name
              else company_name end,
         address, whatsapp
    into v_client_name, v_client_salutation, v_client_company_name, v_client_address, v_client_whatsapp
    from public.clients where id = v_rab.client_id;
  v_client_company_name := case when v_rab.signed_at is not null then v_rab.signed_company_name else nullif(btrim(coalesce(v_client_company_name, '')), '') end;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_settings
    from public.app_settings
   where key in ('business_name','address','whatsapp','phone','email',
                 'tagline','kop_design','kop_show_logo','kop_show_tagline',
                 'kop_show_address','kop_show_whatsapp','kop_show_phone','kop_show_email',
                 'logo_image',
                 'stamp_enabled','stamp_style','stamp_color',
                 'stamp_top','stamp_bottom','stamp_center',
                 'stamp_position','stamp_offset_x','stamp_offset_y','stamp_size',
                 'stamp_layer','stamp_opacity','stamp_image');

  return jsonb_build_object(
    'no', v_rab.no,
    'title', v_rab.title,
    'issue_date', v_rab.issue_date,
    'valid_until', v_rab.valid_until,
    'discount', v_rab.discount,
    'tax_percent', v_rab.tax_percent,
    'dp_amount', v_rab.dp_amount,
    'notes', v_rab.notes,
    'client_name', coalesce(v_client_name, ''),
    'client_salutation', coalesce(nullif(btrim(coalesce(v_client_salutation, '')), ''), 'Bapak/Ibu'),
    'client_company_name', v_client_company_name,
    'client_address', v_client_address,
    'client_whatsapp', v_client_whatsapp,
    'items', v_items,
    'sign_available', v_rab.sign_pin is not null
      and v_rab.signed_at is null and v_rab.status <> 'batal',
    'signed_name', v_rab.signed_name,
    'signed_company_name', v_rab.signed_company_name,
    'signed_at', v_rab.signed_at,
    'signature_data', v_rab.signature_data,
    'settings', v_settings
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.get_public_rab(text) from public;
grant execute on function public.get_public_rab(text) to anon, authenticated;

create or replace function public.get_public_receipt(p_token text)
returns jsonb as $$
declare
  v_receipt public.receipts%rowtype;
  v_client_name text;
  v_client_salutation text;
  v_client_company_name text;
  v_client_address text;
  v_client_whatsapp text;
  v_settings jsonb;
begin
  if p_token is null or length(p_token) < 16 then
    return null;
  end if;
  select * into v_receipt
    from public.receipts
   where share_token = p_token and share_enabled = true;
  if not found then
    return null;
  end if;
  select name, salutation,
         case when v_receipt.signed_at is not null
              then v_receipt.signed_company_name
              else company_name end,
         address, whatsapp
    into v_client_name, v_client_salutation, v_client_company_name, v_client_address, v_client_whatsapp
    from public.clients where id = v_receipt.client_id;
  v_client_company_name := case when v_receipt.signed_at is not null then v_receipt.signed_company_name else nullif(btrim(coalesce(v_client_company_name, '')), '') end;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_settings
    from public.app_settings
   where key in ('business_name','address','whatsapp','phone','email',
                 'tagline','kop_design','kop_show_logo','kop_show_tagline',
                 'kop_show_address','kop_show_whatsapp','kop_show_phone','kop_show_email',
                 'logo_image',
                 'stamp_enabled','stamp_style','stamp_color',
                 'stamp_top','stamp_bottom','stamp_center',
                 'stamp_position','stamp_offset_x','stamp_offset_y','stamp_size',
                 'stamp_layer','stamp_opacity','stamp_image');
  return jsonb_build_object(
    'no', v_receipt.no,
    'item_name', v_receipt.item_name,
    'accessories', v_receipt.accessories,
    'condition', v_receipt.condition,
    'complaint', v_receipt.complaint,
    'purpose', v_receipt.purpose,
    'received_date', v_receipt.received_date,
    'estimated_done', v_receipt.estimated_done,
    'photo_data', v_receipt.photo_data,
    'status', v_receipt.status,
    'status_history', coalesce(v_receipt.status_history, '[]'::jsonb),
    'estimate_history', coalesce(v_receipt.estimate_history, '[]'::jsonb),
    'notes', v_receipt.notes,
    'client_name', coalesce(v_client_name, ''),
    'client_salutation', coalesce(nullif(btrim(coalesce(v_client_salutation, '')), ''), 'Bapak/Ibu'),
    'client_company_name', v_client_company_name,
    'client_address', v_client_address,
    'client_whatsapp', v_client_whatsapp,
    'sign_available', v_receipt.sign_pin is not null and v_receipt.signed_at is null,
    'signed_name', v_receipt.signed_name,
    'signed_company_name', v_receipt.signed_company_name,
    'signed_at', v_receipt.signed_at,
    'signature_data', v_receipt.signature_data,
    'settings', v_settings
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.get_public_receipt(text) from public;
grant execute on function public.get_public_receipt(text) to anon, authenticated;

-- Cek hasil: jumlah sapaan aktif tampil sebagai NOTICE.
do $$
declare v_salutations bigint;
begin
  select count(*) into v_salutations from public.client_salutations where is_active;
  raise notice 'master sapaan pelanggan: % sapaan aktif', v_salutations;
end $$;
