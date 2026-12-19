-- ============================================================
-- GTG COMPUTER — Nama perusahaan / tempat pelanggan
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
-- PENTING: jalankan file ini PALING TERAKHIR di antara SQL fitur
-- dokumen. Jangan menjalankan ulang SQL lama (logo-upload,
-- garansi-per-item, tanda-terima*, tanda-tangan-pin) sesudahnya,
-- karena definisi RPC lama akan menimpa versi di file ini dan
-- perusahaan/tempat hilang dari tautan publik + tanda tangan.
--
-- clients.name tetap nama orang yang menandatangani.
-- clients.company_name adalah nama perusahaan / tempat opsional
-- (contoh: Villa K Berawa). Data lama TIDAK diubah/ditebak.
--
-- Dokumen belum ditandatangani mengikuti company_name terbaru.
-- Saat tanda tangan disimpan, company_name dibekukan ke
-- signed_company_name pada dokumen; dokumen lama yang sudah
-- ditandatangani tetap tanpa perusahaan/tempat tambahan.
-- ============================================================

alter table public.clients
  add column if not exists company_name text;

alter table public.invoices
  add column if not exists signed_company_name text;
alter table public.rabs
  add column if not exists signed_company_name text;
alter table public.receipts
  add column if not exists signed_company_name text;

-- ---------- Tanda tangan: bekukan perusahaan/tempat ----------
create or replace function public._sign_attempt(
  p_kind text, p_token text, p_pin text,
  p_name text, p_signature text, p_do_sign boolean
)
returns jsonb as $$
declare
  v_id uuid;
  v_client_id uuid;
  v_signed_company_name text;
  v_pin text;
  v_status text;
  v_signed_at timestamptz;
  v_attempts integer;
  v_locked_until timestamptz;
  v_name text := btrim(coalesce(p_name, ''));
  v_ip text;
  v_headers jsonb;
begin
  if p_kind not in ('invoice', 'rab', 'receipt') or p_token is null or length(p_token) < 16 then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'Dokumen tidak ditemukan atau tautan sudah dinonaktifkan.');
  end if;

  if p_kind = 'invoice' then
    select id, client_id, sign_pin, status, signed_at, sign_attempts, sign_locked_until
      into v_id, v_client_id, v_pin, v_status, v_signed_at, v_attempts, v_locked_until
      from public.invoices
     where share_token = p_token and share_enabled = true
     for update;
  elsif p_kind = 'rab' then
    select id, client_id, sign_pin, status, signed_at, sign_attempts, sign_locked_until
      into v_id, v_client_id, v_pin, v_status, v_signed_at, v_attempts, v_locked_until
      from public.rabs
     where share_token = p_token and share_enabled = true
     for update;
  else
    select id, client_id, sign_pin, status, signed_at, sign_attempts, sign_locked_until
      into v_id, v_client_id, v_pin, v_status, v_signed_at, v_attempts, v_locked_until
      from public.receipts
     where share_token = p_token and share_enabled = true
     for update;
  end if;

  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'Dokumen tidak ditemukan atau tautan sudah dinonaktifkan.');
  end if;
  if v_signed_at is not null then
    return jsonb_build_object('ok', false, 'error', 'already_signed',
      'message', 'Dokumen ini sudah ditandatangani dan tidak bisa diubah lagi.');
  end if;
  if v_status = 'batal' then
    return jsonb_build_object('ok', false, 'error', 'cancelled',
      'message', 'Dokumen ini sudah dibatalkan, tidak bisa ditandatangani.');
  end if;
  if v_pin is null then
    return jsonb_build_object('ok', false, 'error', 'no_pin',
      'message', 'PIN tanda tangan belum tersedia. Hubungi GTG Computer.');
  end if;

  -- Kunci sementara setelah 5 kali salah PIN.
  if v_locked_until is not null and v_locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'locked_until', v_locked_until,
      'message', 'Terlalu banyak PIN salah. Coba lagi setelah '
        || to_char(v_locked_until at time zone 'Asia/Makassar', 'HH24:MI')
        || ' WITA, atau hubungi GTG Computer untuk PIN baru.');
  end if;
  if v_locked_until is not null and v_locked_until <= now() then
    v_attempts := 0;
    v_locked_until := null;
  end if;

  if coalesce(p_pin, '') <> v_pin then
    v_attempts := coalesce(v_attempts, 0) + 1;
    if v_attempts >= 5 then
      v_locked_until := now() + interval '15 minutes';
    end if;
    if p_kind = 'invoice' then
      update public.invoices
         set sign_attempts = v_attempts, sign_locked_until = v_locked_until
       where id = v_id;
    elsif p_kind = 'rab' then
      update public.rabs
         set sign_attempts = v_attempts, sign_locked_until = v_locked_until
       where id = v_id;
    else
      update public.receipts
         set sign_attempts = v_attempts, sign_locked_until = v_locked_until
       where id = v_id;
    end if;
    if v_locked_until is not null then
      return jsonb_build_object('ok', false, 'error', 'locked',
        'locked_until', v_locked_until,
        'message', 'PIN salah 5 kali. Tanda tangan terkunci 15 menit. Hubungi GTG Computer bila lupa PIN.');
    end if;
    return jsonb_build_object('ok', false, 'error', 'wrong_pin',
      'attempts_left', 5 - v_attempts,
      'message', 'PIN salah. Sisa percobaan: ' || (5 - v_attempts) || ' kali.');
  end if;

  -- PIN benar.
  if not p_do_sign then
    if p_kind = 'invoice' then
      update public.invoices set sign_attempts = 0, sign_locked_until = null where id = v_id;
    elsif p_kind = 'rab' then
      update public.rabs set sign_attempts = 0, sign_locked_until = null where id = v_id;
    else
      update public.receipts set sign_attempts = 0, sign_locked_until = null where id = v_id;
    end if;
    return jsonb_build_object('ok', true);
  end if;

  if length(v_name) < 2 or length(v_name) > 80 then
    return jsonb_build_object('ok', false, 'error', 'bad_name',
      'message', 'Nama terang wajib diisi (2-80 karakter).');
  end if;
  if p_signature is null
     or p_signature not like 'data:image/png;base64,%'
     or length(p_signature) < 200
     or length(p_signature) > 700000 then
    return jsonb_build_object('ok', false, 'error', 'bad_signature',
      'message', 'Tanda tangan belum terbaca. Silakan coret tanda tangan di kotak yang disediakan.');
  end if;

  -- IP penanda tangan dari header request PostgREST (bila ada).
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip := btrim(split_part(coalesce(
      v_headers ->> 'x-forwarded-for', v_headers ->> 'x-real-ip', ''), ',', 1));
    if v_ip = '' then v_ip := null; end if;
  exception when others then
    v_ip := null;
  end;

  select nullif(btrim(coalesce(company_name, '')), '')
    into v_signed_company_name
    from public.clients where id = v_client_id;

  if p_kind = 'invoice' then
    update public.invoices
       set signed_name = v_name, signed_company_name = v_signed_company_name, signed_at = now(),
           signature_data = p_signature, sign_ip = v_ip,
           sign_attempts = 0, sign_locked_until = null
     where id = v_id and signed_at is null;
  elsif p_kind = 'rab' then
    update public.rabs
       set signed_name = v_name, signed_company_name = v_signed_company_name, signed_at = now(),
           signature_data = p_signature, sign_ip = v_ip,
           sign_attempts = 0, sign_locked_until = null,
           status = 'disetujui'
     where id = v_id and signed_at is null;
  else
    -- Tanda terima: status alur barang tidak berubah oleh tanda tangan.
    update public.receipts
       set signed_name = v_name, signed_company_name = v_signed_company_name, signed_at = now(),
           signature_data = p_signature, sign_ip = v_ip,
           sign_attempts = 0, sign_locked_until = null
     where id = v_id and signed_at is null;
  end if;

  if p_kind = 'invoice' then
    select signed_at into v_signed_at from public.invoices where id = v_id;
  elsif p_kind = 'rab' then
    select signed_at into v_signed_at from public.rabs where id = v_id;
  else
    select signed_at into v_signed_at from public.receipts where id = v_id;
  end if;

  return jsonb_build_object('ok', true,
    'signed_name', v_name, 'signed_company_name', v_signed_company_name, 'signed_at', v_signed_at);
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public._sign_attempt(text, text, text, text, text, boolean) from public;

-- ---------- RPC publik: cek PIN (tanpa menyimpan apa pun) ----------
create or replace function public.verify_sign_pin(p_kind text, p_token text, p_pin text)
returns jsonb as $$
  select public._sign_attempt(p_kind, p_token, p_pin, null, null, false);
$$ language sql security definer set search_path = public;

revoke all on function public.verify_sign_pin(text, text, text) from public;
grant execute on function public.verify_sign_pin(text, text, text) to anon, authenticated;

-- ---------- RPC publik: tanda tangan (PIN dicek ulang di server) ----------
create or replace function public.sign_document(
  p_kind text, p_token text, p_pin text, p_name text, p_signature text
)
returns jsonb as $$
  select public._sign_attempt(p_kind, p_token, p_pin, p_name, p_signature, true);
$$ language sql security definer set search_path = public;

revoke all on function public.sign_document(text, text, text, text, text) from public;
grant execute on function public.sign_document(text, text, text, text, text) to anon, authenticated;

-- ---------- Dokumen publik: nama orang + perusahaan/tempat ----------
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

create or replace function public.get_public_rab(p_token text)
returns jsonb as $$
declare
  v_rab public.rabs%rowtype;
  v_items jsonb;
  v_client_name text;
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

  select name,
         case when v_rab.signed_at is not null
              then v_rab.signed_company_name
              else company_name end,
         address, whatsapp
    into v_client_name, v_client_company_name, v_client_address, v_client_whatsapp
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
  select name,
         case when v_receipt.signed_at is not null
              then v_receipt.signed_company_name
              else company_name end,
         address, whatsapp
    into v_client_name, v_client_company_name, v_client_address, v_client_whatsapp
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
