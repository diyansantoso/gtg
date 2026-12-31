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
