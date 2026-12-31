-- ============================================================
-- GTG COMPUTER — skema tambahan di project Supabase GTG Admin
-- ------------------------------------------------------------
-- ADITIF & IDEMPOTEN: aman dijalankan berulang. File ini TIDAK
-- mengubah/menghapus tabel atau policy existing panel admin
-- (clients, devices, tickets, work_logs, runbooks, reminders).
-- Satu-satunya sentuhan ke tabel existing: menambah kolom
-- clients.is_active bila belum ada.
--
-- Cara pakai: Supabase Dashboard → SQL Editor → New query →
-- tempel SELURUH file ini → Run.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Pelanggan: pakai ulang tabel clients ----------
-- Bila tabel clients belum ada (skema admin belum pernah dijalankan
-- di project ini), buat dengan definisi yang sama persis seperti
-- skema admin GTG. Bila sudah ada, blok ini tidak mengubah apa pun.
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  whatsapp text,
  address text,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.clients enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'clients' and policyname = 'hanya_login'
  ) then
    create policy "hanya_login" on public.clients
      for all using (auth.uid() is not null) with check (auth.uid() is not null);
  end if;
end $$;

alter table public.clients
  add column if not exists is_active boolean not null default true;

-- Nama perusahaan / tempat pelanggan (opsional; name = nama orang).
alter table public.clients
  add column if not exists company_name text;

-- Sapaan formal pelanggan untuk pesan WhatsApp (Bapak/Ibu/Kak/
-- Bapak/Ibu, bawaan Bapak/Ibu). Tanda tangan tetap nama bersih.
alter table public.clients
  add column if not exists salutation text not null default 'Bapak/Ibu';
update public.clients
   set salutation = 'Bapak/Ibu'
 where salutation is null
    or btrim(salutation) not in ('Bapak', 'Ibu', 'Kak', 'Bapak/Ibu');
alter table public.clients alter column salutation set default 'Bapak/Ibu';
alter table public.clients alter column salutation set not null;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'clients_salutation_check'
      and conrelid = 'public.clients'::regclass
  ) then
    alter table public.clients
      add constraint clients_salutation_check
      check (salutation in ('Bapak', 'Ibu', 'Kak', 'Bapak/Ibu'));
  end if;
end $$;

-- ---------- Nomor invoice berurutan (lanjut dari INV/00090) ----------
create sequence if not exists public.invoice_no_seq start with 91;

-- ---------- Pengguna aplikasi ----------
create table if not exists public.profiles (
  id uuid primary key,
  name text not null default '',
  email text not null default '',
  role text not null default 'teknisi' check (role in ('admin', 'teknisi')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Katalog produk & jasa ----------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text,
  category text not null default 'Sparepart',
  sell_price numeric(14,0) not null default 0,
  cost_price numeric(14,0),
  unit text not null default 'pcs',
  track_stock boolean not null default false,
  stock integer not null default 0,
  min_stock integer not null default 0,
  description text,
  warranty text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Catatan pekerjaan harian ----------
-- (work_logs existing adalah log waktu per tiket — tidak dipakai ulang)
create table if not exists public.work_records (
  id uuid primary key default gen_random_uuid(),
  work_date date not null default current_date,
  client_id uuid references public.clients(id) on delete set null,
  job_type text not null default 'Lainnya',
  description text not null default '',
  device text,
  status text not null default 'menunggu' check (status in ('menunggu', 'proses', 'selesai', 'batal')),
  started_at timestamptz,
  completed_at timestamptz,
  service_fee numeric(14,0) not null default 0,
  parts_cost numeric(14,0) not null default 0,
  total numeric(14,0) generated always as (service_fee + parts_cost) stored,
  payment_method text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Papan proses kerja untuk database yang sudah ada (idempoten).
alter table public.work_records add column if not exists started_at timestamptz;
alter table public.work_records add column if not exists completed_at timestamptz;
alter table public.work_records drop constraint if exists work_records_status_check;
alter table public.work_records
  add constraint work_records_status_check
  check (status in ('menunggu', 'proses', 'selesai', 'batal'));
create index if not exists work_records_status_idx
  on public.work_records(status, work_date);

-- ---------- Jadwal pekerjaan ----------
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  description text,
  scheduled_date date not null,
  start_time time,
  duration_minutes integer,
  location text,
  status text not null default 'terjadwal'
    check (status in ('terjadwal', 'selesai', 'batal')),
  work_record_id uuid references public.work_records(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists schedules_scheduled_date_idx
  on public.schedules(scheduled_date);

-- ---------- Invoice ----------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  no integer not null default nextval('public.invoice_no_seq'),
  client_id uuid references public.clients(id) on delete set null,
  work_record_id uuid references public.work_records(id) on delete set null,
  issue_date date not null default current_date,
  due_date date,
  discount numeric(14,0) not null default 0,
  status text not null default 'belum_lunas'
    check (status in ('belum_lunas', 'dp', 'lunas', 'batal')),
  share_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  share_enabled boolean not null default true,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists invoices_no_unique on public.invoices(no);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  description text not null default '',
  detail text,
  warranty text,
  qty numeric(12,2) not null default 1,
  unit_price numeric(14,0) not null default 0,
  subtotal numeric(14,0) generated always as (round(qty * unit_price)) stored,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount numeric(14,0) not null default 0,
  method text not null default 'Tunai',
  paid_at date not null default current_date,
  note text,
  proof_path text,
  proof_name text,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- Instalasi lama: kolom lampiran bukti pembayaran (idempoten).
-- proof_path = path berkas di bucket privat "payment-proofs",
-- proof_name = nama berkas asli saat diunggah. Keduanya opsional.
alter table public.payments add column if not exists proof_path text;
alter table public.payments add column if not exists proof_name text;

-- ---------- Bucket privat bukti pembayaran ----------
-- Bukti hanya untuk pengguna login; TIDAK tampil di tautan invoice
-- publik. Aplikasi membuka berkas lewat signed URL berumur singkat.
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do update set public = false;

drop policy if exists "gtg_kerja_payment_proofs_select" on storage.objects;
create policy "gtg_kerja_payment_proofs_select" on storage.objects
  for select to authenticated using (bucket_id = 'payment-proofs');

drop policy if exists "gtg_kerja_payment_proofs_insert" on storage.objects;
create policy "gtg_kerja_payment_proofs_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'payment-proofs');

drop policy if exists "gtg_kerja_payment_proofs_update" on storage.objects;
create policy "gtg_kerja_payment_proofs_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'payment-proofs')
  with check (bucket_id = 'payment-proofs');

drop policy if exists "gtg_kerja_payment_proofs_delete" on storage.objects;
create policy "gtg_kerja_payment_proofs_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'payment-proofs');

-- ---------- Katalog jasa & pengaturan ----------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(14,0) not null default 0,
  description text,
  warranty text,
  category text not null default 'Jasa',
  unit text not null default 'paket',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Instalasi lama: tambahkan kolom jasa baru bila belum ada (idempoten).
-- Pemilik instalasi yang sudah jalan cukup menjalankan tiga baris ini:
alter table public.services add column if not exists description text;
alter table public.services add column if not exists category text not null default 'Jasa';
alter table public.services add column if not exists unit text not null default 'paket';

-- Garansi per item/katalog (idempoten): kosong = tidak bergaransi.
alter table public.products add column if not exists warranty text;
alter table public.services add column if not exists warranty text;
alter table public.invoice_items add column if not exists warranty text;

create table if not exists public.app_settings (
  key text primary key,
  value text not null default ''
);

-- ---------- updated_at otomatis ----------
-- Memakai fungsi set_updated_at() yang sudah ada dari skema admin;
-- dibuat ulang dengan create or replace agar file ini mandiri.
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_work_records_updated on public.work_records;
create trigger trg_work_records_updated before update on public.work_records
  for each row execute function public.set_updated_at();

drop trigger if exists trg_schedules_updated on public.schedules;
create trigger trg_schedules_updated before update on public.schedules
  for each row execute function public.set_updated_at();

drop trigger if exists trg_invoices_updated on public.invoices;
create trigger trg_invoices_updated before update on public.invoices
  for each row execute function public.set_updated_at();

-- ---------- Helper: apakah pemanggil admin aktif ----------
-- WAJIB PL/pgSQL: body tidak divalidasi terhadap tabel saat fungsi
-- dibuat, jadi aman walau urutan pembuatan berubah.
create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
end;
$$ language plpgsql security definer set search_path = public;

-- ---------- Profil otomatis untuk pengguna baru ----------
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    'teknisi'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created_gtg_kerja on auth.users;
create trigger on_auth_user_created_gtg_kerja
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Stok produk ----------
-- Aturan: stok produk terlacak berkurang saat item masuk invoice yang
-- TIDAK batal, kembali saat item dihapus / invoice dibatalkan, dan
-- berkurang lagi bila invoice batal diaktifkan kembali.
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

-- ---------- Invoice publik (satu-satunya akses anon) ----------
-- Mengembalikan JSON satu invoice berdasarkan token acak, hanya bila
-- share_enabled. Tidak ada policy publik pada tabel mana pun dan
-- tidak ada cara menelusuri daftar invoice dari fungsi ini.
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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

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

-- ============================================================
-- KEAMANAN (RLS) — tabel baru saja; policy existing tidak disentuh
-- ============================================================
alter table public.profiles      enable row level security;
alter table public.products      enable row level security;
alter table public.work_records  enable row level security;
alter table public.schedules     enable row level security;
alter table public.invoices      enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments      enable row level security;
alter table public.services      enable row level security;
alter table public.app_settings  enable row level security;

-- Operasional: pengguna login boleh baca/tulis.
drop policy if exists "gtg_kerja_login" on public.products;
create policy "gtg_kerja_login" on public.products
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_login" on public.work_records;
create policy "gtg_kerja_login" on public.work_records
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_schedules_all" on public.schedules;
create policy "gtg_kerja_schedules_all" on public.schedules
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_login" on public.invoices;
create policy "gtg_kerja_login" on public.invoices
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_login" on public.invoice_items;
create policy "gtg_kerja_login" on public.invoice_items
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_login" on public.payments;
create policy "gtg_kerja_login" on public.payments
  for all to authenticated using (true) with check (true);

drop policy if exists "gtg_kerja_login" on public.services;
create policy "gtg_kerja_login" on public.services
  for all to authenticated using (true) with check (true);

-- Profil: semua pengguna login boleh membaca; hanya admin mengubah.
drop policy if exists "gtg_kerja_profiles_baca" on public.profiles;
create policy "gtg_kerja_profiles_baca" on public.profiles
  for select to authenticated using (true);

drop policy if exists "gtg_kerja_profiles_admin" on public.profiles;
create policy "gtg_kerja_profiles_admin" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gtg_kerja_profiles_admin_insert" on public.profiles;
create policy "gtg_kerja_profiles_admin_insert" on public.profiles
  for insert to authenticated with check (public.is_admin());

drop policy if exists "gtg_kerja_profiles_admin_delete" on public.profiles;
create policy "gtg_kerja_profiles_admin_delete" on public.profiles
  for delete to authenticated using (public.is_admin());

-- Pengaturan: pengguna login boleh membaca; hanya admin mengubah.
drop policy if exists "gtg_kerja_settings_baca" on public.app_settings;
create policy "gtg_kerja_settings_baca" on public.app_settings
  for select to authenticated using (true);

drop policy if exists "gtg_kerja_settings_admin" on public.app_settings;
create policy "gtg_kerja_settings_admin" on public.app_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Seed: katalog jasa (idempotent) ----------
insert into public.services (name, price, description, category, unit, sort_order)
select v.name, v.price, v.description, v.category, v.unit, v.sort_order
from (values
  ('Instal Ulang Basic', 50000, 'Instal Windows + driver.', 'Instalasi', 'paket', 1),
  ('Instal Ulang Standar', 100000, 'Windows + Office + aplikasi harian.', 'Instalasi', 'paket', 2),
  ('Instal Ulang Lengkap', 150000, 'Windows + Office + backup/restore data + optimasi.', 'Instalasi', 'paket', 3),
  ('Add-on Software Design', 50000, 'Tambahan instalasi software desain.', 'Instalasi', 'paket', 4),
  ('Home Service (> 6 km)', 25000, 'Biaya kunjungan home service di atas 6 km.', 'Service', 'kunjungan', 5)
) as v(name, price, description, category, unit, sort_order)
where not exists (select 1 from public.services s where s.name = v.name);

-- ---------- Seed: pengaturan usaha (idempotent) ----------
insert into public.app_settings (key, value) values
  ('business_name', 'GTG COMPUTER'),
  ('tagline', 'IT Support Canggu, Bali'),
  ('address', 'Jl. Bima Sena, Badung, Bali'),
  ('whatsapp', '0856-1630-990'),
  ('phone', '085738127969'),
  ('email', 'admin@gtgcomputer.my.id'),
  ('invoice_footer', 'Terima kasih atas kepercayaan Anda.'),
  ('bank_info', ''),
  ('bank_name', ''),
  ('bank_account', ''),
  ('bank_holder', ''),
  ('stamp_image', ''),
  ('kop_design', 'd'),
  ('kop_show_logo', 'true'),
  ('kop_show_tagline', 'true'),
  ('kop_show_address', 'false'),
  ('kop_show_whatsapp', 'true'),
  ('kop_show_phone', 'false'),
  ('kop_show_email', 'false'),
  ('registration_open', 'true'),
  ('default_paper', 'A5'),
  ('stamp_enabled', 'true'),
  ('stamp_style', 'klasik'),
  ('stamp_color', '#2563EB'),
  ('stamp_top', 'GTG COMPUTER'),
  ('stamp_bottom', 'Canggu, Bali'),
  ('stamp_center', 'G'),
  ('stamp_position', 'kiri'),
  ('stamp_offset_x', '0'),
  ('stamp_offset_y', '0'),
  ('stamp_size', '112'),
  ('stamp_layer', 'depan'),
  ('stamp_opacity', '0.85'),
  ('document_title', 'INVOICE'),
  ('invoice_template', 'klasik')
on conflict (key) do nothing;

-- ============================================================
-- Setelah SQL ini: daftar akun di aplikasi, lalu jadikan admin:
--   update public.profiles set role = 'admin'
--   where email = 'email-anda@contoh.com';
-- ============================================================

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



-- ============================================================
-- GTG COMPUTER — Tanda tangan elektronik + PIN (invoice & RAB)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Cara kerja:
-- * Setiap invoice/RAB punya PIN 6 angka otomatis. PIN hanya
--   tampil di halaman detail (pengguna login) untuk dikirim ke
--   pelanggan via WhatsApp bersama tautan publik. PIN TIDAK
--   pernah dikirim ke halaman publik.
-- * Melihat dokumen dari tautan publik TIDAK perlu PIN.
-- * PIN hanya diminta saat pelanggan mau menandatangani.
-- * Verifikasi PIN dan penyimpanan tanda tangan dilakukan di
--   server (RPC security definer), bukan hanya di browser.
-- * Salah PIN 5 kali -> terkunci 15 menit.
-- * Sekali ditandatangani, terkunci: tidak bisa diubah lagi.
--   RAB otomatis berstatus Disetujui; invoice tercatat diterima
--   pelanggan. Waktu, nama, dan IP penanda tangan dicatat.
--
-- Catatan PIN: PIN disimpan apa adanya (bukan hash) karena PIN
-- harus bisa ditampilkan lagi di halaman detail untuk dikirim
-- ulang ke pelanggan. Kolomnya hanya bisa dibaca pengguna login
-- (RLS tabel invoices/rabs); RPC publik tidak pernah
-- mengembalikannya.
-- ============================================================

-- ---------- Kolom tanda tangan + PIN ----------
alter table public.invoices add column if not exists sign_pin text;
alter table public.invoices add column if not exists signed_name text;
alter table public.invoices add column if not exists signed_company_name text;
alter table public.invoices add column if not exists signed_at timestamptz;
alter table public.invoices add column if not exists signature_data text;
alter table public.invoices add column if not exists sign_ip text;
alter table public.invoices add column if not exists sign_attempts integer not null default 0;
alter table public.invoices add column if not exists sign_locked_until timestamptz;

alter table public.rabs add column if not exists sign_pin text;
alter table public.rabs add column if not exists signed_name text;
alter table public.rabs add column if not exists signed_company_name text;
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

-- ---------- Inti verifikasi PIN + tanda tangan (internal) ----------
-- p_do_sign = false: hanya cek PIN.
-- p_do_sign = true : cek PIN lalu simpan tanda tangan (terkunci).
create or replace function public._sign_attempt(
  p_kind text, p_token text, p_pin text,
  p_name text, p_signature text, p_do_sign boolean
)
returns jsonb as $$
declare
  v_id uuid;
  v_pin text;
  v_status text;
  v_signed_at timestamptz;
  v_attempts integer;
  v_locked_until timestamptz;
  v_name text := btrim(coalesce(p_name, ''));
  v_ip text;
  v_headers jsonb;
begin
  if p_kind not in ('invoice', 'rab') or p_token is null or length(p_token) < 16 then
    return jsonb_build_object('ok', false, 'error', 'not_found',
      'message', 'Dokumen tidak ditemukan atau tautan sudah dinonaktifkan.');
  end if;

  if p_kind = 'invoice' then
    select id, sign_pin, status, signed_at, sign_attempts, sign_locked_until
      into v_id, v_pin, v_status, v_signed_at, v_attempts, v_locked_until
      from public.invoices
     where share_token = p_token and share_enabled = true
     for update;
  else
    select id, sign_pin, status, signed_at, sign_attempts, sign_locked_until
      into v_id, v_pin, v_status, v_signed_at, v_attempts, v_locked_until
      from public.rabs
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
    else
      update public.rabs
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
    else
      update public.rabs set sign_attempts = 0, sign_locked_until = null where id = v_id;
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

  if p_kind = 'invoice' then
    update public.invoices
       set signed_name = v_name, signed_at = now(),
           signature_data = p_signature, sign_ip = v_ip,
           sign_attempts = 0, sign_locked_until = null
     where id = v_id and signed_at is null;
  else
    update public.rabs
       set signed_name = v_name, signed_at = now(),
           signature_data = p_signature, sign_ip = v_ip,
           sign_attempts = 0, sign_locked_until = null,
           status = 'disetujui'
     where id = v_id and signed_at is null;
  end if;

  if p_kind = 'invoice' then
    select signed_at into v_signed_at from public.invoices where id = v_id;
  else
    select signed_at into v_signed_at from public.rabs where id = v_id;
  end if;

  return jsonb_build_object('ok', true,
    'signed_name', v_name, 'signed_at', v_signed_at);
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

-- ---------- RPC publik dokumen: ikut membawa status tanda tangan ----------
-- PIN tidak pernah ikut. Melihat dokumen tidak perlu PIN.
create or replace function public.get_public_invoice(p_token text)
returns jsonb as $$
declare
  v_invoice public.invoices%rowtype;
  v_items jsonb;
  v_total numeric;
  v_paid numeric;
  v_client_name text;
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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

  select name, address, whatsapp
    into v_client_name, v_client_address, v_client_whatsapp
    from public.clients where id = v_invoice.client_id;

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


-- ============================================================
-- GTG COMPUTER — Menu Tanda Terima Barang
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Tanda terima untuk barang titipan pelanggan (laptop, printer,
-- dll): nomor TT otomatis, kondisi/kelengkapan/keluhan tercatat,
-- foto barang opsional, tautan publik + PIN tanda tangan penyerah
-- seperti invoice/RAB. Status: diterima -> proses ->
-- siap_diambil -> sudah_diambil.
-- ============================================================

create sequence if not exists public.receipt_no_seq start with 1;

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  no integer not null default nextval('public.receipt_no_seq'),
  client_id uuid references public.clients(id) on delete set null,
  item_name text not null default '',
  accessories text,
  condition text,
  complaint text,
  purpose text,
  received_date date not null default current_date,
  estimated_done date,
  photo_data text,
  status text not null default 'diterima'
    check (status in ('diterima', 'proses', 'siap_diambil', 'sudah_diambil')),
  share_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  share_enabled boolean not null default true,
  notes text,
  sign_pin text default lpad(floor(random() * 900000 + 100000)::int::text, 6, '0'),
  signed_name text,
  signed_at timestamptz,
  signature_data text,
  sign_ip text,
  sign_attempts integer not null default 0,
  sign_locked_until timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Bila tabel sudah ada dari percobaan sebelumnya, lengkapi kolomnya.
alter table public.receipts add column if not exists accessories text;
alter table public.receipts add column if not exists condition text;
alter table public.receipts add column if not exists complaint text;
alter table public.receipts add column if not exists purpose text;
alter table public.receipts add column if not exists estimated_done date;
alter table public.receipts add column if not exists photo_data text;
alter table public.receipts add column if not exists notes text;
alter table public.receipts add column if not exists sign_pin text;
alter table public.receipts add column if not exists signed_name text;
alter table public.receipts add column if not exists signed_company_name text;
alter table public.receipts add column if not exists signed_at timestamptz;
alter table public.receipts add column if not exists signature_data text;
alter table public.receipts add column if not exists sign_ip text;
alter table public.receipts add column if not exists sign_attempts integer not null default 0;
alter table public.receipts add column if not exists sign_locked_until timestamptz;
alter table public.receipts
  alter column sign_pin set default lpad(floor(random() * 900000 + 100000)::int::text, 6, '0');
update public.receipts
   set sign_pin = lpad(floor(random() * 900000 + 100000)::int::text, 6, '0')
 where sign_pin is null;

create unique index if not exists receipts_no_unique on public.receipts(no);
create index if not exists receipts_client_idx on public.receipts(client_id);
create index if not exists receipts_status_idx on public.receipts(status);

drop trigger if exists trg_receipts_updated on public.receipts;
create trigger trg_receipts_updated before update on public.receipts
  for each row execute function public.set_updated_at();

-- ---------- Keamanan: hanya pengguna login ----------
alter table public.receipts enable row level security;
drop policy if exists "gtg_kerja_login" on public.receipts;
create policy "gtg_kerja_login" on public.receipts
  for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.receipts to authenticated;
grant usage, select on sequence public.receipt_no_seq to authenticated;

-- ---------- Tanda terima publik (akses anon via token) ----------
-- PIN tidak pernah ikut. Melihat dokumen tidak perlu PIN.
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

-- ---------- PIN tanda tangan diperluas ke tanda terima ----------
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


-- ---------- RPC publik invoice/RAB: cap unggahan + pembayaran ikut ----------
-- ---------- RPC publik dokumen: ikut membawa status tanda tangan ----------
-- PIN tidak pernah ikut. Melihat dokumen tidak perlu PIN.
create or replace function public.get_public_invoice(p_token text)
returns jsonb as $$
declare
  v_invoice public.invoices%rowtype;
  v_items jsonb;
  v_total numeric;
  v_paid numeric;
  v_client_name text;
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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

  select name, address, whatsapp
    into v_client_name, v_client_address, v_client_whatsapp
    from public.clients where id = v_invoice.client_id;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_settings
    from public.app_settings
   where key in ('business_name','address','whatsapp','phone','email',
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

-- ---------- Logo kop unggahan + kunci kop di tautan publik ----------
-- Logo kop unggahan sendiri + kunci kop surat di tautan publik (idempoten).
-- logo_image menyimpan data URL PNG logo (dikosongkan = logo bawaan);
-- gambar dikompres otomatis di browser sebelum disimpan (maks 512px).
-- RPC publik diperbarui agar logo unggahan, tagline, pilihan desain kop,
-- dan switch tampil/sembunyi ikut tampil di tautan publik Invoice/RAB/
-- Tanda Terima. Aplikasi tetap jalan sebelum SQL ini: logo tampil di
-- layar login/dokumen internal, tautan publik memakai logo bawaan
-- sampai SQL ini dijalankan sekali di Supabase SQL Editor project gtg.
insert into public.app_settings (key, value) values
  ('logo_image', '')
on conflict (key) do nothing;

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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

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

-- ============================================================
-- GTG COMPUTER — Alur Tanda Terima (riwayat perjalanan barang)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Menambah kolom status_history (jsonb) di receipts: catatan
-- waktu tiap perubahan status Diterima -> Proses ->
-- Siap Diambil/Diantar -> Sudah Diambil. Riwayat tampil di
-- dokumen dan tautan publik pelanggan. Aplikasi tetap jalan
-- sebelum SQL ini (status tetap bisa diubah, riwayat menyusul
-- tercatat setelah kolom ada).
-- ============================================================

alter table public.receipts
  add column if not exists status_history jsonb not null default '[]'::jsonb;

-- Tanda terima lama: isi riwayat awal dari status + waktu dibuat.
update public.receipts
   set status_history = jsonb_build_array(
         jsonb_build_object('status', status, 'at', created_at))
 where status_history is null
    or status_history = '[]'::jsonb;

-- Tanda terima publik ikut membawa riwayat (PIN tetap tidak ikut).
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


-- ---------- Bot Telegram pelanggan ----------
-- ============================================================
-- Bot Telegram pelanggan GTG COMPUTER (cek tanda terima/invoice/RAB)
-- Jalankan SEKALI di Supabase SQL Editor project gtg. Idempoten:
-- aman dijalankan ulang. Panduan lengkap: docs/telegram-bot.md
--
-- Dua tabel kecil milik bot sendiri:
-- - telegram_bot_pending  : dokumen yang menunggu PIN per chat
-- - telegram_bot_sessions : dokumen terverifikasi PIN per chat,
--   untuk tombol Cek Lagi/Riwayat dan notifikasi status berubah.
--
-- Kedua tabel TERKUNCI (RLS aktif, tanpa policy/grant untuk anon
-- maupun pengguna login). Hanya server aplikasi (service role di
-- Vercel) yang bisa membaca/menulisnya. Bot hanya MEMBACA tabel
-- dokumen yang sudah ada; tidak mengubah data pelanggan.
-- ============================================================

create table if not exists public.telegram_bot_pending (
  chat_id bigint primary key,
  kind text check (kind in ('invoice', 'rab', 'receipt')),
  doc_token text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_bot_sessions (
  session_key text primary key,
  chat_id bigint not null,
  kind text not null check (kind in ('invoice', 'rab', 'receipt')),
  doc_token text not null,
  last_status text,
  last_estimated_done date,
  notify boolean not null default true,
  verified_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chat_id, kind, doc_token)
);

create index if not exists telegram_bot_sessions_doc_idx
  on public.telegram_bot_sessions (kind, doc_token);

alter table public.telegram_bot_pending enable row level security;
alter table public.telegram_bot_sessions enable row level security;

-- Tanpa policy/grant: anon dan pengguna login tidak bisa mengakses.
-- Service role (server Vercel) melewati RLS untuk keperluan bot.
revoke all on public.telegram_bot_pending from anon, authenticated;
revoke all on public.telegram_bot_sessions from anon, authenticated;

-- ============================================================
-- GTG COMPUTER — Keamanan pendaftaran: persetujuan admin
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang.
--
-- Masalah sebelumnya: siapa pun yang mendaftar langsung menjadi
-- Teknisi AKTIF dan RLS mengizinkan semua pengguna login membaca/
-- menulis seluruh data usaha.
--
-- Setelah SQL ini:
-- - Akun yang mendaftar sendiri berstatus 'menunggu' dan TIDAK
--   bisa membaca/menulis data usaha apa pun (RLS menolak di
--   database, bukan hanya disembunyikan di tampilan). Akun
--   menunggu hanya bisa membaca profilnya sendiri.
-- - Admin mengaktifkan dari menu Pengguna di aplikasi; barulah
--   akun berstatus 'aktif' dan boleh memakai aplikasi.
-- - Admin juga bisa menonaktifkan ('nonaktif') kapan pun.
-- - Akun yang SUDAH ada saat SQL ini dijalankan (termasuk admin
--   Diyan) tetap aktif persis seperti sebelumnya, tidak terkunci.
--   PENTING: periksa menu Pengguna setelah menjalankan SQL ini —
--   bila ada akun asing yang terlanjur terdaftar SEBELUM SQL ini,
--   akun itu ikut berstatus aktif; nonaktifkan dari menu Pengguna.
-- - Pengguna yang dibuat admin sendiri lewat menu Pengguna
--   langsung aktif (dibuat oleh admin, bukan daftar sendiri).
-- - Tautan publik invoice/RAB/tanda terima (token + PIN) dan bot
--   Telegram pelanggan TIDAK berubah.
-- ============================================================

-- ---------- Kolom status persetujuan ----------
alter table public.profiles
  add column if not exists approval_status text;

-- Akun lama: aktif bila is_active, nonaktif bila tidak. Hanya
-- mengisi yang belum punya status valid, jadi menjalankan ulang
-- SQL ini tidak mengubah keputusan admin yang sudah ada.
update public.profiles
   set approval_status = case when is_active then 'aktif' else 'nonaktif' end
 where approval_status is null
    or approval_status not in ('menunggu', 'aktif', 'nonaktif');

-- is_active selalu sinkron dengan approval_status.
update public.profiles
   set is_active = (approval_status = 'aktif')
 where is_active is distinct from (approval_status = 'aktif');

alter table public.profiles
  alter column approval_status set default 'menunggu';
alter table public.profiles
  alter column approval_status set not null;
-- Baris profil baru (di luar trigger) juga mulai tidak aktif.
alter table public.profiles
  alter column is_active set default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_approval_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_approval_status_check
      check (approval_status in ('menunggu', 'aktif', 'nonaktif'));
  end if;
end $$;

create index if not exists profiles_approval_status_idx
  on public.profiles (approval_status, created_at);

-- ---------- Helper: akun aktif / admin aktif ----------
-- security definer agar RLS bisa memeriksa profiles tanpa rekursi.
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

-- ---------- Profil otomatis: pendaftar baru MENUNGGU ----------
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, role, is_active, approval_status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    'teknisi',
    false,
    'menunggu'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created_gtg_kerja on auth.users;
create trigger on_auth_user_created_gtg_kerja
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- RLS tabel usaha: hanya akun AKTIF ----------
-- Grant ke role authenticated tetap ada (akun aktif memakainya),
-- tetapi RLS menolak baris apa pun untuk akun menunggu/nonaktif,
-- termasuk lewat API langsung di luar aplikasi.
do $$
declare
  t text;
begin
  foreach t in array array[
    'clients', 'products', 'work_records', 'schedules',
    'invoices', 'invoice_items', 'payments', 'services',
    'rabs', 'rab_items', 'receipts'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists "gtg_kerja_login" on public.%I', t);
      execute format('drop policy if exists "hanya_login" on public.%I', t);
      execute format('drop policy if exists "gtg_kerja_schedules_all" on public.%I', t);
      execute format('drop policy if exists "gtg_kerja_approved" on public.%I', t);
      execute format(
        'create policy "gtg_kerja_approved" on public.%I '
        || 'for all to authenticated '
        || 'using (public.is_approved()) with check (public.is_approved())', t);
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    end if;
  end loop;
end $$;

-- ---------- Profil: baca diri sendiri / sesama akun aktif ----------
-- Akun menunggu hanya melihat profilnya sendiri (untuk layar
-- menunggu persetujuan). Mengubah profil hanya admin aktif.
alter table public.profiles enable row level security;

drop policy if exists "gtg_kerja_profiles_baca" on public.profiles;
create policy "gtg_kerja_profiles_baca" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_approved());

drop policy if exists "gtg_kerja_profiles_admin" on public.profiles;
create policy "gtg_kerja_profiles_admin" on public.profiles
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gtg_kerja_profiles_admin_insert" on public.profiles;
create policy "gtg_kerja_profiles_admin_insert" on public.profiles
  for insert to authenticated with check (public.is_admin());

drop policy if exists "gtg_kerja_profiles_admin_delete" on public.profiles;
create policy "gtg_kerja_profiles_admin_delete" on public.profiles
  for delete to authenticated using (public.is_admin());

grant select, insert, update, delete on public.profiles to authenticated;

-- ---------- Pengaturan usaha: baca akun aktif, ubah admin ----------
do $$
begin
  if to_regclass('public.app_settings') is not null then
    alter table public.app_settings enable row level security;
    drop policy if exists "gtg_kerja_settings_baca" on public.app_settings;
    create policy "gtg_kerja_settings_baca" on public.app_settings
      for select to authenticated using (public.is_approved());
    drop policy if exists "gtg_kerja_settings_admin" on public.app_settings;
    create policy "gtg_kerja_settings_admin" on public.app_settings
      for all to authenticated
      using (public.is_admin()) with check (public.is_admin());
    grant select, insert, update, delete on public.app_settings to authenticated;
  end if;
end $$;

-- ---------- Bukti pembayaran (storage): hanya akun aktif ----------
do $$
begin
  if to_regclass('storage.objects') is not null then
    drop policy if exists "gtg_kerja_payment_proofs_select" on storage.objects;
    create policy "gtg_kerja_payment_proofs_select" on storage.objects
      for select to authenticated
      using (bucket_id = 'payment-proofs' and public.is_approved());
    drop policy if exists "gtg_kerja_payment_proofs_insert" on storage.objects;
    create policy "gtg_kerja_payment_proofs_insert" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'payment-proofs' and public.is_approved());
    drop policy if exists "gtg_kerja_payment_proofs_update" on storage.objects;
    create policy "gtg_kerja_payment_proofs_update" on storage.objects
      for update to authenticated
      using (bucket_id = 'payment-proofs' and public.is_approved())
      with check (bucket_id = 'payment-proofs' and public.is_approved());
    drop policy if exists "gtg_kerja_payment_proofs_delete" on storage.objects;
    create policy "gtg_kerja_payment_proofs_delete" on storage.objects
      for delete to authenticated
      using (bucket_id = 'payment-proofs' and public.is_approved());
  end if;
end $$;

-- ============================================================
-- Pemulihan darurat (bila tidak ada admin aktif sama sekali,
-- jalankan manual dengan email admin yang benar):
--   update public.profiles
--      set role = 'admin', approval_status = 'aktif', is_active = true
--    where email = 'email-admin@contoh.com';
-- ============================================================

-- ============================================================
-- GTG COMPUTER — Saklar pendaftaran publik
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, pilihan saklar yang sudah
-- diatur admin TIDAK ditimpa.
--
-- Cara kerja:
-- - Keadaan saklar disimpan di app_settings kunci
--   'registration_open' ('true' terbuka / 'false' tertutup),
--   diatur admin dari menu Pengaturan di aplikasi.
-- - Bawaan TERBUKA (keadaan semula). Diyan yang menutupnya
--   dari saklar Pengaturan bila ingin.
-- - Aplikasi sudah menegakkan saklar ini di server
--   (app/api/register) SEBELUM SQL ini dijalankan. SQL ini
--   menambah pengaman di database: trigger menolak baris
--   auth.users baru saat saklar tertutup, jadi signUp langsung
--   ke API Supabase (melewati aplikasi) pun ditolak.
-- - Pengguna yang dibuat ADMIN dari menu Pengguna tetap bisa
--   dibuat saat saklar tertutup: aplikasi memberi izin sekali
--   pakai di tabel registration_allowances (berlaku 10 menit,
--   hangus setelah dipakai) sebelum membuat pengguna.
-- - Login dan akun lama TIDAK terpengaruh sama sekali.
-- - Catatan: membuat pengguna manual dari dashboard Supabase
--   saat saklar tertutup akan ikut ditolak trigger. Pakai menu
--   Pengguna di aplikasi, atau buka saklarnya sebentar.
-- ============================================================

-- ---------- Kunci saklar: bawaan terbuka ----------
-- app_settings dibuat skema utama; jaga-jaga bila belum ada.
create table if not exists public.app_settings (
  key text primary key,
  value text not null default ''
);

insert into public.app_settings (key, value)
values ('registration_open', 'true')
on conflict (key) do nothing;

-- ---------- Izin sekali pakai untuk pengguna buatan admin ----------
create table if not exists public.registration_allowances (
  email text primary key,
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  created_at timestamptz not null default now()
);

-- Hanya server (service role) yang boleh menyentuh tabel ini.
alter table public.registration_allowances enable row level security;
revoke all on public.registration_allowances from anon, authenticated;

-- ---------- Trigger: tolak akun baru saat saklar tertutup ----------
create or replace function public.enforce_registration_open()
returns trigger as $$
declare
  v_open text;
  v_allowed text;
begin
  select value into v_open
    from public.app_settings
   where key = 'registration_open';

  -- Kunci belum ada / bukan 'false' = terbuka (keadaan semula).
  if v_open is distinct from 'false' then
    return new;
  end if;

  -- Tertutup: hanya lolos bila admin baru saja memberi izin
  -- sekali pakai untuk email ini (menu Pengguna di aplikasi).
  delete from public.registration_allowances
   where email = lower(coalesce(new.email, ''))
     and expires_at > now()
  returning email into v_allowed;

  if v_allowed is not null then
    return new;
  end if;

  -- Bersihkan izin kedaluwarsa email ini sekalian.
  delete from public.registration_allowances
   where email = lower(coalesce(new.email, ''))
     and expires_at <= now();

  raise exception 'Pendaftaran publik ditutup oleh admin GTG COMPUTER.';
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_registration_gate on auth.users;
create trigger on_auth_user_registration_gate
  before insert on auth.users
  for each row execute function public.enforce_registration_open();

-- ============================================================
-- GTG COMPUTER — Batas teknisi: data buatan sendiri saja
-- Jalankan SEKALI di Supabase SQL Editor (project gtg): tempel
-- SELURUH isi file, klik Run. Bila muncul peringatan
-- "Potential issues", pilih "Run and enable RLS".
-- Idempoten: aman dijalankan ulang.
--
-- Setelah SQL ini:
-- - Teknisi hanya bisa melihat/mengubah data buatannya sendiri
--   (created_by = dirinya): invoice, RAB, tanda terima,
--   pekerjaan, jadwal, produk, dan jasa — termasuk item,
--   pembayaran, dan berkas bukti pembayaran invoice-nya.
-- - Admin melihat dan mengelola semuanya.
-- - Data lama tanpa created_by hanya terlihat admin.
-- - Akun menunggu/nonaktif tetap tidak bisa mengakses apa pun.
-- - Pelanggan (clients) diatur bagian teknisi-pelanggan-profil
--   di akhir file ini: teknisi hanya pelanggan buatannya sendiri.
-- - Tautan publik token+PIN dan bot Telegram tidak berubah
--   (keduanya lewat fungsi server, bukan RLS pengguna).
-- Aplikasi sudah menyaring tampilan sebelum SQL ini dijalankan;
-- SQL ini menegakkannya di database termasuk lewat API langsung.
-- ============================================================

-- ---------- Status persetujuan (jaga-jaga bila SQL keamanan
-- pendaftaran belum dijalankan; tidak mengubah keputusan admin) --
alter table public.profiles
  add column if not exists approval_status text;

update public.profiles
   set approval_status = case when is_active then 'aktif' else 'nonaktif' end
 where approval_status is null
    or approval_status not in ('menunggu', 'aktif', 'nonaktif');

-- ---------- Helper akun aktif / admin aktif ----------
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

-- ---------- Helper kepemilikan data ----------
-- Admin: semua. Teknisi aktif: hanya created_by = dirinya.
-- created_by kosong (data lama) = hanya admin.
create or replace function public.own_data(p_created_by uuid)
returns boolean as $$
begin
  return public.is_admin()
      or (public.is_approved() and p_created_by is not null and p_created_by = auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.own_data(uuid) from public;
grant execute on function public.own_data(uuid) to authenticated;

-- ---------- Kolom created_by katalog (baru) + indeks ----------
do $$
declare t text;
begin
  foreach t in array array[
    'invoices', 'rabs', 'receipts', 'work_records', 'schedules',
    'products', 'services', 'payments'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists created_by uuid', t);
      execute format('create index if not exists %I on public.%I (created_by)', t || '_created_by_idx', t);
    end if;
  end loop;
end $$;

-- ---------- Bersihkan SEMUA policy lama di tabel terbatas ----
-- Policy permissive lama yang tertinggal akan meng-OR-kan akses
-- (teknisi tetap bisa lihat semua), jadi semuanya dibuang lalu
-- dibuat ulang hanya policy kepemilikan di bawah.
do $$
declare r record; t text;
begin
  foreach t in array array[
    'invoices', 'invoice_items', 'payments',
    'rabs', 'rab_items', 'receipts',
    'work_records', 'schedules', 'products', 'services'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      for r in select policyname from pg_policies
                where schemaname = 'public' and tablename = t loop
        execute format('drop policy if exists %I on public.%I', r.policyname, t);
      end loop;
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on public.%I from anon', t);
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    end if;
  end loop;
end $$;

-- ---------- Policy kepemilikan: tabel ber-created_by ----------
do $$
declare t text;
begin
  foreach t in array array[
    'invoices', 'rabs', 'receipts', 'work_records', 'schedules',
    'products', 'services'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'create policy "gtg_kerja_milik_sendiri" on public.%I '
        || 'for all to authenticated '
        || 'using (public.own_data(created_by)) '
        || 'with check (public.own_data(created_by))', t);
    end if;
  end loop;
end $$;

-- ---------- Policy item & pembayaran: ikut dokumen induk ----
do $$
begin
  if to_regclass('public.invoice_items') is not null
     and to_regclass('public.invoices') is not null then
    create policy "gtg_kerja_milik_sendiri" on public.invoice_items
      for all to authenticated
      using (exists (
        select 1 from public.invoices i
        where i.id = invoice_items.invoice_id and public.own_data(i.created_by)
      ))
      with check (exists (
        select 1 from public.invoices i
        where i.id = invoice_items.invoice_id and public.own_data(i.created_by)
      ));
  end if;

  if to_regclass('public.payments') is not null
     and to_regclass('public.invoices') is not null then
    create policy "gtg_kerja_milik_sendiri" on public.payments
      for all to authenticated
      using (exists (
        select 1 from public.invoices i
        where i.id = payments.invoice_id and public.own_data(i.created_by)
      ))
      with check (exists (
        select 1 from public.invoices i
        where i.id = payments.invoice_id and public.own_data(i.created_by)
      ));
  end if;

  if to_regclass('public.rab_items') is not null
     and to_regclass('public.rabs') is not null then
    create policy "gtg_kerja_milik_sendiri" on public.rab_items
      for all to authenticated
      using (exists (
        select 1 from public.rabs r
        where r.id = rab_items.rab_id and public.own_data(r.created_by)
      ))
      with check (exists (
        select 1 from public.rabs r
        where r.id = rab_items.rab_id and public.own_data(r.created_by)
      ));
  end if;
end $$;

-- ---------- Bukti pembayaran (storage): ikut invoice induk --
-- Path berkas: "<invoice_id>/<nama-berkas>".
create or replace function public.can_access_payment_proof(p_name text)
returns boolean as $$
declare
  v_invoice_id uuid;
begin
  if p_name is null or p_name !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/' then
    return public.is_admin();
  end if;
  v_invoice_id := split_part(p_name, '/', 1)::uuid;
  return exists (
    select 1 from public.invoices i
    where i.id = v_invoice_id and public.own_data(i.created_by)
  );
exception when others then
  return public.is_admin();
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.can_access_payment_proof(text) from public;
grant execute on function public.can_access_payment_proof(text) to authenticated;

do $$
declare r record;
begin
  if to_regclass('storage.objects') is not null then
    -- Buang policy lama bucket bukti pembayaran (nama apa pun yang
    -- menyebut bucket ini) agar tidak meng-OR-kan akses teknisi.
    for r in select policyname from pg_policies
              where schemaname = 'storage' and tablename = 'objects'
                and (coalesce(qual, '') like '%payment-proofs%'
                     or coalesce(with_check, '') like '%payment-proofs%')
    loop
      execute format('drop policy if exists %I on storage.objects', r.policyname);
    end loop;

    create policy "gtg_kerja_payment_proofs_select" on storage.objects
      for select to authenticated
      using (bucket_id = 'payment-proofs' and public.can_access_payment_proof(name));
    create policy "gtg_kerja_payment_proofs_insert" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'payment-proofs' and public.can_access_payment_proof(name));
    create policy "gtg_kerja_payment_proofs_update" on storage.objects
      for update to authenticated
      using (bucket_id = 'payment-proofs' and public.can_access_payment_proof(name))
      with check (bucket_id = 'payment-proofs' and public.can_access_payment_proof(name));
    create policy "gtg_kerja_payment_proofs_delete" on storage.objects
      for delete to authenticated
      using (bucket_id = 'payment-proofs' and public.can_access_payment_proof(name));
  end if;
end $$;

-- Verifikasi cepat: data lama tanpa pemilik (hanya admin),
-- tampil sebagai NOTICE di bawah SQL Editor.
do $$
declare t text; v_null bigint; v_total bigint;
begin
  foreach t in array array['invoices','rabs','receipts','work_records','schedules','products','services']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) filter (where created_by is null), count(*) from public.%I', t)
        into v_null, v_total;
      raise notice '%: % dari % tanpa pemilik (hanya admin)', t, v_null, v_total;
    end if;
  end loop;
end $$;


-- ============================================================
-- GTG COMPUTER — Pelanggan milik teknisi sendiri + Pengaturan
-- akun sendiri (nama user)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg): tempel
-- SELURUH isi file, klik Run. Bila muncul peringatan
-- "Potential issues", pilih "Run and enable RLS".
-- Idempoten: aman dijalankan ulang.
--
-- Setelah SQL ini:
-- - Teknisi hanya bisa melihat/mengelola pelanggan buatannya
--   sendiri (clients.created_by = dirinya). Pelanggan admin/
--   teknisi lain dan pelanggan lama tanpa created_by tidak
--   tampil untuk teknisi (daftar, detail, pencarian, pemilih
--   pelanggan invoice/RAB/tanda terima/pekerjaan/jadwal).
-- - Pengecualian sempit: pelanggan yang sudah terikat pada
--   dokumen/pekerjaan/jadwal buatan teknisi itu tetap bisa
--   dibaca HANYA agar nama pada dokumennya sendiri terbaca;
--   aplikasi tidak menampilkannya di daftar/pemilih pelanggan.
-- - Admin melihat dan mengelola semua pelanggan.
-- - Hapus pelanggan ditolak database bila masih terikat
--   dokumen pengguna lain (dokumen lama tetap utuh).
-- - Teknisi bisa mengganti nama user akunnya sendiri lewat
--   menu Pengaturan (versi terbatas) melalui fungsi
--   update_own_profile_name — hanya baris dirinya, hanya
--   kolom nama. Ganti kata sandi lewat Supabase Auth dengan
--   verifikasi kata sandi lama di aplikasi.
-- - Akun menunggu/nonaktif tetap tidak bisa mengakses apa pun.
-- - Tautan publik token+PIN dan bot Telegram tidak berubah
--   (keduanya lewat fungsi server, bukan RLS pengguna).
-- Aplikasi aman sebelum SQL ini dijalankan; SQL ini
-- menegakkannya di database termasuk lewat API langsung.
-- ============================================================

-- ---------- Status persetujuan (jaga-jaga bila SQL keamanan
-- pendaftaran belum dijalankan; tidak mengubah keputusan admin) --
alter table public.profiles
  add column if not exists approval_status text;

update public.profiles
   set approval_status = case when is_active then 'aktif' else 'nonaktif' end
 where approval_status is null
    or approval_status not in ('menunggu', 'aktif', 'nonaktif');

-- ---------- Helper akun aktif / admin aktif / kepemilikan ----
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

-- Admin: semua. Teknisi aktif: hanya created_by = dirinya.
-- created_by kosong (data lama) = hanya admin.
create or replace function public.own_data(p_created_by uuid)
returns boolean as $$
begin
  return public.is_admin()
      or (public.is_approved() and p_created_by is not null and p_created_by = auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.own_data(uuid) from public;
grant execute on function public.own_data(uuid) to authenticated;

-- ---------- Kolom pemilik pelanggan + indeks ----------------
alter table public.clients
  add column if not exists created_by uuid;
create index if not exists clients_created_by_idx
  on public.clients (created_by);

-- ---------- Pelanggan terikat dokumen sendiri (baca saja) ---
-- True bila pelanggan ini sudah dipakai pada invoice/RAB/tanda
-- terima/pekerjaan/jadwal buatan pengguna yang sedang login.
-- Hanya untuk membaca nama pada dokumennya sendiri.
create or replace function public.client_on_own_document(p_client_id uuid)
returns boolean as $$
declare
  t text;
  v_found boolean;
begin
  if auth.uid() is null or not public.is_approved() then
    return false;
  end if;
  foreach t in array array['invoices', 'rabs', 'receipts', 'work_records', 'schedules']
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'select exists (select 1 from public.%I where client_id = $1 and created_by = $2)', t)
        into v_found using p_client_id, auth.uid();
      if v_found then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.client_on_own_document(uuid) from public;
grant execute on function public.client_on_own_document(uuid) to authenticated;

-- ---------- Pelanggan terikat dokumen pengguna lain ---------
-- Dipakai policy hapus: pelanggan yang masih dipakai dokumen
-- pengguna lain tidak boleh dihapus siapa pun dari aplikasi,
-- agar nama pada dokumen lama tidak hilang.
create or replace function public.client_has_foreign_refs(p_client_id uuid)
returns boolean as $$
declare
  t text;
  v_found boolean;
begin
  foreach t in array array['invoices', 'rabs', 'receipts', 'work_records', 'schedules']
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'select exists (select 1 from public.%I where client_id = $1 and (created_by is null or created_by <> $2))', t)
        into v_found using p_client_id, auth.uid();
      if v_found then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.client_has_foreign_refs(uuid) from public;
grant execute on function public.client_has_foreign_refs(uuid) to authenticated;

-- ---------- Policy pelanggan: milik sendiri -----------------
-- Bersihkan SEMUA policy lama di clients (policy longgar lama
-- akan meng-OR-kan akses teknisi ke semua pelanggan).
do $$
declare r record;
begin
  for r in select policyname from pg_policies
            where schemaname = 'public' and tablename = 'clients' loop
    execute format('drop policy if exists %I on public.clients', r.policyname);
  end loop;
end $$;

alter table public.clients enable row level security;
revoke all on public.clients from anon;
grant select, insert, update, delete on public.clients to authenticated;

create policy "gtg_kerja_pelanggan_baca" on public.clients
  for select to authenticated
  using (public.own_data(created_by) or public.client_on_own_document(id));

create policy "gtg_kerja_pelanggan_tambah" on public.clients
  for insert to authenticated
  with check (public.own_data(created_by));

create policy "gtg_kerja_pelanggan_ubah" on public.clients
  for update to authenticated
  using (public.own_data(created_by))
  with check (public.own_data(created_by));

create policy "gtg_kerja_pelanggan_hapus" on public.clients
  for delete to authenticated
  using (public.own_data(created_by) and not public.client_has_foreign_refs(id));

-- ---------- Ganti nama user akun sendiri --------------------
-- Hanya baris auth.uid(), hanya kolom nama, hanya akun aktif.
-- Peran/status/email tidak bisa diubah lewat fungsi ini.
create or replace function public.update_own_profile_name(p_name text)
returns void as $$
begin
  if auth.uid() is null or not public.is_approved() then
    raise exception 'Akun belum aktif.';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Nama wajib diisi.';
  end if;
  update public.profiles
     set name = btrim(p_name)
   where id = auth.uid();
  if not found then
    raise exception 'Profil tidak ditemukan.';
  end if;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.update_own_profile_name(text) from public;
grant execute on function public.update_own_profile_name(text) to authenticated;

-- Verifikasi cepat: pelanggan lama tanpa pemilik (hanya admin),
-- tampil sebagai NOTICE di bawah SQL Editor.
do $$
declare v_null bigint; v_total bigint;
begin
  select count(*) filter (where created_by is null), count(*)
    into v_null, v_total from public.clients;
  raise notice 'clients: % dari % tanpa pemilik (hanya admin)', v_null, v_total;
end $$;

-- ============================================================
-- Berbagi pelanggan ke teknisi (supabase/pelanggan-berbagi-teknisi.sql)
-- ============================================================
-- ============================================================
-- GTG COMPUTER — Berbagi pelanggan ke teknisi (keputusan admin)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg): tempel
-- SELURUH isi file, klik Run. Bila muncul peringatan
-- "Potential issues", pilih "Run and enable RLS".
-- Idempoten: aman dijalankan ulang.
--
-- Setelah SQL ini:
-- - Tiap pelanggan punya pilihan shared_with_technicians:
--   dibagikan ke semua teknisi (BAWAAN, termasuk pelanggan
--   lama) atau hanya admin/pemiliknya.
-- - Teknisi melihat pelanggan buatannya sendiri + pelanggan
--   yang dibagikan, dan bisa memakainya pada invoice/RAB/
--   tanda terima/pekerjaan/jadwalnya.
-- - Teknisi TIDAK bisa mengubah/menghapus pelanggan admin
--   yang dibagikan, termasuk mengubah status berbaginya.
--   Hanya admin (atau teknisi pembuat untuk pelanggannya
--   sendiri) yang bisa mengubah pilihan berbagi.
-- - Admin bisa mengubah berbagi banyak pelanggan sekaligus
--   dari daftar pelanggan (centang + pilih semua).
-- - Pengecualian sempit tetap: pelanggan yang sudah terikat
--   dokumen buatan teknisi tetap terbaca namanya pada
--   dokumennya sendiri walau tidak dibagikan.
-- - Hapus pelanggan tetap ditolak bila terikat dokumen
--   pengguna lain. Akun menunggu/nonaktif tidak bisa apa pun.
-- - Tautan publik token+PIN dan bot Telegram tidak berubah.
-- Aplikasi aman sebelum SQL ini dijalankan (pilihan berbagi
-- tampil, bawaan dibagikan); SQL ini menegakkannya di
-- database termasuk lewat API langsung.
-- ============================================================

-- ---------- Status persetujuan (jaga-jaga bila SQL keamanan
-- pendaftaran belum dijalankan; tidak mengubah keputusan admin) --
alter table public.profiles
  add column if not exists approval_status text;

update public.profiles
   set approval_status = case when is_active then 'aktif' else 'nonaktif' end
 where approval_status is null
    or approval_status not in ('menunggu', 'aktif', 'nonaktif');

-- ---------- Helper akun aktif / admin aktif / kepemilikan ----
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

-- Admin: semua. Teknisi aktif: hanya created_by = dirinya.
-- created_by kosong (data lama) = hanya admin.
create or replace function public.own_data(p_created_by uuid)
returns boolean as $$
begin
  return public.is_admin()
      or (public.is_approved() and p_created_by is not null and p_created_by = auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.own_data(uuid) from public;
grant execute on function public.own_data(uuid) to authenticated;

-- ---------- Kolom pemilik + berbagi pelanggan ---------------
alter table public.clients
  add column if not exists created_by uuid;
create index if not exists clients_created_by_idx
  on public.clients (created_by);

-- Bawaan dibagikan ke semua teknisi, termasuk pelanggan lama.
alter table public.clients
  add column if not exists shared_with_technicians boolean not null default true;
update public.clients
   set shared_with_technicians = true
 where shared_with_technicians is null;

-- ---------- Pelanggan terikat dokumen sendiri (baca saja) ---
-- True bila pelanggan ini sudah dipakai pada invoice/RAB/tanda
-- terima/pekerjaan/jadwal buatan pengguna yang sedang login.
-- Hanya untuk membaca nama pada dokumennya sendiri.
create or replace function public.client_on_own_document(p_client_id uuid)
returns boolean as $$
declare
  t text;
  v_found boolean;
begin
  if auth.uid() is null or not public.is_approved() then
    return false;
  end if;
  foreach t in array array['invoices', 'rabs', 'receipts', 'work_records', 'schedules']
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'select exists (select 1 from public.%I where client_id = $1 and created_by = $2)', t)
        into v_found using p_client_id, auth.uid();
      if v_found then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.client_on_own_document(uuid) from public;
grant execute on function public.client_on_own_document(uuid) to authenticated;

-- ---------- Pelanggan terikat dokumen pengguna lain ---------
-- Dipakai policy hapus: pelanggan yang masih dipakai dokumen
-- pengguna lain tidak boleh dihapus siapa pun dari aplikasi,
-- agar nama pada dokumen lama tidak hilang.
create or replace function public.client_has_foreign_refs(p_client_id uuid)
returns boolean as $$
declare
  t text;
  v_found boolean;
begin
  foreach t in array array['invoices', 'rabs', 'receipts', 'work_records', 'schedules']
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'select exists (select 1 from public.%I where client_id = $1 and (created_by is null or created_by <> $2))', t)
        into v_found using p_client_id, auth.uid();
      if v_found then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.client_has_foreign_refs(uuid) from public;
grant execute on function public.client_has_foreign_refs(uuid) to authenticated;

-- ---------- Policy pelanggan: milik sendiri + dibagikan -----
-- Bersihkan SEMUA policy lama di clients (policy longgar lama
-- akan meng-OR-kan akses teknisi ke semua pelanggan).
do $$
declare r record;
begin
  for r in select policyname from pg_policies
            where schemaname = 'public' and tablename = 'clients' loop
    execute format('drop policy if exists %I on public.clients', r.policyname);
  end loop;
end $$;

alter table public.clients enable row level security;
revoke all on public.clients from anon;
grant select, insert, update, delete on public.clients to authenticated;

-- Baca: admin semua; teknisi aktif pelanggan buatannya sendiri
-- + yang dibagikan; nama pada dokumen sendiri tetap terbaca.
create policy "gtg_kerja_pelanggan_baca" on public.clients
  for select to authenticated
  using (
    public.own_data(created_by)
    or (public.is_approved() and shared_with_technicians)
    or public.client_on_own_document(id)
  );

create policy "gtg_kerja_pelanggan_tambah" on public.clients
  for insert to authenticated
  with check (public.own_data(created_by));

-- Ubah (termasuk status berbagi): hanya admin / pembuatnya.
-- Teknisi tidak bisa mengubah pelanggan admin yang dibagikan.
create policy "gtg_kerja_pelanggan_ubah" on public.clients
  for update to authenticated
  using (public.own_data(created_by))
  with check (public.own_data(created_by));

create policy "gtg_kerja_pelanggan_hapus" on public.clients
  for delete to authenticated
  using (public.own_data(created_by) and not public.client_has_foreign_refs(id));

-- ---------- Ganti nama user akun sendiri --------------------
-- Hanya baris auth.uid(), hanya kolom nama, hanya akun aktif.
-- Peran/status/email tidak bisa diubah lewat fungsi ini.
create or replace function public.update_own_profile_name(p_name text)
returns void as $$
begin
  if auth.uid() is null or not public.is_approved() then
    raise exception 'Akun belum aktif.';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Nama wajib diisi.';
  end if;
  update public.profiles
     set name = btrim(p_name)
   where id = auth.uid();
  if not found then
    raise exception 'Profil tidak ditemukan.';
  end if;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.update_own_profile_name(text) from public;
grant execute on function public.update_own_profile_name(text) to authenticated;

-- Verifikasi cepat: jumlah pelanggan dibagikan / hanya admin,
-- tampil sebagai NOTICE di bawah SQL Editor.
do $$
declare v_shared bigint; v_private bigint; v_total bigint;
begin
  select count(*) filter (where shared_with_technicians),
         count(*) filter (where not shared_with_technicians),
         count(*)
    into v_shared, v_private, v_total from public.clients;
  raise notice 'clients: % dibagikan ke teknisi, % hanya admin/pemilik, dari % total',
    v_shared, v_private, v_total;
end $$;
-- ============================================================
-- Bot Chat GTG COMPUTER fase 1 (aturan + menu, tanpa model AI)
-- Jalankan SEKALI di Supabase project yang sama dengan it.gtg.my.id
-- (SQL Editor). Idempoten: aman dijalankan ulang.
--
-- Hanya MENAMBAH tabel bot_* baru. Tabel sistem GTG COMPUTER yang
-- sudah ada (pekerjaan, invoice, RAB, tanda terima, pelanggan)
-- tidak diubah sama sekali.
--
-- Keamanan: RLS aktif tanpa policy publik, akses anon/authenticated
-- dicabut. Hanya server bot di Vercel (service role) yang bisa
-- membaca/menulis tabel ini. Browser pengunjung tidak bisa langsung.
-- ============================================================

create table if not exists public.bot_conversations (
  id uuid primary key default gen_random_uuid(),
  lang text not null default 'id' check (lang in ('id', 'en')),
  page_url text,
  status text not null default 'baru'
    check (status in ('baru', 'booking', 'selesai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bot_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.bot_conversations(id) on delete set null,
  sender text not null check (sender in ('pengunjung', 'bot')),
  text text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.bot_bookings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.bot_conversations(id) on delete set null,
  name text not null,
  whatsapp text not null,
  service text not null,
  need text not null default '',
  area text not null default '',
  lang text not null default 'id' check (lang in ('id', 'en')),
  status text not null default 'baru'
    check (status in ('baru', 'dihubungi', 'selesai', 'batal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bot_messages_conversation_idx
  on public.bot_messages(conversation_id, created_at);
create index if not exists bot_bookings_status_idx
  on public.bot_bookings(status, created_at desc);
create index if not exists bot_bookings_whatsapp_idx
  on public.bot_bookings(whatsapp);

alter table public.bot_conversations enable row level security;
alter table public.bot_messages enable row level security;
alter table public.bot_bookings enable row level security;

revoke all on public.bot_conversations from anon, authenticated;
revoke all on public.bot_messages from anon, authenticated;
revoke all on public.bot_bookings from anon, authenticated;

grant select, insert, update, delete
  on public.bot_conversations, public.bot_messages, public.bot_bookings
  to service_role;

-- Cek hasil: tiga tabel bot_* harus muncul, RLS aktif.
select tablename, rowsecurity
  from pg_tables
 where schemaname = 'public'
   and tablename in ('bot_conversations', 'bot_messages', 'bot_bookings')
 order by tablename;
-- ============================================================
-- GTG COMPUTER — Master Kategori & Satuan Produk
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Admin mengelola kategori/satuan dari halaman Produk
--   (tombol "Kelola Kategori & Satuan"): tambah, edit nama,
--   urutan naik/turun, aktif/nonaktif, hapus.
-- - Ganti nama ikut memperbarui produk yang memakai nama lama
--   (dikerjakan aplikasi; kolom products.category/unit tetap
--   teks agar dokumen lama tidak berubah).
-- - Hapus ditolak aplikasi bila masih dipakai produk.
-- - Teknisi (akun aktif) hanya membaca master untuk form produk.
-- - File ini TIDAK menyentuh RPC dokumen, aman dijalankan
--   sesudah pelanggan-perusahaan-tempat.sql.
-- - Sebelum SQL ini dijalankan, form produk tetap memakai
--   daftar bawaan lama dan menu kelola menampilkan pesan ini.
-- ============================================================

create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_units (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nama unik tanpa membedakan huruf besar/kecil dan spasi tepi.
create unique index if not exists product_categories_name_unique_idx
  on public.product_categories (lower(btrim(name)));
create unique index if not exists product_units_name_unique_idx
  on public.product_units (lower(btrim(name)));
create index if not exists product_categories_sort_idx
  on public.product_categories (sort_order, name);
create index if not exists product_units_sort_idx
  on public.product_units (sort_order, name);

-- ---------- Helper akun aktif / admin aktif ----------
-- Definisi sama dengan schema.sql (security definer agar RLS
-- bisa memeriksa profiles tanpa rekursi).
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

-- updated_at otomatis (fungsi yang sama dengan schema.sql).
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_product_categories_updated on public.product_categories;
create trigger trg_product_categories_updated before update on public.product_categories
  for each row execute function public.set_updated_at();
drop trigger if exists trg_product_units_updated on public.product_units;
create trigger trg_product_units_updated before update on public.product_units
  for each row execute function public.set_updated_at();

-- ---------- Seed kategori & satuan bawaan ----------
insert into public.product_categories (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('Komputer', 10), ('Laptop', 20), ('Sparepart', 30),
  ('Aksesori', 40), ('Printer', 50), ('CCTV', 60),
  ('Jaringan', 70), ('Penyimpanan', 80), ('Monitor', 90),
  ('Keyboard & Mouse', 100), ('Kabel & Adaptor', 110),
  ('Tinta & Toner', 120), ('Software', 130), ('Lainnya', 140)
) as seed(name, sort_order)
where not exists (
  select 1 from public.product_categories existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

insert into public.product_units (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('pcs', 10), ('unit', 20), ('set', 30), ('paket', 40),
  ('box', 50), ('roll', 60), ('meter', 70), ('liter', 80),
  ('botol', 90), ('lembar', 100), ('pasang', 110),
  ('titik', 120), ('lot', 130)
) as seed(name, sort_order)
where not exists (
  select 1 from public.product_units existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

-- Kategori/satuan yang sudah dipakai produk lama ikut masuk master
-- (urutan sesudah seed) agar tidak ada nilai produk yang yatim.
insert into public.product_categories (name, sort_order)
select distinct btrim(p.category), 1000
from public.products p
where btrim(coalesce(p.category, '')) <> ''
  and not exists (
    select 1 from public.product_categories existing
    where lower(btrim(existing.name)) = lower(btrim(p.category))
  );

insert into public.product_units (name, sort_order)
select distinct btrim(p.unit), 1000
from public.products p
where btrim(coalesce(p.unit, '')) <> ''
  and not exists (
    select 1 from public.product_units existing
    where lower(btrim(existing.name)) = lower(btrim(p.unit))
  );

-- ---------- RLS: baca akun aktif, kelola hanya admin ----------
alter table public.product_categories enable row level security;
alter table public.product_units enable row level security;

drop policy if exists "gtg_kerja_product_categories_baca" on public.product_categories;
create policy "gtg_kerja_product_categories_baca" on public.product_categories
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_product_categories_admin" on public.product_categories;
create policy "gtg_kerja_product_categories_admin" on public.product_categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gtg_kerja_product_units_baca" on public.product_units;
create policy "gtg_kerja_product_units_baca" on public.product_units
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_product_units_admin" on public.product_units;
create policy "gtg_kerja_product_units_admin" on public.product_units
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.product_categories from anon;
revoke all on public.product_units from anon;
grant select, insert, update, delete on public.product_categories to authenticated;
grant select, insert, update, delete on public.product_units to authenticated;

-- Cek hasil: jumlah kategori & satuan aktif tampil sebagai NOTICE.
do $$
declare v_categories bigint; v_units bigint;
begin
  select count(*) into v_categories from public.product_categories where is_active;
  select count(*) into v_units from public.product_units where is_active;
  raise notice 'master produk: % kategori aktif, % satuan aktif', v_categories, v_units;
end $$;

-- ============================================================
-- GTG COMPUTER — Master Kategori & Satuan Jasa
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- - Admin mengelola kategori/satuan dari halaman Jasa
--   (tombol "Kelola Kategori & Satuan"): tambah, edit nama,
--   urutan naik/turun, aktif/nonaktif, hapus.
-- - Ganti nama ikut memperbarui jasa yang memakai nama lama
--   (dikerjakan aplikasi; kolom services.category/unit tetap
--   teks agar dokumen lama tidak berubah).
-- - Hapus ditolak aplikasi bila masih dipakai jasa.
-- - Teknisi (akun aktif) hanya membaca master untuk form jasa.
-- - File ini TIDAK menyentuh RPC dokumen, aman dijalankan
--   sesudah pelanggan-perusahaan-tempat.sql dan boleh sebelum/
--   sesudah produk-kategori-satuan.sql.
-- - Sebelum SQL ini dijalankan, form jasa tetap memakai
--   daftar bawaan lama dan menu kelola menampilkan pesan ini.
-- ============================================================

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_units (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and char_length(btrim(name)) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nama unik tanpa membedakan huruf besar/kecil dan spasi tepi.
create unique index if not exists service_categories_name_unique_idx
  on public.service_categories (lower(btrim(name)));
create unique index if not exists service_units_name_unique_idx
  on public.service_units (lower(btrim(name)));
create index if not exists service_categories_sort_idx
  on public.service_categories (sort_order, name);
create index if not exists service_units_sort_idx
  on public.service_units (sort_order, name);

-- ---------- Helper akun aktif / admin aktif ----------
-- Definisi sama dengan schema.sql (security definer agar RLS
-- bisa memeriksa profiles tanpa rekursi).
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

-- updated_at otomatis (fungsi yang sama dengan schema.sql).
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_service_categories_updated on public.service_categories;
create trigger trg_service_categories_updated before update on public.service_categories
  for each row execute function public.set_updated_at();
drop trigger if exists trg_service_units_updated on public.service_units;
create trigger trg_service_units_updated before update on public.service_units
  for each row execute function public.set_updated_at();

-- ---------- Seed kategori & satuan bawaan ----------
insert into public.service_categories (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('Instalasi', 10), ('Service', 20), ('Perbaikan', 30),
  ('CCTV', 40), ('Jaringan', 50), ('Komputer', 60),
  ('Laptop', 70), ('Printer', 80), ('Software', 90),
  ('Konsultasi', 100), ('Lainnya', 110)
) as seed(name, sort_order)
where not exists (
  select 1 from public.service_categories existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

insert into public.service_units (name, sort_order)
select seed.name, seed.sort_order
from (values
  ('paket', 10), ('kunjungan', 20), ('unit', 30),
  ('titik', 40), ('jam', 50), ('hari', 60),
  ('perangkat', 70), ('lokasi', 80), ('lot', 90)
) as seed(name, sort_order)
where not exists (
  select 1 from public.service_units existing
  where lower(btrim(existing.name)) = lower(seed.name)
);

-- Kategori/satuan yang sudah dipakai jasa lama ikut masuk master
-- (urutan sesudah seed) agar tidak ada nilai jasa yang yatim.
insert into public.service_categories (name, sort_order)
select distinct btrim(p.category), 1000
from public.services p
where btrim(coalesce(p.category, '')) <> ''
  and not exists (
    select 1 from public.service_categories existing
    where lower(btrim(existing.name)) = lower(btrim(p.category))
  );

insert into public.service_units (name, sort_order)
select distinct btrim(p.unit), 1000
from public.services p
where btrim(coalesce(p.unit, '')) <> ''
  and not exists (
    select 1 from public.service_units existing
    where lower(btrim(existing.name)) = lower(btrim(p.unit))
  );

-- ---------- RLS: baca akun aktif, kelola hanya admin ----------
alter table public.service_categories enable row level security;
alter table public.service_units enable row level security;

drop policy if exists "gtg_kerja_service_categories_baca" on public.service_categories;
create policy "gtg_kerja_service_categories_baca" on public.service_categories
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_service_categories_admin" on public.service_categories;
create policy "gtg_kerja_service_categories_admin" on public.service_categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "gtg_kerja_service_units_baca" on public.service_units;
create policy "gtg_kerja_service_units_baca" on public.service_units
  for select to authenticated using (public.is_approved());
drop policy if exists "gtg_kerja_service_units_admin" on public.service_units;
create policy "gtg_kerja_service_units_admin" on public.service_units
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.service_categories from anon;
revoke all on public.service_units from anon;
grant select, insert, update, delete on public.service_categories to authenticated;
grant select, insert, update, delete on public.service_units to authenticated;

-- Cek hasil: jumlah kategori & satuan aktif tampil sebagai NOTICE.
do $$
declare v_categories bigint; v_units bigint;
begin
  select count(*) into v_categories from public.service_categories where is_active;
  select count(*) into v_units from public.service_units where is_active;
  raise notice 'master jasa: % kategori aktif, % satuan aktif', v_categories, v_units;
end $$;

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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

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

-- Catatan Rahasia per pelanggan (username/password), khusus admin.
-- Isi HANYA ciphertext AES-256-GCM dari server; plaintext tidak pernah
-- masuk database. RLS aktif tanpa policy: anon/authenticated tidak bisa
-- membaca/menulis langsung, hanya API server (service_role) sesudah
-- verifikasi admin aktif. Idempoten, aman dijalankan ulang.
create table if not exists public.client_secret_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  auth_tag text not null,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.client_secret_notes enable row level security;
revoke all on table public.client_secret_notes from public, anon, authenticated;
grant all on table public.client_secret_notes to service_role;

-- Catatan Umum per pelanggan: terlihat di aplikasi oleh admin dan
-- teknisi yang berhak melihat pelanggan itu, tetapi isi HANYA
-- ciphertext AES-256-GCM dari server; plaintext tidak pernah masuk
-- tabel ini. RLS aktif tanpa policy: anon/authenticated tidak bisa
-- membaca/menulis langsung, hanya API server (service_role)
-- sesudah verifikasi sesi + hak akses pelanggan. Kunci enkripsi
-- env server CLIENT_SECRET_NOTES_KEY (sama dengan Catatan Rahasia).
-- Catatan lama clients.notes dimigrasikan aplikasi ke tabel ini
-- lalu kolom lama dikosongkan. Idempoten, aman dijalankan ulang,
-- tidak menyentuh RPC dokumen.
create table if not exists public.client_general_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  auth_tag text not null,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.client_general_notes enable row level security;
revoke all on table public.client_general_notes from public, anon, authenticated;
grant all on table public.client_general_notes to service_role;

-- Email pelanggan + riwayat kirim dokumen via email.
-- Kolom clients.email opsional untuk tujuan kirim RAB/Invoice/
-- Tanda Terima dari it@gtg.my.id (SMTP env server, lihat
-- .env.example). Tabel document_email_sends hanya diakses API
-- server (service_role) sesudah verifikasi pengguna login berhak
-- dokumen; RLS aktif tanpa policy. Idempoten, aman dijalankan
-- ulang, tidak menyentuh RPC dokumen.
alter table public.clients
  add column if not exists email text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'clients_email_format'
      and conrelid = 'public.clients'::regclass
  ) then
    alter table public.clients
      add constraint clients_email_format
      check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$');
  end if;
end $$;

create table if not exists public.document_email_sends (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invoice', 'rab', 'receipt')),
  document_id uuid not null,
  to_email text not null,
  subject text not null,
  status text not null check (status in ('terkirim', 'gagal')),
  error text,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists document_email_sends_document_idx
  on public.document_email_sends (kind, document_id, created_at desc);
alter table public.document_email_sends enable row level security;
revoke all on table public.document_email_sends from public, anon, authenticated;
grant all on table public.document_email_sends to service_role;
-- Logo usaha yang bisa diganti admin di Pengaturan (idempoten).
--
-- Cara pakai: jalankan sekali di Supabase SQL Editor project gtg.
-- Logo disimpan sebagai data URL PNG hasil rasterisasi browser di
-- app_settings.logo_image (kosong = logo GTG bawaan). Unggahan
-- PNG/JPG/WebP/SVG maks 1 MB diproses aplikasi menjadi PNG maks
-- 512px; SVG tidak disimpan sebagai markup.
--
-- File ini hanya memastikan kunci logo_image ada. Ia sengaja TIDAK
-- menimpa RPC publik get_public_* agar perilaku nama perusahaan/
-- tempat dan fitur dokumen terbaru tidak mundur. RPC publik yang
-- berjalan sudah membaca logo_image untuk kop tautan publik.
-- Aplikasi tetap jalan sebelum SQL ini: admin bisa menyimpan logo
-- lewat upsert app_settings, dan nilai kosong/rusak memakai logo
-- bawaan di aplikasi, kop dokumen, dan email.
insert into public.app_settings (key, value) values
  ('logo_image', '')
on conflict (key) do nothing;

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
-- - Seed Bapak, Ibu, Kak, Bapak/Ibu; nilai sapaan pelanggan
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
  ('Bapak', 10), ('Ibu', 20), ('Kak', 30), ('Bapak/Ibu', 40)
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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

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

  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0) into v_paid
    from public.payments where invoice_id = v_invoice.id and voided_at is null;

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

-- Cek hasil: tampil sebagai NOTICE di SQL Editor.
do $$
declare v_total bigint;
begin
  select count(*) into v_total from public.stock_movements;
  raise notice 'persediaan: tabel stock_movements siap, % riwayat tercatat', v_total;
end $$;

-- ============================================================
-- Halaman kas Pembayaran (Tahap C) — sama persis dengan
-- supabase/kas-pembayaran.sql
-- ============================================================
-- ============================================================
-- GTG COMPUTER — Halaman kas Pembayaran (Tahap C)
-- 31 Desember 2026
--
-- Jalankan SEKALI di Supabase SQL Editor project gtg: tempel
-- SELURUH isi file, klik Run. Idempoten: aman dijalankan ulang,
-- tidak menghapus data pembayaran yang ada.
--
-- Sesudah SQL ini aktif:
-- - DP bisa dicatat tanpa invoice (invoice_id kosong), lalu
--   ditempel ke invoice kemudian (allocated_at/allocated_by).
-- - Verifikasi pembayaran oleh admin (verified_at/verified_by).
-- - Refund tercatat sebagai baris kind='refund' yang mengurangi
--   kas dan membuka lagi sisa invoice; pembayaran asal tidak
--   dihapus. Alasan refund wajib dari aplikasi (refund_reason).
-- - Halaman kas khusus admin. Teknisi tetap hanya bisa mencatat
--   pembayaran biasa pada invoice buatannya sendiri (RLS di
--   bawah menegakkannya, termasuk lewat API langsung).
-- - Tautan invoice publik menghitung terbayar bersih:
--   pembayaran tidak dibatalkan dikurangi refund.
--
-- Sebelum SQL ini: halaman kas tetap membaca pembayaran invoice
-- lama; DP/verifikasi/refund ditolak aplikasi dengan notice.
-- Rollback: kolom baru boleh dibiarkan, aplikasi lama
-- mengabaikannya. Bila sudah ada DP tanpa invoice / refund,
-- jangan pakai aplikasi lama sebelum baris itu ditangani.
-- Backup: backup terenkripsi mingguan GTG tetap berjalan;
-- pastikan backup terakhir ada sebelum perubahan database.
-- ============================================================

-- ---------- Kolom kas pada payments ----------
alter table public.payments alter column invoice_id drop not null;
alter table public.payments add column if not exists kind text not null default 'pembayaran';
alter table public.payments add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.payments add column if not exists payer_name text;
alter table public.payments add column if not exists refund_of uuid references public.payments(id) on delete set null;
alter table public.payments add column if not exists refund_reason text;
alter table public.payments add column if not exists verified_at timestamptz;
alter table public.payments add column if not exists verified_by uuid;
alter table public.payments add column if not exists allocated_at timestamptz;
alter table public.payments add column if not exists allocated_by uuid;
-- Kolom audit koreksi/batal (jaga-jaga bila SQL pembayaran-nyata
-- belum pernah dijalankan; tidak mengubah data lama).
alter table public.payments add column if not exists voided_at timestamptz;
alter table public.payments add column if not exists void_reason text;
alter table public.payments add column if not exists voided_by uuid;
alter table public.payments add column if not exists corrected_at timestamptz;
alter table public.payments add column if not exists correction_reason text;
alter table public.payments add column if not exists corrected_by uuid;
alter table public.payments add column if not exists created_by uuid;

update public.payments set kind = 'pembayaran'
 where kind is null or kind not in ('pembayaran', 'refund');

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'payments_kind_check'
       and conrelid = 'public.payments'::regclass
  ) then
    alter table public.payments
      add constraint payments_kind_check
      check (kind in ('pembayaran', 'refund'));
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'payments_refund_reason_check'
       and conrelid = 'public.payments'::regclass
  ) then
    alter table public.payments
      add constraint payments_refund_reason_check
      check (kind <> 'refund' or (refund_reason is not null and btrim(refund_reason) <> ''));
  end if;
end $$;

create index if not exists payments_paid_at_kas_idx
  on public.payments (paid_at desc) where voided_at is null;
create index if not exists payments_dp_belum_teralokasi_idx
  on public.payments (paid_at desc)
  where invoice_id is null and kind = 'pembayaran' and voided_at is null;
create index if not exists payments_client_idx
  on public.payments (client_id) where client_id is not null;
create index if not exists payments_refund_of_idx
  on public.payments (refund_of) where refund_of is not null;

comment on column public.payments.kind is
  'pembayaran = uang masuk; refund = pengembalian, mengurangi kas dan sisa invoice.';
comment on column public.payments.invoice_id is
  'Invoice tujuan; kosong = DP belum teralokasi.';
comment on column public.payments.verified_at is
  'Waktu verifikasi admin; kosong = belum diverifikasi.';

-- ---------- Helper peran (sama dengan SQL batas teknisi) ----------
alter table public.profiles
  add column if not exists approval_status text;

update public.profiles
   set approval_status = case when is_active then 'aktif' else 'nonaktif' end
 where approval_status is null
    or approval_status not in ('menunggu', 'aktif', 'nonaktif');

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

create or replace function public.own_data(p_created_by uuid)
returns boolean as $$
begin
  return public.is_admin()
      or (public.is_approved() and p_created_by is not null and p_created_by = auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.own_data(uuid) from public;
grant execute on function public.own_data(uuid) to authenticated;

-- ---------- RLS payments: admin semua, teknisi terbatas ----------
-- Policy lama dibuang semua agar tidak ada policy longgar yang
-- meng-OR-kan akses kas ke teknisi.
do $$
declare r record;
begin
  for r in select policyname from pg_policies
            where schemaname = 'public' and tablename = 'payments' loop
    execute format('drop policy if exists %I on public.payments', r.policyname);
  end loop;
end $$;

alter table public.payments enable row level security;
revoke all on public.payments from anon;
grant select, insert, update, delete on public.payments to authenticated;

create policy "gtg_kerja_kas_pembayaran" on public.payments
  for all to authenticated
  using (
    public.is_admin()
    or (
      invoice_id is not null
      and exists (
        select 1 from public.invoices i
        where i.id = payments.invoice_id and public.own_data(i.created_by)
      )
    )
  )
  with check (
    public.is_admin()
    or (
      invoice_id is not null
      and coalesce(kind, 'pembayaran') = 'pembayaran'
      and verified_at is null
      and refund_of is null
      and allocated_at is null
      and exists (
        select 1 from public.invoices i
        where i.id = payments.invoice_id and public.own_data(i.created_by)
      )
    )
  );

-- ---------- Invoice publik: terbayar bersih refund ----------
-- Definisi fungsi yang sedang live dipertahankan persis, hanya
-- hitungan terbayarnya yang diganti: pembayaran tidak
-- dibatalkan dikurangi refund. Aman diulang.
do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef('public.get_public_invoice(text)'::regprocedure)
    into v_def;
  if v_def is null then
    raise notice 'kas: fungsi get_public_invoice tidak ditemukan, dilewati';
    return;
  end if;
  if position('kind = ''refund''' in v_def) > 0 then
    raise notice 'kas: get_public_invoice sudah menghitung refund, dilewati';
    return;
  end if;
  v_new := replace(
    v_def,
    'select coalesce(sum(amount), 0) into v_paid',
    'select coalesce(sum(case when kind = ''refund'' then -amount else amount end), 0) into v_paid'
  );
  v_new := replace(
    v_new,
    'from public.payments where invoice_id = v_invoice.id;',
    'from public.payments where invoice_id = v_invoice.id and voided_at is null;'
  );
  if v_new = v_def then
    raise exception 'kas: pola hitungan terbayar tidak ditemukan di get_public_invoice; kirim pesan ini ke Muse, jangan ubah manual';
  end if;
  execute v_new;
  raise notice 'kas: get_public_invoice kini menghitung terbayar bersih refund';
end $$;

-- ---------- Bukti hasil ----------
select
  count(*) filter (where invoice_id is null and kind = 'pembayaran' and voided_at is null) as dp_belum_teralokasi,
  count(*) filter (where kind = 'refund' and voided_at is null) as refund_tercatat,
  count(*) filter (where verified_at is not null and voided_at is null) as terverifikasi,
  coalesce(sum(case when kind = 'refund' then -amount else amount end)
           filter (where voided_at is null), 0) as total_kas_semua_waktu
from public.payments;
