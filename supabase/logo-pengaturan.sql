-- Logo usaha yang bisa diganti admin di Pengaturan (idempoten).
--
-- Cara pakai: jalankan sekali di Supabase SQL Editor project gtg.
-- Logo disimpan sebagai data URL PNG hasil rasterisasi browser di
-- app_settings.logo_image (kosong = logo GTG bawaan). Unggahan
-- PNG/JPG/WebP/SVG maks 1 MB diproses aplikasi menjadi PNG maks
-- 512px; SVG tidak disimpan sebagai markup.
--
-- File ini hanya memastikan kunci logo_image ada. Ia sengaja TIDAK
-- menimpa RPC publik get_public_* agar perilaku nama perusahaan/
-- tempat dan fitur dokumen terbaru tidak mundur. RPC publik yang
-- berjalan sudah membaca logo_image untuk kop tautan publik.
-- Aplikasi tetap jalan sebelum SQL ini: admin bisa menyimpan logo
-- lewat upsert app_settings, dan nilai kosong/rusak memakai logo
-- bawaan di aplikasi, kop dokumen, dan email.
insert into public.app_settings (key, value) values
  ('logo_image', '')
on conflict (key) do nothing;
