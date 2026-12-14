-- Kop surat custom: pilihan desain + saklar tampil/sembunyi (idempoten).
-- app_settings key-value teks. tagline: teks tagline kop, diganti
-- sendiri di Pengaturan. kop_design: a|b|c|d (bawaan d, tanpa logo
-- tagline simetris). kop_show_* bernilai 'true'/'false'.
-- Berlaku Invoice, RAB, Tanda Terima (layar, tautan publik, cetak/PDF).
-- RPC publik sudah mengembalikan semua app_settings.
-- Aplikasi tetap jalan sebelum SQL ini: tanpa kunci, desain D dipakai dan
-- kunci dibuat otomatis saat disimpan dari Pengaturan.
insert into public.app_settings (key, value) values
  ('tagline', 'IT Support Canggu, Bali'),
  ('logo_image', ''),
  ('kop_design', 'd'),
  ('kop_show_logo', 'true'),
  ('kop_show_tagline', 'true'),
  ('kop_show_address', 'false'),
  ('kop_show_whatsapp', 'true'),
  ('kop_show_phone', 'false'),
  ('kop_show_email', 'false')
on conflict (key) do nothing;
