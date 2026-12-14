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
