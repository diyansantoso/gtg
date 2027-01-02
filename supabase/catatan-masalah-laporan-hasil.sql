-- ============================================================
-- GTG COMPUTER — Catatan Masalah & Hasil + Laporan Hasil Pekerjaan
-- it.gtg.my.id, 2 Januari 2027 (disetujui Diyan)
--
-- Jalankan SEKALI di Supabase SQL Editor project gtg: tempel
-- SELURUH isi file, klik Run. Bila muncul peringatan
-- "Potential issues", pilih "Run and enable RLS".
-- IDEMPOTEN: aman dijalankan ulang, tidak mengubah/menghapus
-- data lama. Urutan di file ini sudah benar:
--   BAGIAN 1  Menunggu Generik (workflow simple; digabung di sini
--             karena belum terkonfirmasi dijalankan — aman diulang
--             walau sudah pernah dijalankan)
--   BAGIAN 2  Helper akun aktif/admin/kepemilikan (sama seperti
--             SQL batas teknisi; ditulis ulang agar paket ini
--             berdiri sendiri)
--   BAGIAN 3  Tabel work_problems (case per kartu),
--             work_problem_photos (foto Sebelum/Proses/Sesudah),
--             work_reports (Laporan Hasil snapshot + token/PIN)
--   BAGIAN 4  RLS: teknisi hanya data buatannya, admin semua;
--             anon tidak bisa membaca tabel ini sama sekali.
--             Halaman publik laporan lewat API server token+PIN.
--   BAGIAN 5  Bucket storage PRIVAT work-photos + policy:
--             foto pelanggan tidak publik, hanya signed URL.
--
-- Sebelum SQL ini dijalankan: sistem lama tetap jalan; panel
-- Catatan Masalah/Laporan Hasil menampilkan pesan SQL ini dan
-- simpan fitur baru ditolak jelas (tidak hilang diam-diam).
-- ============================================================

-- ============================================================
-- BAGIAN 1 — Menunggu Generik (workflow simple 2 Jan 2027)
-- Status utama kartu cukup 6 (Booking, Terjadwal, Dikerjakan,
-- Menunggu, Selesai, Selesai Tuntas) sebagai turunan tampilan.
-- Kolom waiting_* menyimpan substatus/keterangan Menunggu kini.
-- Flow kartu tetap memakai nilai lama, riwayat lama utuh.
-- ============================================================

alter table public.work_records add column if not exists waiting_kind text;
alter table public.work_records add column if not exists waiting_party text;
alter table public.work_records add column if not exists waiting_note text;
alter table public.work_records add column if not exists waiting_tool text;
alter table public.work_records add column if not exists waiting_follow_up date;
alter table public.work_records add column if not exists waiting_next_step text;
alter table public.work_records add column if not exists waiting_since timestamptz;

alter table public.work_records drop constraint if exists work_records_waiting_kind_check;
alter table public.work_records
  add constraint work_records_waiting_kind_check
  check (waiting_kind is null or waiting_kind in (
    'konfirmasi_owner', 'persetujuan_rab', 'sparepart',
    'alat_tidak_dibawa', 'jadwal_ulang', 'pembayaran'
  ));

create index if not exists work_records_waiting_follow_up_idx
  on public.work_records (waiting_follow_up)
  where waiting_kind is not null;

comment on column public.work_records.waiting_kind is
  'Substatus Menunggu workflow simple: konfirmasi_owner/persetujuan_rab/sparepart/alat_tidak_dibawa/jadwal_ulang/pembayaran';
comment on column public.work_records.waiting_note is
  'Keterangan menunggu 1-2 kalimat, tampil di kartu ringkas';
comment on column public.work_records.waiting_follow_up is
  'Tanggal estimasi follow-up pihak yang ditunggu';

-- ============================================================
-- BAGIAN 2 — Helper akun aktif / admin / kepemilikan
-- ============================================================
alter table public.profiles
  add column if not exists approval_status text;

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

-- ============================================================
-- BAGIAN 3 — Tabel Catatan Masalah, Foto, Laporan Hasil
-- ============================================================

-- Satu case masalah di kartu pekerjaan (satu kartu banyak case).
-- internal_note TIDAK pernah tampil ke pelanggan/dokumen publik.
create table if not exists public.work_problems (
  id uuid primary key default gen_random_uuid(),
  work_record_id uuid not null references public.work_records(id) on delete cascade,
  complaint text,
  problem_found text not null,
  cause text,
  action_taken text,
  parts text,
  result text,
  recommendation text,
  status text not null default 'terbuka'
    check (status in ('terbuka', 'menunggu', 'selesai')),
  internal_note text,
  sort_order integer not null default 10,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists work_problems_work_idx
  on public.work_problems (work_record_id, sort_order, created_at);
create index if not exists work_problems_created_by_idx
  on public.work_problems (created_by);
comment on table public.work_problems is
  'Catatan Masalah & Hasil per case di kartu pekerjaan GTG. internal_note tidak pernah tampil ke pelanggan.';

-- Foto Sebelum/Proses Kerja/Sesudah per case. Berkas di bucket
-- privat work-photos, path "<work_record_id>/<problem_id>/<foto>.jpg".
-- visibility report = boleh tampil Laporan Hasil; internal = tidak pernah.
create table if not exists public.work_problem_photos (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.work_problems(id) on delete cascade,
  work_record_id uuid not null references public.work_records(id) on delete cascade,
  kind text not null check (kind in ('sebelum', 'proses', 'sesudah')),
  caption text,
  visibility text not null default 'report'
    check (visibility in ('report', 'internal')),
  storage_path text not null,
  file_name text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists work_problem_photos_problem_idx
  on public.work_problem_photos (problem_id, created_at);
create index if not exists work_problem_photos_work_idx
  on public.work_problem_photos (work_record_id, created_at);
comment on table public.work_problem_photos is
  'Foto masalah GTG di bucket privat work-photos. Tidak publik, tidak Telegram; tampil hanya signed URL / laporan token+PIN.';

-- Laporan Hasil Pekerjaan: snapshot dibekukan saat dibuat, dokumen
-- terkirim tidak berubah diam-diam. Publik: token + PIN lewat API
-- server (PIN salah 5x = terkunci 15 menit).
create table if not exists public.work_reports (
  id uuid primary key default gen_random_uuid(),
  no bigint generated by default as identity,
  work_record_id uuid references public.work_records(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  issue_date date not null default current_date,
  snapshot jsonb not null default '{}'::jsonb,
  share_token text not null unique,
  share_enabled boolean not null default true,
  sign_pin text,
  pin_attempts integer not null default 0,
  pin_locked_until timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists work_reports_no_idx on public.work_reports (no);
create index if not exists work_reports_work_idx
  on public.work_reports (work_record_id, created_at desc);
create index if not exists work_reports_created_by_idx
  on public.work_reports (created_by);
comment on table public.work_reports is
  'Laporan Hasil Pekerjaan GTG (snapshot). Tanpa catatan internal/modal/rahasia. Publik token+PIN lewat API server.';

-- ============================================================
-- BAGIAN 4 — RLS kepemilikan (teknisi sendiri, admin semua)
-- ============================================================
do $$
declare r record; t text;
begin
  foreach t in array array['work_problems', 'work_problem_photos', 'work_reports']
  loop
    for r in select policyname from pg_policies
              where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', r.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy "gtg_kerja_milik_sendiri" on public.%I '
      || 'for all to authenticated '
      || 'using (public.own_data(created_by)) '
      || 'with check (public.own_data(created_by))', t);
  end loop;
end $$;

-- ============================================================
-- BAGIAN 5 — Bucket privat work-photos + policy storage
-- Path berkas: "<work_record_id>/<problem_id>/<foto>.jpg".
-- Akses mengikuti kepemilikan kartu pekerjaan induk.
-- ============================================================
insert into storage.buckets (id, name, public)
values ('work-photos', 'work-photos', false)
on conflict (id) do update set public = false;

create or replace function public.can_access_work_photo(p_name text)
returns boolean as $$
declare
  v_work_id uuid;
begin
  if p_name is null or p_name !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/' then
    return public.is_admin();
  end if;
  v_work_id := split_part(p_name, '/', 1)::uuid;
  return exists (
    select 1 from public.work_records w
    where w.id = v_work_id and public.own_data(w.created_by)
  );
exception when others then
  return public.is_admin();
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.can_access_work_photo(text) from public;
grant execute on function public.can_access_work_photo(text) to authenticated;

do $$
declare r record;
begin
  if to_regclass('storage.objects') is not null then
    for r in select policyname from pg_policies
              where schemaname = 'storage' and tablename = 'objects'
                and (coalesce(qual, '') like '%work-photos%'
                     or coalesce(with_check, '') like '%work-photos%')
    loop
      execute format('drop policy if exists %I on storage.objects', r.policyname);
    end loop;

    create policy "gtg_kerja_work_photos_select" on storage.objects
      for select to authenticated
      using (bucket_id = 'work-photos' and public.can_access_work_photo(name));
    create policy "gtg_kerja_work_photos_insert" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'work-photos' and public.can_access_work_photo(name));
    create policy "gtg_kerja_work_photos_update" on storage.objects
      for update to authenticated
      using (bucket_id = 'work-photos' and public.can_access_work_photo(name))
      with check (bucket_id = 'work-photos' and public.can_access_work_photo(name));
    create policy "gtg_kerja_work_photos_delete" on storage.objects
      for delete to authenticated
      using (bucket_id = 'work-photos' and public.can_access_work_photo(name));
  end if;
end $$;

-- Verifikasi cepat: tampil sebagai NOTICE di bawah SQL Editor.
do $$
begin
  raise notice 'Catatan Masalah & Laporan Hasil aktif: work_problems=%, work_problem_photos=%, work_reports=%, bucket work-photos privat=%',
    (select count(*) from public.work_problems),
    (select count(*) from public.work_problem_photos),
    (select count(*) from public.work_reports),
    exists (select 1 from storage.buckets where id = 'work-photos' and public = false);
end $$;
