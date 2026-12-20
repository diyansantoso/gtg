-- ============================================================
-- GTG COMPUTER — Dashboard traffic real-time gtg.my.id
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- Privasi:
-- - Tidak ada IP lengkap, nama, email, nomor WA, cookie pihak
--   ketiga, query string, atau isi pesan yang disimpan.
-- - visitor/session id acak dari browser di-hash di server
--   sebelum masuk tabel ini (yang tersimpan hanya hash).
-- - Negara/kota kasar hanya bila header platform (Vercel/
--   Cloudflare) menyediakannya; bila tidak, kolom kosong.
--
-- Keamanan:
-- - RLS aktif dan TIDAK ada policy untuk anon/authenticated,
--   jadi publik dan pengguna login biasa tidak bisa membaca
--   maupun menulis tabel ini langsung.
-- - Tulis hanya lewat API server it.gtg.my.id memakai
--   service_role (POST /api/traffic/collect, CORS terbatas).
-- - Baca hanya lewat API server khusus admin aktif
--   (GET /api/traffic) yang memanggil RPC di bawah ini.
-- - RPC hanya boleh dieksekusi service_role.
-- ============================================================

create table if not exists public.traffic_events (
  id bigint generated always as identity primary key,
  event_type text not null
    check (event_type in ('pageview', 'heartbeat', 'whatsapp_click')),
  visitor_hash text not null check (char_length(visitor_hash) between 16 and 128),
  session_hash text not null check (char_length(session_hash) between 16 and 128),
  path text not null check (char_length(path) between 1 and 300 and left(path, 1) = '/'),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 120),
  source text not null default 'langsung'
    check (source in ('langsung', 'google', 'facebook', 'instagram', 'tiktok', 'whatsapp', 'lainnya')),
  device text not null default 'tidak diketahui'
    check (device in ('hp', 'tablet', 'komputer', 'tidak diketahui')),
  country text check (country is null or char_length(country) <= 80),
  city text check (city is null or char_length(city) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists traffic_events_created_idx
  on public.traffic_events (created_at desc);
create index if not exists traffic_events_type_created_idx
  on public.traffic_events (event_type, created_at desc);
create index if not exists traffic_events_session_created_idx
  on public.traffic_events (session_hash, created_at desc);

alter table public.traffic_events enable row level security;

-- Tutup akses langsung dari browser/publik. service_role tetap
-- bisa bekerja (melewati RLS) dan hanya dipakai di server.
revoke all on table public.traffic_events from public;
revoke all on table public.traffic_events from anon;
revoke all on table public.traffic_events from authenticated;
grant select, insert, delete on table public.traffic_events to service_role;

-- ---------- Agregasi dashboard (dipanggil API admin) ----------
-- "Hari ini" mengikuti tanggal Asia/Makassar (WITA).
-- Online = sesi dengan event apa pun dalam 60 detik terakhir.
create or replace function public.traffic_dashboard()
returns jsonb as $$
declare
  v_today timestamptz :=
    (date_trunc('day', now() at time zone 'Asia/Makassar')
       at time zone 'Asia/Makassar');
  v_online_since timestamptz := now() - interval '60 seconds';
  v_result jsonb;
begin
  select jsonb_build_object(
    'online_now', (
      select count(distinct session_hash)
        from public.traffic_events
       where created_at >= v_online_since
    ),
    'visitors_today', (
      select count(distinct visitor_hash)
        from public.traffic_events
       where created_at >= v_today
    ),
    'pageviews_today', (
      select count(*)
        from public.traffic_events
       where created_at >= v_today and event_type = 'pageview'
    ),
    'whatsapp_clicks_today', (
      select count(*)
        from public.traffic_events
       where created_at >= v_today and event_type = 'whatsapp_click'
    ),
    'active_pages', coalesce((
      select jsonb_agg(row_to_json(p) order by p.online desc, p.path)
        from (
          select path, count(distinct session_hash)::int as online
            from public.traffic_events
           where created_at >= v_online_since
           group by path
           order by online desc, path
           limit 8
        ) p
    ), '[]'::jsonb),
    'sources_today', coalesce((
      select jsonb_agg(row_to_json(s) order by s.pageviews desc, s.source)
        from (
          select source, count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
           group by source
           order by pageviews desc, source
           limit 8
        ) s
    ), '[]'::jsonb),
    'devices_today', coalesce((
      select jsonb_agg(row_to_json(d) order by d.pageviews desc, d.device)
        from (
          select device, count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
           group by device
           order by pageviews desc, device
           limit 8
        ) d
    ), '[]'::jsonb),
    'locations_today', coalesce((
      select jsonb_agg(row_to_json(l) order by l.pageviews desc, l.label)
        from (
          select
            case
              when city is not null and country is not null
                then city || ', ' || country
              else coalesce(city, country)
            end as label,
            count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
             and (city is not null or country is not null)
           group by label
           order by pageviews desc, label
           limit 8
        ) l
    ), '[]'::jsonb),
    'last_event_at', (
      select max(created_at) from public.traffic_events
    ),
    'generated_at', now()
  ) into v_result;

  return v_result;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_dashboard() from public;
revoke all on function public.traffic_dashboard() from anon;
revoke all on function public.traffic_dashboard() from authenticated;
grant execute on function public.traffic_dashboard() to service_role;

-- ---------- Retensi: hapus event lebih dari 90 hari ----------
-- Hanya service_role yang bisa menjalankan. Panggil berkala
-- dari SQL Editor bila perlu:
--   select public.traffic_cleanup_old();
-- atau jadwalkan dengan pg_cron bila ekstensinya aktif.
create or replace function public.traffic_cleanup_old()
returns bigint as $$
declare
  v_deleted bigint;
begin
  delete from public.traffic_events
   where created_at < now() - interval '90 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_cleanup_old() from public;
revoke all on function public.traffic_cleanup_old() from anon;
revoke all on function public.traffic_cleanup_old() from authenticated;
grant execute on function public.traffic_cleanup_old() to service_role;
