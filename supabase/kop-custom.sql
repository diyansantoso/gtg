-- Kop surat custom: saklar tampil/sembunyi per baris kop (idempoten).
-- app_settings key-value teks; kunci kop_show_* bernilai 'true'/'false'.
-- Berlaku Invoice, RAB, Tanda Terima (layar, tautan publik, cetak/PDF).
-- RPC publik sudah mengembalikan semua app_settings.
-- Aplikasi tetap jalan sebelum SQL ini: tanpa kunci, kop tampil seperti
-- semula (tagline + WhatsApp), dan kunci dibuat otomatis saat disimpan.
insert into public.app_settings (key, value) values
  ('kop_show_tagline', 'true'),
  ('kop_show_address', 'false'),
  ('kop_show_whatsapp', 'true'),
  ('kop_show_phone', 'false'),
  ('kop_show_email', 'false')
on conflict (key) do nothing;
