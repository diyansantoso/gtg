-- Keterangan invoice Instal Ulang profesional (31 Desember 2026).
-- Idempotent: memperbarui nama, deskripsi ruang lingkup, garansi, dan
-- satuan tiga paket Instal Ulang yang SUDAH ada di katalog jasa.
-- Harga TIDAK diubah. Bila paket belum ada, file ini tidak membuat
-- entri baru (harga tidak dikarang); buat dulu jasanya di menu
-- Produk & Jasa dengan harga yang berlaku, lalu jalankan ulang file ini.
-- Aman dijalankan berulang kali.

update public.services set
  name = 'Jasa Instal Ulang Windows 10/11 — Paket Basic',
  description = 'Unit: [merek dan tipe unit]
Ruang lingkup pekerjaan:
• Instalasi ulang Windows secara bersih (clean installation)
• Instalasi driver perangkat: chipset, grafis, audio, jaringan, dan touchpad
• Konfigurasi dasar sistem dan koneksi internet
• Pengujian fungsi perangkat setelah instalasi
Tidak termasuk pencadangan data, Microsoft Office, dan aplikasi tambahan.',
  warranty = 'Garansi jasa instalasi berlaku sesuai ketentuan GTG Computer.',
  unit = 'paket'
where name in ('Instal Ulang Basic', 'Jasa Instal Ulang Windows 10/11 — Paket Basic');

update public.services set
  name = 'Jasa Instal Ulang Windows 10/11 — Paket Standar',
  description = 'Unit: [merek dan tipe unit]
Ruang lingkup pekerjaan:
• Instalasi ulang Windows secara bersih (clean installation)
• Instalasi driver perangkat secara lengkap
• Instalasi Microsoft Office, browser, pembaca PDF, dan antivirus
• Konfigurasi sistem, koneksi internet, dan printer (apabila tersedia)
• Pengujian fungsi perangkat dan aplikasi setelah instalasi
Tidak termasuk pencadangan data dan pembersihan virus pada data lama.',
  warranty = 'Garansi jasa instalasi berlaku sesuai ketentuan GTG Computer.',
  unit = 'paket'
where name in ('Instal Ulang Standar', 'Jasa Instal Ulang Windows 10/11 — Paket Standar');

update public.services set
  name = 'Jasa Instal Ulang Windows 10/11 — Paket Lengkap',
  description = 'Unit: [merek dan tipe unit]
Ruang lingkup pekerjaan:
• Pencadangan data pelanggan dan pengembalian data setelah instalasi
• Instalasi ulang Windows secara bersih (clean installation)
• Instalasi driver perangkat secara lengkap
• Instalasi Microsoft Office, browser, pembaca PDF, dan antivirus
• Pembersihan virus/malware dan optimasi kinerja sistem
• Konfigurasi sistem, koneksi internet, dan printer (apabila tersedia)
• Pengujian fungsi perangkat dan aplikasi secara menyeluruh',
  warranty = 'Garansi jasa instalasi berlaku sesuai ketentuan GTG Computer.',
  unit = 'paket'
where name in ('Instal Ulang Lengkap', 'Jasa Instal Ulang Windows 10/11 — Paket Lengkap');

-- Verifikasi: harus tampil 3 baris dengan harga katalog yang berlaku.
select name, price, unit, warranty
from public.services
where name like 'Jasa Instal Ulang Windows 10/11%'
order by sort_order, name;
