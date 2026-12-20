# Dashboard Traffic Real-Time gtg.my.id

Menu **Traffic** di it.gtg.my.id (khusus Admin) menampilkan pengunjung
gtg.my.id secara real-time: online sekarang, pengunjung hari ini,
halaman dibuka, klik WhatsApp, halaman aktif, sumber trafik,
perangkat, lokasi kasar, dan ringkasan per perangkat hari ini —
browser, OS, negara, ukuran layar, dan daftar IP pengunjung
(20 terakhir terlihat, khusus admin). Halaman diperbarui otomatis
tiap 12 detik; online berarti sesi aktif dalam 60 detik terakhir.

## Cara kerja

1. Tracker kecil menempel di `public/gtg-bot-widget.js` yang sudah
   dimuat gtg.my.id, jadi tema website tidak perlu diubah atau
   di-push ulang. Sesudah aplikasi it.gtg.my.id ter-deploy, tracker
   langsung aktif di website.
2. Browser mengirim event `pageview`, `heartbeat` (~25 detik selama
   tab terlihat), dan `whatsapp_click` (klik link wa.me /
   api.whatsapp.com dan tombol WA di panel bot) ke
   `POST /api/traffic/collect`, beserta ukuran layar
   (lebar × tinggi piksel, divalidasi server 200–10000).
   Browser/OS diparse server dari User-Agent (Chrome/Edge/Firefox/
   Safari/Samsung Internet/lainnya; Android/iOS/Windows/macOS/
   Linux/lainnya) — User-Agent mentah tidak disimpan. IP
   pengunjung dibaca server dari header platform
   (`x-forwarded-for` pertama / `x-real-ip`).
3. API hanya menerima origin `https://gtg.my.id`,
   `https://www.gtg.my.id`, dan localhost pengembangan; payload
   dibatasi 2 KB dan divalidasi ketat.
4. Event disimpan di tabel `traffic_events` lewat service_role.
   Dashboard membaca agregasi RPC `traffic_dashboard()` lewat
   `GET /api/traffic` yang wajib token admin aktif.

## Privasi

- Tanpa nama, nomor WA, isi pesan, query string, User-Agent
  mentah, dan cookie pihak ketiga.
- Id pengunjung/sesi acak di storage browser sendiri, di-hash
  SHA-256 dengan garam server sebelum disimpan.
- IP pengunjung disimpan atas permintaan Diyan (20 Desember 2026)
  hanya untuk ringkasan admin: tabel tertutup RLS tanpa policy
  publik, dashboard wajib admin aktif, IP tidak tampil ke
  publik/teknisi dan tidak ditulis ke log server.
- Negara/kota kasar hanya dari header platform (Vercel/Cloudflare)
  bila tersedia; aplikasi tidak mencari lokasi dari IP.
- Do Not Track dihormati: tracker tidak jalan.
- Retensi 90 hari (termasuk IP): jalankan
  `select public.traffic_cleanup_old();` berkala di SQL Editor,
  atau jadwalkan dengan pg_cron bila aktif.
- Data lama sebelum kolom browser/os/ip/layar ada tampil sebagai
  "Tidak diketahui", bukan ditebak.

## Pasang (sekali)

1. Jalankan `supabase/traffic-gtg.sql` di Supabase SQL Editor
   project **gtg** (idempoten, aman diulang). Versi 20 Desember
   2026 menambah kolom `browser`, `os`, `ip_address`,
   `screen_width`, `screen_height` dan agregasi RPC-nya — bila
   versi lama sudah pernah dijalankan, jalankan ulang file ini
   sekali agar kolom baru terbuat. File ini tidak menyentuh
   tabel/RPC dokumen, jadi tidak mengganggu
   `pelanggan-perusahaan-tempat.sql`. Selama SQL baru belum
   dijalankan, API tetap menyimpan event dasar tanpa kolom baru
   dan dashboard menampilkan ringkasan baru kosong.
2. Pastikan `SUPABASE_SERVICE_ROLE_KEY` sudah terisi di Vercel
   (sudah dipakai menu Pengguna/Bot AI). Opsional:
   `TRAFFIC_HASH_SALT` nilai acak panjang buatan sendiri; bila
   kosong server memakai service role key sebagai garam hash.
3. Deploy aplikasi seperti biasa (push ke repo). Tidak perlu
   Push Live tema gtg.my.id.

## Uji manual

1. Login it.gtg.my.id sebagai admin, buka menu **Traffic**.
   Sebelum SQL dijalankan halaman menampilkan pesan SQL belum dibuat.
2. Buka gtg.my.id dari HP/browser lain; dalam beberapa detik
   "Online sekarang" naik dan halaman aktif tampil.
3. Klik tombol WhatsApp di website; "Klik WhatsApp" bertambah.
4. Tutup tab website; sesudah ±60 detik online turun kembali.
5. Login sebagai teknisi: menu Traffic tidak tampil dan halaman
   menolak akses (termasuk daftar IP).
6. Sesudah SQL versi baru dijalankan dan aplikasi ter-deploy, buka
   gtg.my.id dari HP: kartu Browser/OS/Negara/Ukuran layar terisi
   dan IP HP tampil di kartu "IP hari ini" dengan jam terakhir
   terlihat WITA.
