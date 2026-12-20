# Dashboard Traffic Real-Time gtg.my.id

Menu **Traffic** di it.gtg.my.id (khusus Admin) menampilkan pengunjung
gtg.my.id secara real-time: online sekarang, pengunjung hari ini,
halaman dibuka, klik WhatsApp, halaman aktif, sumber trafik,
perangkat, lokasi kasar, ringkasan global per perangkat hari ini —
browser, OS, negara, ukuran layar, dan daftar IP pengunjung
(20 terakhir terlihat, khusus admin) — serta daftar
**Pengunjung Hari Ini** per perangkat/sesi kunjungan (maks 100 sesi
terakhir aktif) dengan filter dan sortir. Halaman diperbarui otomatis
tiap 12 detik; online berarti sesi aktif dalam 60 detik terakhir.

## Daftar per pengunjung + filter/sortir

Setiap kartu adalah satu sesi kunjungan hari ini (WITA): kode pendek
6 karakter dari hash sesi (hash penuh tidak pernah ditampilkan),
badge Online/Offline, perangkat + OS (mis. HP Android, Komputer
Windows), browser, ukuran layar, halaman terakhir, sumber,
negara/kota, IP (khusus admin), pertama terlihat, terakhir aktif,
lama kunjungan + jumlah halaman dibuka, dan status klik WhatsApp.
Data lama sebelum kolom browser/OS/IP/layar ada tampil
"Tidak diketahui".

Filter client-side dari data RPC (tanpa request tambahan): pencarian
teks kode/IP/halaman/kota, status online/offline/semua, negara,
perangkat, browser, OS, sumber, klik WhatsApp ya/tidak/semua.
Pilihan dropdown dibangun dari data nyata hari itu. Sortir:
terakhir aktif, pertama terlihat, lama kunjungan, halaman dibuka,
negara, perangkat, browser; arah terbesar/terbaru dulu atau
terkecil/terlama dulu. Ada hitungan "Menampilkan X dari Y sesi" dan
tombol Reset filter. Ringkasan global tetap tampil di atas daftar.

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
   sekali agar kolom baru terbuat. Versi daftar per pengunjung
   (20 Desember 2026 malam) hanya memperbarui RPC
   `traffic_dashboard()` menambah `visitors_today_list` — jalankan
   ulang file ini sekali lagi agar daftar per sesi terisi; sebelum
   itu dashboard menampilkan daftar kosong. File ini tidak menyentuh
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
7. Daftar Pengunjung Hari Ini: sesi HP tadi tampil sebagai kartu
   berkode pendek dengan badge Online; tutup tab website, sesudah
   ±60 detik badge berubah Offline. Uji filter Negara/Perangkat/
   Browser/OS/Sumber/Status/Klik WhatsApp dan pencarian kode/IP/
   halaman/kota — hitungan "Menampilkan X dari Y sesi" berubah
   sesuai; uji sortir terakhir aktif/lama kunjungan/negara dengan
   kedua arah; klik Reset filter mengembalikan semua sesi.
