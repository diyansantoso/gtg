-- Pembayaran nyata Tahap 3 — it.gtg.my.id (30 Desember 2026)
-- Jalankan SEKALI di Supabase SQL Editor project gtg. Idempoten:
-- aman diulang, tidak menghapus data pembayaran yang ada.
-- Menambah kolom audit koreksi & pembatalan (void) pembayaran.
-- Pembayaran yang dibatalkan tetap tersimpan untuk audit, tetapi
-- aplikasi tidak menghitungnya sebagai uang masuk/sisa/status.
-- Rollback: kolom boleh dibiarkan; aplikasi lama mengabaikannya.
-- Backup: backup terenkripsi mingguan GTG tetap berjalan; sebelum
-- perubahan besar database, pastikan backup terakhir ada.

alter table public.payments add column if not exists voided_at timestamptz;
alter table public.payments add column if not exists void_reason text;
alter table public.payments add column if not exists voided_by uuid;
alter table public.payments add column if not exists corrected_at timestamptz;
alter table public.payments add column if not exists correction_reason text;
alter table public.payments add column if not exists corrected_by uuid;

create index if not exists payments_invoice_paid_idx
  on public.payments (invoice_id, paid_at desc);
create index if not exists payments_paid_at_idx
  on public.payments (paid_at desc) where voided_at is null;

comment on column public.payments.voided_at is
  'Pembayaran dibatalkan admin; tidak dihitung uang masuk/sisa/status.';
comment on column public.payments.correction_reason is
  'Alasan koreksi terakhir oleh admin (audit).';
