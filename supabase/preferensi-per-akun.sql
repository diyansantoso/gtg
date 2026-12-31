-- ============================================================
-- GTG COMPUTER — Preferensi tampilan per akun (Tahap F)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- Fondasi lama: preferensi font/mode/palet per akun hanya
-- tersimpan di localStorage browser (kunci per user-id), jadi
-- tidak mengikuti akun saat ganti HP/browser. File ini menambah
-- tabel user_preferences agar preferensi tersimpan per akun di
-- server dan sinkron antarperangkat.
--
-- Kenapa tabel terpisah, bukan kolom di profiles: baris profiles
-- hanya boleh diubah admin (RLS), sehingga teknisi tidak bisa
-- menyimpan preferensinya sendiri di sana. Di tabel ini tiap
-- akun hanya bisa membaca/menulis barisnya sendiri
-- (auth.uid() = user_id); tidak ada akses ke preferensi akun
-- lain, dan tidak ada jalan mengubah peran/status persetujuan.
--
-- Sebelum SQL ini, aplikasi tetap aman: preferensi tersimpan di
-- perangkat itu saja dan Pengaturan menampilkan notice bahwa
-- sinkron antarperangkat aktif sesudah SQL ini dijalankan.
-- ============================================================

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme_mode text not null default 'system'
    check (theme_mode in ('light', 'dark', 'system')),
  palette text not null default 'navy-royal'
    check (palette in ('navy-royal', 'slate-teal', 'indigo-violet', 'graphite-orange')),
  font text not null default 'inter'
    check (font in ('inter', 'jakarta', 'plex')),
  updated_at timestamptz not null default now()
);

comment on table public.user_preferences is
  'Preferensi tampilan per akun GTG (mode/palet/font). Hanya baris sendiri.';

create or replace function public.set_user_preferences_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists trg_user_preferences_updated on public.user_preferences;
create trigger trg_user_preferences_updated
  before update on public.user_preferences
  for each row execute function public.set_user_preferences_updated_at();

alter table public.user_preferences enable row level security;

drop policy if exists "gtg_kerja_user_preferences_baca" on public.user_preferences;
create policy "gtg_kerja_user_preferences_baca" on public.user_preferences
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "gtg_kerja_user_preferences_tambah" on public.user_preferences;
create policy "gtg_kerja_user_preferences_tambah" on public.user_preferences
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "gtg_kerja_user_preferences_ubah" on public.user_preferences;
create policy "gtg_kerja_user_preferences_ubah" on public.user_preferences
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Sengaja tidak ada policy delete: preferensi akun tidak dihapus
-- dari aplikasi; baris ikut terhapus bila akun auth dihapus.
grant select, insert, update on public.user_preferences to authenticated;

-- Bukti hasil (tampil di SQL Editor sesudah Run):
-- jumlah_preferensi_tersimpan = akun yang sudah menyimpan
-- preferensi ke server (0 wajar tepat sesudah SQL pertama kali).
select count(*) as jumlah_preferensi_tersimpan
from public.user_preferences;
