-- ============================================================
-- GTG COMPUTER — Satuan per item invoice
-- Jalankan SEKALI di Supabase SQL Editor (project gtg),
-- sesudah pelanggan-perusahaan-tempat.sql.
-- Idempoten: aman dijalankan ulang.
--
-- Item invoice kini punya satuan sendiri (pcs/paket/titik/dll)
-- mengikuti katalog Produk/Jasa saat dipilih, sama seperti RAB.
-- Item lama tetap "unit". RPC publik invoice ikut membawa unit
-- (perilaku perusahaan/tempat + tanda tangan dipertahankan).
-- ============================================================

alter table public.invoice_items
  add column if not exists unit text not null default 'unit';

update public.invoice_items
   set unit = 'unit'
 where unit is null or btrim(unit) = '';

-- ---------- RPC publik ikut membawa satuan per item ----------
create or replace function public.get_public_invoice(p_token text)
returns jsonb as $$
declare
  v_invoice public.invoices%rowtype;
  v_items jsonb;
  v_total numeric;
  v_paid numeric;
  v_client_name text;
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

  select name,
         case when v_invoice.signed_at is not null
              then v_invoice.signed_company_name
              else company_name end,
         address, whatsapp
    into v_client_name, v_client_company_name, v_client_address, v_client_whatsapp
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
