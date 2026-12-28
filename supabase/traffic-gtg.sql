-- ============================================================
-- GTG COMPUTER — Dashboard traffic real-time gtg.my.id
-- Jalankan SEKALI di Supabase SQL Editor project gtg.
-- Idempoten: aman dijalankan ulang.
--
-- Privasi:
-- - Tidak ada nama, email, nomor WA, cookie pihak ketiga, query
--   string, isi pesan, atau User-Agent mentah yang disimpan.
-- - visitor/session id acak dari browser di-hash di server
--   sebelum masuk tabel ini (yang tersimpan hanya hash).
-- - IP pengunjung disimpan atas permintaan Diyan (20 Des 2026)
--   hanya untuk ringkasan admin di dashboard Traffic: tabel ini
--   tertutup RLS tanpa policy publik, IP tidak tampil ke
--   publik/teknisi, dan ikut terhapus cleanup retensi 90 hari.
-- - Browser/OS adalah kategori hasil parse server; ukuran layar
--   dari tracker. Negara/kota kasar hanya bila header platform
--   (Vercel/Cloudflare) menyediakannya; bila tidak, kolom kosong.
-- - Data lama sebelum kolom baru ada: browser/os/ip/layar kosong
--   dan dashboard menampilkannya sebagai "Tidak diketahui".
-- - Daftar per pengunjung/sesi (20 Des 2026): kode pendek 6
--   karakter dari session_hash (hash penuh tidak pernah keluar
--   dari RPC), maks 100 sesi terakhir aktif hari ini (WITA).
--   IP per sesi hanya untuk dashboard admin, sama seperti
--   ringkasan IP di atas.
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
  browser text check (browser is null or browser in
    ('Chrome', 'Edge', 'Firefox', 'Safari', 'Samsung Internet',
     'lainnya', 'tidak diketahui')),
  os text check (os is null or os in
    ('Android', 'iOS', 'Windows', 'macOS', 'Linux',
     'lainnya', 'tidak diketahui')),
  ip_address text check (ip_address is null or char_length(ip_address) <= 45),
  screen_width integer check (screen_width is null
    or screen_width between 200 and 10000),
  screen_height integer check (screen_height is null
    or screen_height between 200 and 10000),
  created_at timestamptz not null default now()
);

-- Kolom ringkasan per perangkat (20 Des 2026) untuk tabel yang
-- sudah terbuat dari versi file sebelumnya. Idempoten.
alter table public.traffic_events
  add column if not exists browser text check (browser is null or browser in
    ('Chrome', 'Edge', 'Firefox', 'Safari', 'Samsung Internet',
     'lainnya', 'tidak diketahui'));
alter table public.traffic_events
  add column if not exists os text check (os is null or os in
    ('Android', 'iOS', 'Windows', 'macOS', 'Linux',
     'lainnya', 'tidak diketahui'));
alter table public.traffic_events
  add column if not exists ip_address text
    check (ip_address is null or char_length(ip_address) <= 45);
alter table public.traffic_events
  add column if not exists screen_width integer
    check (screen_width is null or screen_width between 200 and 10000);
alter table public.traffic_events
  add column if not exists screen_height integer
    check (screen_height is null or screen_height between 200 and 10000);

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
    'browsers_today', coalesce((
      select jsonb_agg(row_to_json(b) order by b.pageviews desc, b.browser)
        from (
          select coalesce(browser, 'tidak diketahui') as browser,
                 count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
           group by coalesce(browser, 'tidak diketahui')
           order by pageviews desc, browser
           limit 8
        ) b
    ), '[]'::jsonb),
    'os_today', coalesce((
      select jsonb_agg(row_to_json(o) order by o.pageviews desc, o.os)
        from (
          select coalesce(os, 'tidak diketahui') as os,
                 count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
           group by coalesce(os, 'tidak diketahui')
           order by pageviews desc, os
           limit 8
        ) o
    ), '[]'::jsonb),
    'countries_today', coalesce((
      select jsonb_agg(row_to_json(c) order by c.pageviews desc, c.country)
        from (
          select coalesce(country, 'tidak diketahui') as country,
                 count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
           group by coalesce(country, 'tidak diketahui')
           order by pageviews desc, country
           limit 8
        ) c
    ), '[]'::jsonb),
    'screens_today', coalesce((
      select jsonb_agg(row_to_json(sc) order by sc.pageviews desc, sc.label)
        from (
          select
            case
              when screen_width is not null and screen_height is not null
                then screen_width || ' × ' || screen_height
              else 'tidak diketahui'
            end as label,
            count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_today and event_type = 'pageview'
           group by label
           order by pageviews desc, label
           limit 8
        ) sc
    ), '[]'::jsonb),
    'ips_today', coalesce((
      select jsonb_agg(row_to_json(i) order by i.last_seen desc)
        from (
          select ip_address as ip,
                 count(*) filter (where event_type = 'pageview')::int
                   as pageviews,
                 max(created_at) as last_seen
            from public.traffic_events
           where created_at >= v_today and ip_address is not null
           group by ip_address
           order by last_seen desc
           limit 20
        ) i
    ), '[]'::jsonb),
    'visitors_today_list', coalesce((
      select jsonb_agg(row_to_json(v) order by v.last_seen desc)
        from (
          with sesi as (
            select session_hash,
                   min(created_at) as first_seen,
                   max(created_at) as last_seen,
                   count(*) filter (where event_type = 'pageview')::int
                     as pageviews,
                   coalesce(bool_or(event_type = 'whatsapp_click'), false)
                     as whatsapp_clicked
              from public.traffic_events
             where created_at >= v_today
             group by session_hash
             order by max(created_at) desc
             limit 100
          ),
          terakhir as (
            select distinct on (e.session_hash)
                   e.session_hash, e.path, e.source, e.device,
                   e.browser, e.os, e.country, e.city, e.ip_address,
                   e.screen_width, e.screen_height
              from public.traffic_events e
              join sesi on sesi.session_hash = e.session_hash
             where e.created_at >= v_today
             order by e.session_hash, e.created_at desc, e.id desc
          )
          select upper(left(sesi.session_hash, 6)) as code,
                 sesi.last_seen >= v_online_since as online,
                 terakhir.device,
                 coalesce(terakhir.browser, 'tidak diketahui') as browser,
                 coalesce(terakhir.os, 'tidak diketahui') as os,
                 case
                   when terakhir.screen_width is not null
                    and terakhir.screen_height is not null
                     then terakhir.screen_width || ' × '
                          || terakhir.screen_height
                   else 'tidak diketahui'
                 end as screen,
                 terakhir.path as last_page,
                 terakhir.source,
                 coalesce(terakhir.country, 'tidak diketahui') as country,
                 terakhir.city,
                 terakhir.ip_address,
                 sesi.first_seen,
                 sesi.last_seen,
                 greatest(0, extract(epoch from
                   (sesi.last_seen - sesi.first_seen))::int)
                   as duration_seconds,
                 sesi.pageviews,
                 sesi.whatsapp_clicked
            from sesi
            join terakhir on terakhir.session_hash = sesi.session_hash
           order by sesi.last_seen desc
        ) v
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
-- Termasuk kolom ip_address: IP pengunjung tidak disimpan lebih
-- dari 90 hari bila cleanup ini dijalankan berkala.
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

-- ============================================================
-- Agregat harian untuk pilihan rentang dashboard (28 Des 2026):
-- 7 hari, 30 hari, 90 hari, 1 tahun, sepanjang masa.
--
-- - traffic_daily_agg: satu baris per hari (WITA) berisi angka
--   saja — pageviews, pengunjung unik hari itu, sesi, klik WA.
-- - traffic_daily_dim_agg: angka per hari per dimensi
--   (halaman/sumber/referrer/perangkat/browser/OS/negara).
-- - TIDAK ada IP, hash pengunjung/sesi, atau data per orang di
--   tabel agregat ini, jadi aman disimpan lebih dari 90 hari
--   untuk rentang 1 tahun dan sepanjang masa. Event mentah
--   (termasuk IP) tetap dibersihkan retensi 90 hari seperti
--   sebelumnya lewat traffic_cleanup_old().
-- - "Sepanjang masa" = sejak tracker mulai mencatat; hari
--   pertama data terbaca dari agregat/event, tidak dikarang.
-- - Pengunjung rentang = jumlah pengunjung unik per hari
--   (orang yang datang di dua hari berbeda terhitung di kedua
--   hari), karena hash tidak disimpan jangka panjang.
-- ============================================================

create table if not exists public.traffic_daily_agg (
  day date primary key,
  pageviews integer not null default 0,
  visitors integer not null default 0,
  sessions integer not null default 0,
  whatsapp_clicks integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.traffic_daily_dim_agg (
  day date not null,
  dimension text not null check (dimension in
    ('path', 'source', 'referrer', 'device', 'browser', 'os', 'country')),
  label text not null check (char_length(label) between 1 and 300),
  pageviews integer not null default 0,
  primary key (day, dimension, label)
);

create index if not exists traffic_daily_dim_agg_dim_day_idx
  on public.traffic_daily_dim_agg (dimension, day desc);

alter table public.traffic_daily_agg enable row level security;
alter table public.traffic_daily_dim_agg enable row level security;
revoke all on table public.traffic_daily_agg from public;
revoke all on table public.traffic_daily_agg from anon;
revoke all on table public.traffic_daily_agg from authenticated;
revoke all on table public.traffic_daily_dim_agg from public;
revoke all on table public.traffic_daily_dim_agg from anon;
revoke all on table public.traffic_daily_dim_agg from authenticated;
grant select, insert, update, delete
  on table public.traffic_daily_agg to service_role;
grant select, insert, update, delete
  on table public.traffic_daily_dim_agg to service_role;

-- Hitung ulang agregat untuk rentang hari [p_from, p_to] (WITA)
-- dari traffic_events. Hanya untuk hari yang event mentahnya
-- masih ada; jangan panggil untuk hari yang sudah dibersihkan
-- cleanup 90 hari karena agregat lamanya akan tertimpa kosong.
create or replace function public.traffic_rollup_days(p_from date, p_to date)
returns void as $$
begin
  delete from public.traffic_daily_agg
   where day between p_from and p_to;
  delete from public.traffic_daily_dim_agg
   where day between p_from and p_to;

  insert into public.traffic_daily_agg
    (day, pageviews, visitors, sessions, whatsapp_clicks, updated_at)
  select (created_at at time zone 'Asia/Makassar')::date as day,
         count(*) filter (where event_type = 'pageview')::int,
         count(distinct visitor_hash)::int,
         count(distinct session_hash)::int,
         count(*) filter (where event_type = 'whatsapp_click')::int,
         now()
    from public.traffic_events
   where (created_at at time zone 'Asia/Makassar')::date
         between p_from and p_to
   group by 1;

  insert into public.traffic_daily_dim_agg (day, dimension, label, pageviews)
  select day, dimension, label, count(*)::int
    from (
      select (created_at at time zone 'Asia/Makassar')::date as day,
             'path' as dimension, path as label
        from public.traffic_events where event_type = 'pageview'
      union all
      select (created_at at time zone 'Asia/Makassar')::date,
             'source', source
        from public.traffic_events where event_type = 'pageview'
      union all
      select (created_at at time zone 'Asia/Makassar')::date,
             'referrer', coalesce(referrer_host, 'langsung')
        from public.traffic_events where event_type = 'pageview'
      union all
      select (created_at at time zone 'Asia/Makassar')::date,
             'device', device
        from public.traffic_events where event_type = 'pageview'
      union all
      select (created_at at time zone 'Asia/Makassar')::date,
             'browser', coalesce(browser, 'tidak diketahui')
        from public.traffic_events where event_type = 'pageview'
      union all
      select (created_at at time zone 'Asia/Makassar')::date,
             'os', coalesce(os, 'tidak diketahui')
        from public.traffic_events where event_type = 'pageview'
      union all
      select (created_at at time zone 'Asia/Makassar')::date,
             'country', coalesce(country, 'tidak diketahui')
        from public.traffic_events where event_type = 'pageview'
    ) e
   where day between p_from and p_to
   group by day, dimension, label;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_rollup_days(date, date) from public;
revoke all on function public.traffic_rollup_days(date, date) from anon;
revoke all on function public.traffic_rollup_days(date, date) from authenticated;
grant execute on function public.traffic_rollup_days(date, date)
  to service_role;

-- Rollup berkala yang aman dipanggil server: hanya 3 hari
-- terakhir (event mentahnya pasti masih ada), supaya agregat
-- hari ini/kemarin selalu segar sebelum cleanup 90 hari.
create or replace function public.traffic_rollup_recent()
returns void as $$
declare
  v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  perform public.traffic_rollup_days(v_today - 2, v_today);
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_rollup_recent() from public;
revoke all on function public.traffic_rollup_recent() from anon;
revoke all on function public.traffic_rollup_recent() from authenticated;
grant execute on function public.traffic_rollup_recent() to service_role;

-- Backfill awal: isi agregat untuk hari-hari lama yang belum
-- ada di agregat, dari event yang masih tersimpan. Hari yang
-- sudah ada agregatnya tidak disentuh, jadi aman dijalankan
-- ulang walau event lama sudah dibersihkan cleanup.
create or replace function public.traffic_backfill_daily()
returns void as $$
declare
  v_day date;
begin
  for v_day in
    select distinct (created_at at time zone 'Asia/Makassar')::date
      from public.traffic_events
     where (created_at at time zone 'Asia/Makassar')::date not in
           (select day from public.traffic_daily_agg)
  loop
    perform public.traffic_rollup_days(v_day, v_day);
  end loop;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_backfill_daily() from public;
revoke all on function public.traffic_backfill_daily() from anon;
revoke all on function public.traffic_backfill_daily() from authenticated;
grant execute on function public.traffic_backfill_daily() to service_role;

-- Ringkasan satu rentang untuk dashboard admin.
-- p_days: 7 / 30 / 90 / 365, atau null = sepanjang masa
-- (sejak hari pertama tracker mencatat).
create or replace function public.traffic_range(p_days integer default null)
returns jsonb as $$
declare
  v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_first date;
  v_from date;
  v_span integer;
  v_bucket text;
  v_result jsonb;
begin
  -- Segarkan agregat 3 hari terakhir dulu (murah, data kecil).
  perform public.traffic_rollup_recent();

  select least(
           (select min(day) from public.traffic_daily_agg),
           (select (min(created_at) at time zone 'Asia/Makassar')::date
              from public.traffic_events)
         ) into v_first;
  if v_first is null then
    v_first := v_today;
  end if;

  if p_days is null or p_days <= 0 then
    v_from := v_first;
  else
    v_from := greatest(v_first, v_today - (p_days - 1));
  end if;
  v_span := (v_today - v_from) + 1;
  v_bucket := case
    when v_span <= 92 then 'day'
    when v_span <= 400 then 'week'
    else 'month'
  end;

  select jsonb_build_object(
    'range_days', p_days,
    'from_day', v_from,
    'to_day', v_today,
    'first_data_day', v_first,
    'bucket', v_bucket,
    'pageviews', coalesce((
      select sum(pageviews)::int from public.traffic_daily_agg
       where day between v_from and v_today), 0),
    'visitors', coalesce((
      select sum(visitors)::int from public.traffic_daily_agg
       where day between v_from and v_today), 0),
    'sessions', coalesce((
      select sum(sessions)::int from public.traffic_daily_agg
       where day between v_from and v_today), 0),
    'whatsapp_clicks', coalesce((
      select sum(whatsapp_clicks)::int from public.traffic_daily_agg
       where day between v_from and v_today), 0),
    'trend', coalesce((
      select jsonb_agg(row_to_json(t) order by t.bucket_start)
        from (
          select date_trunc(v_bucket, day)::date as bucket_start,
                 sum(pageviews)::int as pageviews,
                 sum(visitors)::int as visitors,
                 sum(whatsapp_clicks)::int as whatsapp_clicks
            from public.traffic_daily_agg
           where day between v_from and v_today
           group by 1
        ) t
    ), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select label, sum(pageviews)::int as pageviews
            from public.traffic_daily_dim_agg
           where dimension = 'path' and day between v_from and v_today
           group by label order by pageviews desc, label limit 10
        ) x
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select label, sum(pageviews)::int as pageviews
            from public.traffic_daily_dim_agg
           where dimension = 'source' and day between v_from and v_today
           group by label order by pageviews desc, label limit 8
        ) x
    ), '[]'::jsonb),
    'referrers', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select label, sum(pageviews)::int as pageviews
            from public.traffic_daily_dim_agg
           where dimension = 'referrer' and day between v_from and v_today
           group by label order by pageviews desc, label limit 10
        ) x
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select label, sum(pageviews)::int as pageviews
            from public.traffic_daily_dim_agg
           where dimension = 'device' and day between v_from and v_today
           group by label order by pageviews desc, label limit 8
        ) x
    ), '[]'::jsonb),
    'browsers', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select label, sum(pageviews)::int as pageviews
            from public.traffic_daily_dim_agg
           where dimension = 'browser' and day between v_from and v_today
           group by label order by pageviews desc, label limit 8
        ) x
    ), '[]'::jsonb),
    'countries', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select label, sum(pageviews)::int as pageviews
            from public.traffic_daily_dim_agg
           where dimension = 'country' and day between v_from and v_today
           group by label order by pageviews desc, label limit 8
        ) x
    ), '[]'::jsonb),
    'generated_at', now()
  ) into v_result;

  return v_result;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_range(integer) from public;
revoke all on function public.traffic_range(integer) from anon;
revoke all on function public.traffic_range(integer) from authenticated;
grant execute on function public.traffic_range(integer) to service_role;

-- Isi agregat dari event yang sudah ada (sekali jalan saat SQL
-- ini dijalankan; aman diulang, hari lama tidak ditimpa).
select public.traffic_backfill_daily();
select public.traffic_rollup_recent();

-- ============================================================
-- Detail lama + kesehatan penyimpanan (29 Des 2026)
-- Keputusan Diyan: detail per pengunjung disimpan lebih lama
-- karena data traffic GTG kecil.
-- - Detail pageview/whatsapp_click (halaman, sumber, perangkat,
--   browser, OS, negara/kota, layar, hash sesi) disimpan
--   SEPANJANG MASA.
-- - IP tetap khusus admin dan dikosongkan sesudah 90 hari.
-- - Heartbeat lebih dari 90 hari dihapus (hanya penanda online,
--   bukan detail kunjungan) supaya tabel tidak membengkak.
-- ============================================================

grant update on table public.traffic_events to service_role;

create or replace function public.traffic_retention_apply()
returns bigint as $$
declare
  v_ip_cleared bigint;
  v_heartbeat_deleted bigint;
begin
  update public.traffic_events
     set ip_address = null
   where ip_address is not null
     and created_at < now() - interval '90 days';
  get diagnostics v_ip_cleared = row_count;

  delete from public.traffic_events
   where event_type = 'heartbeat'
     and created_at < now() - interval '90 days';
  get diagnostics v_heartbeat_deleted = row_count;

  return v_ip_cleared + v_heartbeat_deleted;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_retention_apply() from public;
revoke all on function public.traffic_retention_apply() from anon;
revoke all on function public.traffic_retention_apply() from authenticated;
grant execute on function public.traffic_retention_apply() to service_role;

-- Fungsi lama diarahkan ke aturan baru supaya tidak ada lagi
-- penghapusan detail pageview/whatsapp_click di atas 90 hari.
create or replace function public.traffic_cleanup_old()
returns bigint as $$
begin
  return public.traffic_retention_apply();
end;
$$ language plpgsql security definer set search_path = public;

-- Detail sesi lama untuk dashboard admin. p_days null =
-- sepanjang masa. IP hanya dikembalikan bila sesi terakhir
-- aktif dalam 90 hari, walau baris lama belum dibersihkan.
create or replace function public.traffic_detail_sessions(
  p_days integer default 30,
  p_limit integer default 200
)
returns jsonb as $$
declare
  v_from timestamptz;
  v_limit integer := least(greatest(coalesce(p_limit, 200), 1), 500);
  v_result jsonb;
begin
  if p_days is null or p_days <= 0 then
    v_from := '-infinity'::timestamptz;
  else
    v_from := now() - make_interval(days => p_days);
  end if;

  select coalesce(jsonb_agg(row_to_json(v) order by v.last_seen desc), '[]'::jsonb)
    into v_result
    from (
      with sesi as (
        select session_hash,
               min(created_at) as first_seen,
               max(created_at) as last_seen,
               count(*) filter (where event_type = 'pageview')::int as pageviews,
               coalesce(bool_or(event_type = 'whatsapp_click'), false)
                 as whatsapp_clicked
          from public.traffic_events
         where created_at >= v_from
           and event_type in ('pageview', 'whatsapp_click')
         group by session_hash
         order by max(created_at) desc
         limit v_limit
      ),
      terakhir as (
        select distinct on (e.session_hash)
               e.session_hash, e.path, e.source, e.device,
               e.browser, e.os, e.country, e.city, e.ip_address,
               e.screen_width, e.screen_height
          from public.traffic_events e
          join sesi on sesi.session_hash = e.session_hash
         where e.created_at >= v_from
           and e.event_type in ('pageview', 'whatsapp_click')
         order by e.session_hash, e.created_at desc, e.id desc
      )
      select upper(left(sesi.session_hash, 6)) as code,
             sesi.last_seen >= now() - interval '60 seconds' as online,
             terakhir.device,
             coalesce(terakhir.browser, 'tidak diketahui') as browser,
             coalesce(terakhir.os, 'tidak diketahui') as os,
             case
               when terakhir.screen_width is not null
                and terakhir.screen_height is not null
                 then terakhir.screen_width || ' × ' || terakhir.screen_height
               else 'tidak diketahui'
             end as screen,
             terakhir.path as last_page,
             terakhir.source,
             coalesce(terakhir.country, 'tidak diketahui') as country,
             terakhir.city,
             case
               when sesi.last_seen >= now() - interval '90 days'
                 then terakhir.ip_address
               else null
             end as ip_address,
             sesi.first_seen,
             sesi.last_seen,
             greatest(0, extract(epoch from
               (sesi.last_seen - sesi.first_seen))::int) as duration_seconds,
             sesi.pageviews,
             sesi.whatsapp_clicked
        from sesi
        join terakhir on terakhir.session_hash = sesi.session_hash
       order by sesi.last_seen desc
    ) v;

  return v_result;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_detail_sessions(integer, integer) from public;
revoke all on function public.traffic_detail_sessions(integer, integer) from anon;
revoke all on function public.traffic_detail_sessions(integer, integer) from authenticated;
grant execute on function public.traffic_detail_sessions(integer, integer)
  to service_role;

-- Kesehatan penyimpanan + lonjakan, dihitung dari data nyata.
-- Anggaran tabel traffic ditetapkan 250 MB (data GTG kecil;
-- jauh di bawah batas database Supabase). Peringatan mulai
-- 70% anggaran, kritis 90%. Perkiraan hari menuju penuh dari
-- rata-rata event 30 hari terakhir x ukuran rata-rata per event.
-- Lonjakan: pageview hari ini >= 20 dan >= 3x rata-rata harian
-- 7 hari sebelumnya (minimal 3 hari data pembanding).
create or replace function public.traffic_storage_health()
returns jsonb as $$
declare
  v_today date := (now() at time zone 'Asia/Makassar')::date;
  v_size bigint := pg_total_relation_size('public.traffic_events');
  v_capacity bigint := 250 * 1024 * 1024;
  v_events bigint;
  v_detail_events bigint;
  v_sessions bigint;
  v_first timestamptz;
  v_events_30d bigint;
  v_today_pv bigint;
  v_avg7 numeric;
  v_avg30 numeric;
  v_days7 integer;
  v_growth numeric;
  v_result jsonb;
begin
  select count(*),
         count(*) filter (where event_type in ('pageview', 'whatsapp_click')),
         count(distinct session_hash),
         min(created_at),
         count(*) filter (where created_at >= now() - interval '30 days')
    into v_events, v_detail_events, v_sessions, v_first, v_events_30d
    from public.traffic_events;

  select coalesce(sum(pageviews), 0) into v_today_pv
    from public.traffic_daily_agg where day = v_today;

  select avg(pageviews), count(*) into v_avg7, v_days7
    from public.traffic_daily_agg
   where day between v_today - 7 and v_today - 1;
  select avg(pageviews) into v_avg30
    from public.traffic_daily_agg
   where day between v_today - 30 and v_today - 1;

  v_growth := case
    when v_events > 0
      then (v_events_30d::numeric / 30) * (v_size::numeric / v_events)
    else 0
  end;

  select jsonb_build_object(
    'size_bytes', v_size,
    'capacity_bytes', v_capacity,
    'used_percent', round((v_size::numeric / v_capacity) * 100, 2),
    'events_total', v_events,
    'detail_events_total', v_detail_events,
    'sessions_total', v_sessions,
    'first_event_at', v_first,
    'events_last_30d', v_events_30d,
    'growth_bytes_per_day', round(v_growth),
    'days_until_full', case
      when v_growth > 0 and v_size < v_capacity
        then floor((v_capacity - v_size) / v_growth)::bigint
      when v_size >= v_capacity then 0
      else null
    end,
    'storage_level', case
      when v_size >= v_capacity * 0.9 then 'kritis'
      when v_size >= v_capacity * 0.7 then 'peringatan'
      else 'aman'
    end,
    'today_pageviews', v_today_pv,
    'avg_pageviews_prev_7d', round(coalesce(v_avg7, 0), 1),
    'avg_pageviews_prev_30d', round(coalesce(v_avg30, 0), 1),
    'spike', (
      v_days7 >= 3 and coalesce(v_avg7, 0) > 0
      and v_today_pv >= 20
      and v_today_pv >= 3 * v_avg7
    ),
    'spike_ratio', case
      when coalesce(v_avg7, 0) > 0
        then round(v_today_pv::numeric / v_avg7, 1)
      else null
    end,
    'generated_at', now()
  ) into v_result;

  return v_result;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_storage_health() from public;
revoke all on function public.traffic_storage_health() from anon;
revoke all on function public.traffic_storage_health() from authenticated;
grant execute on function public.traffic_storage_health() to service_role;

-- Terapkan aturan retensi baru sekali saat SQL dijalankan.
select public.traffic_retention_apply();

-- ============================================================
-- Cek hari tertentu (29 Des 2026): ringkasan + detail sesi
-- satu tanggal WITA pilihan admin.
-- ============================================================
create or replace function public.traffic_day(p_day date)
returns jsonb as $$
declare
  v_from timestamptz := (p_day::timestamp at time zone 'Asia/Makassar');
  v_to timestamptz := ((p_day + 1)::timestamp at time zone 'Asia/Makassar');
  v_result jsonb;
begin
  select jsonb_build_object(
    'day', p_day,
    'visitors', (
      select count(distinct visitor_hash)::int from public.traffic_events
       where created_at >= v_from and created_at < v_to
         and event_type in ('pageview', 'whatsapp_click')),
    'pageviews', (
      select count(*)::int from public.traffic_events
       where created_at >= v_from and created_at < v_to
         and event_type = 'pageview'),
    'sessions', (
      select count(distinct session_hash)::int from public.traffic_events
       where created_at >= v_from and created_at < v_to
         and event_type in ('pageview', 'whatsapp_click')),
    'whatsapp_clicks', (
      select count(*)::int from public.traffic_events
       where created_at >= v_from and created_at < v_to
         and event_type = 'whatsapp_click'),
    'top_pages', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select path as label, count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_from and created_at < v_to
             and event_type = 'pageview'
           group by path order by pageviews desc, label limit 10
        ) x), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select source as label, count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_from and created_at < v_to
             and event_type = 'pageview'
           group by source order by pageviews desc, label limit 8
        ) x), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(row_to_json(x) order by x.pageviews desc, x.label)
        from (
          select device as label, count(*)::int as pageviews
            from public.traffic_events
           where created_at >= v_from and created_at < v_to
             and event_type = 'pageview'
           group by device order by pageviews desc, label limit 8
        ) x), '[]'::jsonb),
    'sessions_list', coalesce((
      select jsonb_agg(row_to_json(v) order by v.last_seen desc)
        from (
          with sesi as (
            select session_hash,
                   min(created_at) as first_seen,
                   max(created_at) as last_seen,
                   count(*) filter (where event_type = 'pageview')::int
                     as pageviews,
                   coalesce(bool_or(event_type = 'whatsapp_click'), false)
                     as whatsapp_clicked
              from public.traffic_events
             where created_at >= v_from and created_at < v_to
               and event_type in ('pageview', 'whatsapp_click')
             group by session_hash
             order by max(created_at) desc
             limit 200
          ),
          terakhir as (
            select distinct on (e.session_hash)
                   e.session_hash, e.path, e.source, e.device,
                   e.browser, e.os, e.country, e.city, e.ip_address,
                   e.screen_width, e.screen_height
              from public.traffic_events e
              join sesi on sesi.session_hash = e.session_hash
             where e.created_at >= v_from and e.created_at < v_to
               and e.event_type in ('pageview', 'whatsapp_click')
             order by e.session_hash, e.created_at desc, e.id desc
          )
          select upper(left(sesi.session_hash, 6)) as code,
                 false as online,
                 terakhir.device,
                 coalesce(terakhir.browser, 'tidak diketahui') as browser,
                 coalesce(terakhir.os, 'tidak diketahui') as os,
                 case
                   when terakhir.screen_width is not null
                    and terakhir.screen_height is not null
                     then terakhir.screen_width || ' × '
                          || terakhir.screen_height
                   else 'tidak diketahui'
                 end as screen,
                 terakhir.path as last_page,
                 terakhir.source,
                 coalesce(terakhir.country, 'tidak diketahui') as country,
                 terakhir.city,
                 case
                   when sesi.last_seen >= now() - interval '90 days'
                     then terakhir.ip_address
                   else null
                 end as ip_address,
                 sesi.first_seen,
                 sesi.last_seen,
                 greatest(0, extract(epoch from
                   (sesi.last_seen - sesi.first_seen))::int)
                   as duration_seconds,
                 sesi.pageviews,
                 sesi.whatsapp_clicked
            from sesi
            join terakhir on terakhir.session_hash = sesi.session_hash
           order by sesi.last_seen desc
        ) v), '[]'::jsonb),
    'generated_at', now()
  ) into v_result;

  return v_result;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.traffic_day(date) from public;
revoke all on function public.traffic_day(date) from anon;
revoke all on function public.traffic_day(date) from authenticated;
grant execute on function public.traffic_day(date) to service_role;
