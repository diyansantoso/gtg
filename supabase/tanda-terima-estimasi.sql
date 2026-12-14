-- ============================================================
-- GTG COMPUTER — Update Estimasi & Berita Tanda Terima
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Menambah kolom estimate_history (jsonb) di receipts: jejak
-- tiap perubahan estimasi selesai (lama -> baru), alasan wajib
-- (mis. menunggu sparepart), berita untuk pelanggan, dan waktu.
-- Riwayat tampil di dokumen dan tautan publik; pelanggan
-- dikabari via WhatsApp dengan tautan yang sama.
--
-- PENTING: sebelum SQL ini dijalankan, menu Update Estimasi &
-- Berita menolak menyimpan (perubahan tanpa jejak tidak
-- disimpan). Estimasi juga tidak bisa diubah lewat edit biasa.
-- ============================================================

alter table public.receipts
  add column if not exists estimate_history jsonb not null default '[]'::jsonb;

-- Jaga-jaga bila SQL alur belum dijalankan (RPC di bawah memakainya).
alter table public.receipts
  add column if not exists status_history jsonb not null default '[]'::jsonb;

-- Tanda terima publik ikut membawa riwayat estimasi & berita (PIN tetap tidak ikut).
create or replace function public.get_public_receipt(p_token text)
returns jsonb as $$
declare
  v_receipt public.receipts%rowtype;
  v_client_name text;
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
  select name, address, whatsapp
    into v_client_name, v_client_address, v_client_whatsapp
    from public.clients where id = v_receipt.client_id;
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
    'client_address', v_client_address,
    'client_whatsapp', v_client_whatsapp,
    'sign_available', v_receipt.sign_pin is not null and v_receipt.signed_at is null,
    'signed_name', v_receipt.signed_name,
    'signed_at', v_receipt.signed_at,
    'signature_data', v_receipt.signature_data,
    'settings', v_settings
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.get_public_receipt(text) from public;
grant execute on function public.get_public_receipt(text) to anon, authenticated;
