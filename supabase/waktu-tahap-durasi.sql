-- ============================================================
-- GTG COMPUTER — Waktu Tiap Tahap + Analisa Durasi (Tahap I)
-- Jalankan SEKALI di Supabase SQL Editor (project gtg).
-- Idempoten: aman dijalankan ulang, tidak menghapus data.
--
-- SATU-SATUNYA SQL tambahan sesudah paket SQL yang sudah sukses
-- 31 Desember 2026. SQL paket sebelumnya JANGAN diulang untuk
-- tahap ini.
--
-- Tabel work_stage_events: satu baris per transisi tahap kartu
-- pekerjaan (Booking Masuk sampai Lunas). Aplikasi mencatatnya
-- OTOMATIS setiap tombol tahap ditekan; tidak ada isian manual
-- untuk analisa. Sebelum SQL ini dijalankan aplikasi tetap
-- jalan penuh: semua proses bisa disimpan, hanya waktu tahap
-- yang belum tercatat dan analisa durasi menampilkan notice
-- aktivasi. Data lama tanpa catatan tahap tidak dikarang.
--
-- Keamanan: hanya pengguna aktif yang bisa mencatat tahap kartu
-- miliknya (admin semua kartu; teknisi kartu buatannya, atau
-- kartu yang invoice/RAB terhubungnya buatannya). Membaca hanya
-- kartu sendiri/admin. Tidak ada policy update/delete: catatan
-- waktu tidak diubah dari aplikasi. Kartu dihapus = catatan
-- tahapnya ikut terhapus (cascade).
-- ============================================================

create table if not exists public.work_stage_events (
  id uuid primary key default gen_random_uuid(),
  work_record_id uuid not null
    references public.work_records(id) on delete cascade,
  stage text not null check (stage in (
    'booking', 'survey', 'rab_dibuat', 'menunggu_persetujuan_rab',
    'rab_disetujui', 'terjadwal', 'berangkat', 'dikerjakan_lokasi',
    'selesai_lokasi', 'barang_workshop', 'menunggu_sparepart',
    'sparepart_datang', 'siap_diantar', 'antar_kembali',
    'kunjungan_lagi', 'ditunda', 'selesai', 'invoice_dibuat',
    'pembayaran_pertama', 'belum_lunas', 'lunas'
  )),
  occurred_at timestamptz not null default now(),
  source text not null default 'otomatis' check (source in (
    'otomatis', 'jadwal', 'rab', 'invoice', 'pembayaran', 'kas',
    'tanda_terima', 'edit', 'dicatat_belakangan'
  )),
  is_backfilled boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists work_stage_events_work_idx
  on public.work_stage_events (work_record_id, occurred_at);
create index if not exists work_stage_events_stage_idx
  on public.work_stage_events (stage, occurred_at);

comment on table public.work_stage_events is
  'Catatan waktu otomatis tiap tahap kartu pekerjaan untuk analisa durasi. Internal, tidak tampil ke pelanggan.';

-- Helper kepemilikan mengikuti pola teknisi-dokumen-sendiri.
-- Didefinisikan ulang di sini agar file ini berdiri sendiri
-- (create or replace, isi sama, aman diulang).
create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
      and approval_status = 'aktif' and is_active
  );
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.is_approved()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid()
      and approval_status = 'aktif' and is_active
  );
end;
$$ language plpgsql security definer set search_path = public;

create or replace function public.own_data(p_created_by uuid)
returns boolean as $$
begin
  return public.is_admin()
      or (public.is_approved() and p_created_by is not null
          and p_created_by = auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to authenticated;
revoke all on function public.own_data(uuid) from public;
grant execute on function public.own_data(uuid) to authenticated;

alter table public.work_stage_events enable row level security;
revoke all on public.work_stage_events from anon;
grant select, insert on public.work_stage_events to authenticated;

drop policy if exists "gtg_kerja_tahap_baca" on public.work_stage_events;
create policy "gtg_kerja_tahap_baca" on public.work_stage_events
  for select to authenticated
  using (exists (
    select 1 from public.work_records w
    where w.id = work_stage_events.work_record_id
      and public.own_data(w.created_by)
  ));

drop policy if exists "gtg_kerja_tahap_catat" on public.work_stage_events;
create policy "gtg_kerja_tahap_catat" on public.work_stage_events
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_approved()
    and (
      exists (
        select 1 from public.work_records w
        where w.id = work_stage_events.work_record_id
          and public.own_data(w.created_by)
      )
      or exists (
        select 1 from public.invoices i
        where i.work_record_id = work_stage_events.work_record_id
          and public.own_data(i.created_by)
      )
      or exists (
        select 1 from public.rabs r
        where r.work_record_id = work_stage_events.work_record_id
          and public.own_data(r.created_by)
      )
    )
  );

-- Sengaja tidak ada policy update/delete.

-- ============================================================
-- Aturan satu-satu (penegasan Diyan 31 Desember 2026):
-- satu kartu Pekerjaan hanya satu RAB aktif, satu Invoice
-- aktif, satu Tanda Terima aktif, satu Jadwal aktif per jenis.
-- Dokumen batal/arsip tidak menghalangi pengganti.
--
-- Index unik parsial di bawah HANYA dibuat bila data lama
-- bersih. Bila data lama terlanjur dobel, SQL ini TIDAK gagal:
-- dobelnya dilaporkan lewat NOTICE + kolom bukti di select
-- terakhir, index untuk tabel itu dilewati, dan sesudah dobel
-- dirapikan (batalkan/arsipkan yang berlebih dari aplikasi)
-- jalankan ulang file ini sekali lagi untuk memasang indexnya.
-- Aplikasi sendiri sudah menolak dobel baru dari tombol/store,
-- jadi tidak ada dobel baru selama index belum terpasang.
-- ============================================================
do $$
declare
  v_dobel bigint;
begin
  -- Invoice aktif per kartu
  select count(*) into v_dobel from (
    select work_record_id from public.invoices
    where work_record_id is not null and status <> 'batal'
    group by work_record_id having count(*) > 1
  ) d;
  if v_dobel = 0 then
    execute 'create unique index if not exists invoices_satu_aktif_per_kartu
      on public.invoices (work_record_id)
      where work_record_id is not null and status <> ''batal''';
  else
    raise notice 'DOBEL invoice aktif: % kartu punya lebih dari satu invoice aktif. Index satu-invoice dilewati; rapikan dulu (batalkan yang berlebih), lalu jalankan ulang SQL ini.', v_dobel;
  end if;

  -- RAB aktif per kartu
  select count(*) into v_dobel from (
    select work_record_id from public.rabs
    where work_record_id is not null and status <> 'batal'
    group by work_record_id having count(*) > 1
  ) d;
  if v_dobel = 0 then
    execute 'create unique index if not exists rabs_satu_aktif_per_kartu
      on public.rabs (work_record_id)
      where work_record_id is not null and status <> ''batal''';
  else
    raise notice 'DOBEL RAB aktif: % kartu punya lebih dari satu RAB aktif. Index satu-RAB dilewati; rapikan dulu (batalkan yang berlebih), lalu jalankan ulang SQL ini.', v_dobel;
  end if;

  -- Satu RAB hanya menempel ke satu kartu lewat work_records.rab_id
  select count(*) into v_dobel from (
    select rab_id from public.work_records
    where rab_id is not null
    group by rab_id having count(*) > 1
  ) d;
  if v_dobel = 0 then
    execute 'create unique index if not exists work_records_satu_kartu_per_rab
      on public.work_records (rab_id) where rab_id is not null';
  else
    raise notice 'DOBEL rab_id: % RAB menempel ke lebih dari satu kartu. Index dilewati; rapikan dulu, lalu jalankan ulang SQL ini.', v_dobel;
  end if;

  -- Tanda terima aktif per kartu (sudah diambil = arsip)
  if to_regclass('public.receipts') is not null then
    select count(*) into v_dobel from (
      select work_record_id from public.receipts
      where work_record_id is not null and status <> 'sudah_diambil'
      group by work_record_id having count(*) > 1
    ) d;
    if v_dobel = 0 then
      execute 'create unique index if not exists receipts_satu_aktif_per_kartu
        on public.receipts (work_record_id)
        where work_record_id is not null and status <> ''sudah_diambil''';
    else
      raise notice 'DOBEL tanda terima aktif: % kartu punya lebih dari satu tanda terima aktif. Index dilewati; rapikan dulu, lalu jalankan ulang SQL ini.', v_dobel;
    end if;
  end if;

  -- Jadwal aktif per kartu per jenis (selesai/batal = arsip).
  -- kind kosong data lama dianggap 'keluar', sama seperti aplikasi.
  select count(*) into v_dobel from (
    select work_record_id, coalesce(kind, 'keluar') as jenis
    from public.schedules
    where work_record_id is not null and status = 'terjadwal'
    group by work_record_id, coalesce(kind, 'keluar')
    having count(*) > 1
  ) d;
  if v_dobel = 0 then
    execute 'create unique index if not exists schedules_satu_aktif_per_kartu_jenis
      on public.schedules (work_record_id, coalesce(kind, ''keluar''))
      where work_record_id is not null and status = ''terjadwal''';
  else
    raise notice 'DOBEL jadwal aktif sejenis: % pasangan kartu+jenis punya lebih dari satu jadwal aktif. Index dilewati; rapikan dulu (batalkan yang berlebih), lalu jalankan ulang SQL ini.', v_dobel;
  end if;

  -- Satu invoice hanya hasil konversi satu RAB
  select count(*) into v_dobel from (
    select invoice_id from public.rabs
    where invoice_id is not null
    group by invoice_id having count(*) > 1
  ) d;
  if v_dobel = 0 then
    execute 'create unique index if not exists rabs_satu_rab_per_invoice
      on public.rabs (invoice_id) where invoice_id is not null';
  else
    raise notice 'DOBEL invoice hasil RAB: % invoice ditunjuk lebih dari satu RAB. Index dilewati; rapikan dulu, lalu jalankan ulang SQL ini.', v_dobel;
  end if;
end $$;

-- Query cek dobel manual (boleh dijalankan kapan saja, hanya
-- membaca): ganti nama tabel/kolom sesuai kebutuhan.
--   select work_record_id, count(*) from public.invoices
--    where work_record_id is not null and status <> 'batal'
--    group by work_record_id having count(*) > 1;

-- Bukti hasil: tabel siap + jumlah catatan tahap yang sudah ada
-- (0 wajar sebelum ada transisi sesudah SQL ini) + jumlah dobel
-- aturan satu-satu yang masih ada (semua 0 = index terpasang).
select
  (select count(*) from public.work_stage_events)
    as catatan_tahap_tercatat,
  (select count(*) from public.work_stage_events where is_backfilled)
    as dicatat_belakangan,
  (select count(*) from (
     select 1 from public.invoices
     where work_record_id is not null and status <> 'batal'
     group by work_record_id having count(*) > 1) d)
    as dobel_invoice_aktif,
  (select count(*) from (
     select 1 from public.rabs
     where work_record_id is not null and status <> 'batal'
     group by work_record_id having count(*) > 1) d)
    as dobel_rab_aktif,
  (select count(*) from (
     select 1 from public.schedules
     where work_record_id is not null and status = 'terjadwal'
     group by work_record_id, coalesce(kind, 'keluar')
     having count(*) > 1) d)
    as dobel_jadwal_aktif_sejenis;
