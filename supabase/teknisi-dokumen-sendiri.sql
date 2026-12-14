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
-- - Pelanggan (clients) tetap bersama agar teknisi bisa membuat
--   dokumen untuk pelanggan yang sama; hapus pelanggan hanya
--   admin (ditegakkan aplikasi).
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
grant execute on function public.is_admin() from public;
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
