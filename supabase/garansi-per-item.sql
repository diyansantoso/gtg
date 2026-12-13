-- ============================================================
-- GTG COMPUTER — Garansi per item (RAB & invoice)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Garansi tidak lagi global: hanya item yang kolom warranty-nya
-- diisi yang bergaransi. Kosong = tidak bergaransi.
-- ============================================================

alter table public.products add column if not exists warranty text;
alter table public.services add column if not exists warranty text;
alter table public.invoice_items add column if not exists warranty text;
alter table public.rab_items add column if not exists warranty text;

-- Hapus janji garansi global lama dari catatan kaki invoice
-- (hanya nilai bawaan lama; catatan kustom pemilik tidak disentuh).
update public.app_settings
   set value = 'Terima kasih atas kepercayaan Anda.'
 where key = 'invoice_footer'
   and value = 'Terima kasih atas kepercayaan Anda. Garansi servis 7 hari sejak tanggal invoice.';

-- ---------- RPC publik ikut membawa garansi per item ----------
create or replace function public.get_public_invoice(p_token text)
returns jsonb as $$
declare
  v_invoice public.invoices%rowtype;
  v_items jsonb;
  v_total numeric;
  v_paid numeric;
  v_client_name text;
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
           'unit_price', unit_price,
           'subtotal', subtotal
         ) order by created_at), '[]'::jsonb),
         coalesce(sum(subtotal), 0)
    into v_items, v_total
    from public.invoice_items
   where invoice_id = v_invoice.id;

  select coalesce(sum(amount), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id;

  select name into v_client_name from public.clients where id = v_invoice.client_id;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_settings
    from public.app_settings
   where key in ('business_name','address','whatsapp','phone','email',
                 'invoice_footer','bank_info','default_paper',
                 'stamp_enabled','stamp_style','stamp_color',
                 'stamp_top','stamp_bottom','stamp_center',
                 'stamp_position','stamp_offset_x','stamp_offset_y','stamp_size',
                 'stamp_layer','stamp_opacity',
                 'document_title','invoice_template');

  return jsonb_build_object(
    'no', v_invoice.no,
    'issue_date', v_invoice.issue_date,
    'due_date', v_invoice.due_date,
    'discount', v_invoice.discount,
    'status', v_invoice.status,
    'notes', v_invoice.notes,
    'client_name', coalesce(v_client_name, ''),
    'items', v_items,
    'items_total', v_total,
    'total', greatest(v_total - v_invoice.discount, 0),
    'paid', v_paid,
    'remaining', greatest(v_total - v_invoice.discount - v_paid, 0),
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
  v_client_address text;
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

  select name, address into v_client_name, v_client_address
    from public.clients where id = v_rab.client_id;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_settings
    from public.app_settings
   where key in ('business_name','address','whatsapp','phone','email',
                 'stamp_enabled','stamp_style','stamp_color',
                 'stamp_top','stamp_bottom','stamp_center',
                 'stamp_position','stamp_offset_x','stamp_offset_y','stamp_size',
                 'stamp_layer','stamp_opacity');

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
    'client_address', v_client_address,
    'items', v_items,
    'settings', v_settings
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.get_public_rab(text) from public;
grant execute on function public.get_public_rab(text) to anon, authenticated;
