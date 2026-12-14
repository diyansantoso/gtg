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
