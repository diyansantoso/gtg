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
