-- ============================================================
-- Bot Telegram pelanggan GTG COMPUTER (cek tanda terima/invoice/RAB)
-- Jalankan SEKALI di Supabase SQL Editor project gtg. Idempoten:
-- aman dijalankan ulang. Panduan lengkap: docs/telegram-bot.md
--
-- Dua tabel kecil milik bot sendiri:
-- - telegram_bot_pending  : dokumen yang menunggu PIN per chat
-- - telegram_bot_sessions : dokumen terverifikasi PIN per chat,
--   untuk tombol Cek Lagi/Riwayat dan notifikasi status berubah.
--
-- Kedua tabel TERKUNCI (RLS aktif, tanpa policy/grant untuk anon
-- maupun pengguna login). Hanya server aplikasi (service role di
-- Vercel) yang bisa membaca/menulisnya. Bot hanya MEMBACA tabel
-- dokumen yang sudah ada; tidak mengubah data pelanggan.
-- ============================================================

create table if not exists public.telegram_bot_pending (
  chat_id bigint primary key,
  kind text check (kind in ('invoice', 'rab', 'receipt')),
  doc_token text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_bot_sessions (
  session_key text primary key,
  chat_id bigint not null,
  kind text not null check (kind in ('invoice', 'rab', 'receipt')),
  doc_token text not null,
  last_status text,
  last_estimated_done date,
  notify boolean not null default true,
  verified_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chat_id, kind, doc_token)
);

create index if not exists telegram_bot_sessions_doc_idx
  on public.telegram_bot_sessions (kind, doc_token);

alter table public.telegram_bot_pending enable row level security;
alter table public.telegram_bot_sessions enable row level security;

-- Tanpa policy/grant: anon dan pengguna login tidak bisa mengakses.
-- Service role (server Vercel) melewati RLS untuk keperluan bot.
revoke all on public.telegram_bot_pending from anon, authenticated;
revoke all on public.telegram_bot_sessions from anon, authenticated;
