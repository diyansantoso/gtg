-- Pengaturan: cap unggahan sendiri + pembayaran (idempoten).
-- app_settings adalah key-value teks; kunci baru cukup di-seed kosong.
-- stamp_image menyimpan data URL PNG cap unggahan (dikosongkan = cap bawaan).
-- bank_name/bank_account/bank_holder tampil di ketentuan pembayaran invoice.
-- RPC publik invoice/RAB sudah mengembalikan semua app_settings,
-- jadi cap unggahan dan info pembayaran ikut tampil di tautan publik.
insert into public.app_settings (key, value) values
  ('stamp_image', ''),
  ('bank_name', ''),
  ('bank_account', ''),
  ('bank_holder', '')
on conflict (key) do nothing;
