-- ============================================================
-- GTG COMPUTER — Urutan Item Invoice dan RAB
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Editor Invoice/RAB punya pegangan seret (desktop) dan panah
--   naik/turun (HP). Nomor item otomatis mengikuti urutan.
-- - Urutan disimpan di invoice_items.sort_order dan
--   rab_items.sort_order (10, 20, 30, ...).
-- - Item lama diisi urutan stabil mengikuti created_at lalu id,
--   per dokumen; dokumen lama tidak berubah tampilannya.
-- - RAB tetap tampil berkelompok Perangkat -> Jasa -> Lain-lain;
--   geser item RAB berlaku di dalam kelompok yang sama.
-- - RPC publik Invoice/RAB mengurutkan item sort_order,
--   created_at, id; sapaan, perusahaan/tempat, tanda tangan,
--   dan satuan item invoice dipertahankan.
-- - Sebelum SQL ini dijalankan aplikasi tetap bisa menyimpan
--   dokumen, tetapi memberi peringatan urutan item belum
--   tersimpan permanen.
-- ============================================================

alter table public.invoice_items
  add column if not exists sort_order integer;
alter table public.rab_items
  add column if not exists sort_order integer;

-- Isi urutan item lama yang belum punya sort_order.
with ranked as (
  select id,
         row_number() over (
           partition by invoice_id
           order by created_at, id
         ) * 10 as rn
    from public.invoice_items
)
update public.invoice_items i
   set sort_order = ranked.rn
  from ranked
 where ranked.id = i.id
   and i.sort_order is null;

with ranked as (
  select id,
         row_number() over (
           partition by rab_id
           order by created_at, id
         ) * 10 as rn
    from public.rab_items
)
update public.rab_items i
   set sort_order = ranked.rn
  from ranked
 where ranked.id = i.id
   and i.sort_order is null;

create index if not exists invoice_items_invoice_sort_idx
  on public.invoice_items (invoice_id, sort_order, created_at, id);
create index if not exists rab_items_rab_sort_idx
  on public.rab_items (rab_id, sort_order, created_at, id);

-- ---------- RPC publik mengikuti urutan item ----------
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
           'subtotal', subtotal,
           'sort_order', sort_order
         ) order by sort_order, created_at, id), '[]'::jsonb),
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
           'subtotal', subtotal,
           'sort_order', sort_order
         ) order by sort_order, created_at, id), '[]'::jsonb)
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


-- Cek hasil: item tanpa urutan tampil sebagai NOTICE.
do $$
declare v_missing bigint;
begin
  select (select count(*) from public.invoice_items where sort_order is null)
       + (select count(*) from public.rab_items where sort_order is null)
    into v_missing;
  raise notice 'urutan item dokumen: % item belum punya sort_order', v_missing;
end $$;
