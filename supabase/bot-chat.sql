-- ============================================================
-- Bot Chat GTG COMPUTER fase 1 (aturan + menu, tanpa model AI)
-- Jalankan SEKALI di Supabase project yang sama dengan it.gtg.my.id
-- (SQL Editor). Idempoten: aman dijalankan ulang.
--
-- Hanya MENAMBAH tabel bot_* baru. Tabel sistem GTG COMPUTER yang
-- sudah ada (pekerjaan, invoice, RAB, tanda terima, pelanggan)
-- tidak diubah sama sekali.
--
-- Keamanan: RLS aktif tanpa policy publik, akses anon/authenticated
-- dicabut. Hanya server bot di Vercel (service role) yang bisa
-- membaca/menulis tabel ini. Browser pengunjung tidak bisa langsung.
-- ============================================================

create table if not exists public.bot_conversations (
  id uuid primary key default gen_random_uuid(),
  lang text not null default 'id' check (lang in ('id', 'en')),
  page_url text,
  status text not null default 'baru'
    check (status in ('baru', 'booking', 'selesai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bot_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.bot_conversations(id) on delete set null,
  sender text not null check (sender in ('pengunjung', 'bot')),
  text text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.bot_bookings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.bot_conversations(id) on delete set null,
  name text not null,
  whatsapp text not null,
  service text not null,
  need text not null default '',
  area text not null default '',
  lang text not null default 'id' check (lang in ('id', 'en')),
  status text not null default 'baru'
    check (status in ('baru', 'dihubungi', 'selesai', 'batal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bot_messages_conversation_idx
  on public.bot_messages(conversation_id, created_at);
create index if not exists bot_bookings_status_idx
  on public.bot_bookings(status, created_at desc);
create index if not exists bot_bookings_whatsapp_idx
  on public.bot_bookings(whatsapp);

alter table public.bot_conversations enable row level security;
alter table public.bot_messages enable row level security;
alter table public.bot_bookings enable row level security;

revoke all on public.bot_conversations from anon, authenticated;
revoke all on public.bot_messages from anon, authenticated;
revoke all on public.bot_bookings from anon, authenticated;

grant select, insert, update, delete
  on public.bot_conversations, public.bot_messages, public.bot_bookings
  to service_role;

-- Cek hasil: tiga tabel bot_* harus muncul, RLS aktif.
select tablename, rowsecurity
  from pg_tables
 where schemaname = 'public'
   and tablename in ('bot_conversations', 'bot_messages', 'bot_bookings')
 order by tablename;
