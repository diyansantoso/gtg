-- Edit Riwayat Tahap khusus admin (31 Desember 2026).
-- Mengizinkan admin mengoreksi/menghapus catatan tahap kasus
-- lewat/dicatat belakangan. Teknisi tetap hanya catat tahap baru.
-- Jalankan sekali di Supabase SQL Editor project gtg.
grant update, delete on public.work_stage_events to authenticated;
drop policy if exists "gtg_kerja_tahap_edit_admin" on public.work_stage_events;
create policy "gtg_kerja_tahap_edit_admin" on public.work_stage_events
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "gtg_kerja_tahap_hapus_admin" on public.work_stage_events;
create policy "gtg_kerja_tahap_hapus_admin" on public.work_stage_events
  for delete to authenticated using (public.is_admin());
select
  exists (select 1 from pg_policies where schemaname='public' and tablename='work_stage_events' and policyname='gtg_kerja_tahap_edit_admin') as edit_admin_ada,
  exists (select 1 from pg_policies where schemaname='public' and tablename='work_stage_events' and policyname='gtg_kerja_tahap_hapus_admin') as hapus_admin_ada;
