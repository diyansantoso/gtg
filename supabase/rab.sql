-- ============================================================
-- GTG COMPUTER — Menu RAB (Rencana Anggaran Biaya)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
-- ============================================================

create sequence if not exists public.rab_no_seq start with 1;

create table if not exists public.rabs (
  id uuid primary key default gen_random_uuid(),
  no integer not null default nextval('public.rab_no_seq'),
  client_id uuid references public.clients(id) on delete set null,
  title text not null default '',
  issue_date date not null default current_date,
  valid_until date,
  discount numeric(14,0) not null default 0,
  tax_percent numeric(6,2) not null default 0,
  dp_amount numeric(14,0) not null default 0,
  status text not null default 'draft'
    check (status in ('draft', 'terkirim', 'disetujui', 'batal')),
  share_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  share_enabled boolean not null default true,
  notes text,
  invoice_id uuid references public.invoices(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists rabs_no_unique on public.rabs(no);
create index if not exists rabs_client_idx on public.rabs(client_id);

create table if not exists public.rab_items (
  id uuid primary key default gen_random_uuid(),
  rab_id uuid not null references public.rabs(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  group_name text not null default 'perangkat'
    check (group_name in ('perangkat', 'jasa', 'lain')),
  description text not null default '',
  detail text,
  warranty text,
  volume numeric(12,2) not null default 1,
  unit text not null default 'unit',
  unit_price numeric(14,0) not null default 0,
  subtotal numeric(14,0) generated always as (round(volume * unit_price)) stored,
  created_at timestamptz not null default now()
);
create index if not exists rab_items_rab_idx on public.rab_items(rab_id);
alter table public.rab_items add column if not exists warranty text;

-- updated_at otomatis (fungsi set_updated_at sudah ada dari skema utama)
drop trigger if exists trg_rabs_updated on public.rabs;
create trigger trg_rabs_updated before update on public.rabs
  for each row execute function public.set_updated_at();

-- ---------- Keamanan: hanya pengguna login ----------
alter table public.rabs enable row level security;
alter table public.rab_items enable row level security;

drop policy if exists "gtg_kerja_login" on public.rabs;
create policy "gtg_kerja_login" on public.rabs
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_login" on public.rab_items;
create policy "gtg_kerja_login" on public.rab_items
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.rabs to authenticated;
grant select, insert, update, delete on public.rab_items to authenticated;
grant usage, select on sequence public.rab_no_seq to authenticated;

-- ---------- RAB publik (satu-satunya akses anon, via token) ----------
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

-- ---------- Cap seragam RAB & invoice ----------
-- Hanya mengganti nilai bawaan lama; cap kustom pemilik tidak disentuh.
update public.app_settings set value = 'Canggu, Bali'
 where key = 'stamp_bottom' and value = 'Badung • Bali';
update public.app_settings set value = 'G'
 where key = 'stamp_center' and value = 'GTG';


-- ---------- Tanda tangan elektronik + PIN (RAB) ----------
-- Lihat supabase/tanda-tangan-pin.sql untuk RPC tanda tangan lengkap.
alter table public.rabs add column if not exists sign_pin text;
alter table public.rabs add column if not exists signed_name text;
alter table public.rabs add column if not exists signed_at timestamptz;
alter table public.rabs add column if not exists signature_data text;
alter table public.rabs add column if not exists sign_ip text;
alter table public.rabs add column if not exists sign_attempts integer not null default 0;
alter table public.rabs add column if not exists sign_locked_until timestamptz;

-- PIN 6 angka otomatis untuk dokumen baru + isi dokumen lama.
alter table public.invoices
  alter column sign_pin set default lpad(floor(random() * 900000 + 100000)::int::text, 6, '0');
alter table public.rabs
  alter column sign_pin set default lpad(floor(random() * 900000 + 100000)::int::text, 6, '0');

update public.invoices
   set sign_pin = lpad(floor(random() * 900000 + 100000)::int::text, 6, '0')
 where sign_pin is null;
update public.rabs
   set sign_pin = lpad(floor(random() * 900000 + 100000)::int::text, 6, '0')
 where sign_pin is null;


create or replace function public.get_public_rab(p_token text)
returns jsonb as $$
declare
  v_rab public.rabs%rowtype;
  v_items jsonb;
  v_client_name text;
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

  select name, address, whatsapp
    into v_client_name, v_client_address, v_client_whatsapp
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
    'client_whatsapp', v_client_whatsapp,
    'items', v_items,
    'sign_available', v_rab.sign_pin is not null
      and v_rab.signed_at is null and v_rab.status <> 'batal',
    'signed_name', v_rab.signed_name,
    'signed_at', v_rab.signed_at,
    'signature_data', v_rab.signature_data,
    'settings', v_settings
  );
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.get_public_rab(text) from public;
grant execute on function public.get_public_rab(text) to anon, authenticated;
