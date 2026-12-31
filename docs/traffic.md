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

Di bar atas halaman, di samping badge LIVE, tampil badge
**IP publik Anda: …** (31 Desember 2026, permintaan Diyan): IP publik
perangkat/jaringan admin yang sedang membuka halaman Traffic, dibaca
server dari header platform (`x-forwarded-for` pertama / `x-real-ip`,
helper `clientIpAddress`) dan dikirim sebagai `viewer_ip` oleh
`GET /api/traffic` yang khusus admin aktif. IP ini **tidak disimpan**
ke database maupun log; ia hanya ditampilkan selama halaman dibuka
dan diperbarui tiap muat ulang 12 detik. Retensi IP pengunjung
website tidak berubah: khusus admin, dikosongkan sesudah 90 hari.
Bila header platform tidak membawa IP valid, badge menampilkan
"tidak terdeteksi".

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

## Pilihan rentang 7 hari – sepanjang masa (28 Desember 2026)

Di bawah kartu real-time hari ini ada kartu **Ringkasan rentang**
dengan pilihan **7 hari / 30 hari / 90 hari / 1 tahun /
Sepanjang masa**. Tiap rentang menampilkan total pengunjung
(unik per hari, dijumlah), halaman dibuka, sesi kunjungan, klik
WhatsApp, grafik tren halaman dibuka (per hari untuk rentang
pendek, per minggu untuk 1 tahun, per bulan untuk sepanjang
masa yang panjang), halaman teratas, sumber trafik, situs
perujuk, perangkat, browser, dan negara.

Cara kerja dan batas data:

- Angka rentang dihitung dari agregat harian
  `traffic_daily_agg` + `traffic_daily_dim_agg` lewat RPC
  `traffic_range(p_days)` (`p_days` null = sepanjang masa),
  dipanggil `GET /api/traffic?range=7|30|90|365|all` khusus
  admin aktif.
- Agregat hanya berisi angka per hari/dimensi — **tanpa IP,
  tanpa hash pengunjung/sesi** — jadi aman disimpan lebih dari
  90 hari. Event mentah termasuk IP tetap retensi 90 hari
  (`traffic_cleanup_old()`); IP hanya tampil di ringkasan hari
  ini.
- Agregat disegarkan otomatis: server memanggil
  `traffic_rollup_recent()` (3 hari terakhir) dari event masuk
  (maks sekali per jam) dan setiap RPC rentang dibuka.
  Backfill awal `traffic_backfill_daily()` mengisi hari lama
  dari event yang masih tersimpan dan tidak menimpa agregat
  yang sudah ada, jadi aman dijalankan ulang.
- **Sepanjang masa = sejak tracker mulai mencatat.** Tanggal
  data pertama yang sebenarnya terbaca ditampilkan di kartu
  ("data sejak …"); tidak ada data sebelum tracker yang
  dikarang.
- Fail-safe: sebelum SQL versi rentang dijalankan, dashboard
  hari ini tetap tampil dan kartu rentang menampilkan
  pemberitahuan SQL belum aktif (API mengirim
  `range_unavailable: true`), bukan error.

Pasang: jalankan ulang `supabase/traffic-gtg.sql` versi terbaru
sekali di Supabase SQL Editor project gtg (idempoten; membuat
tabel agregat + RPC rentang + backfill dari event yang ada).
Tidak menghapus data traffic yang sudah ada.

Uji manual tambahan: buka menu Traffic, klik tiap pilihan
rentang — angka dan grafik berubah mengikuti rentang, rentang
lebih panjang tidak lebih kecil dari rentang pendek, dan
"data sejak" menunjukkan tanggal event pertama. Buka
gtg.my.id dari HP: angka hari ini dan rentang 7 hari bertambah
dan jam "Terakhir diperbarui" bergerak.

## Grafik report dan bacaan cepat (29 Desember 2026)

Kartu Ringkasan rentang menampilkan kotak **Bacaan cepat report
ini**: rasio klik WhatsApp per pengunjung, rata-rata halaman
dibuka per hari/minggu/bulan, periode tersibuk, dan halaman,
sumber, serta perangkat paling menonjol. Grafik tren berjudul
**Grafik tren kunjungan & klik WhatsApp**: batang halaman
dibuka dengan tanda hijau `WA n` di bawah tiap tanggal,
terlihat di HP tanpa tooltip. Halaman teratas, sumber,
perujuk, perangkat, browser, dan negara tampil sebagai grafik
batang persentase dengan angka asli dalam kurung.

## Detail lama, peringatan, cek hari tertentu (29 Desember 2026)

Keputusan Diyan: detail per pengunjung disimpan lebih lama karena
data kecil, dan Muse memberi info bila data penuh atau melonjak.

- Detail pageview/klik WhatsApp (halaman, sumber, perangkat,
  browser, OS, negara/kota, layar, hash sesi) disimpan
  **sepanjang masa**. IP tetap khusus admin dan dikosongkan
  sesudah 90 hari. Heartbeat lebih dari 90 hari dihapus otomatis
  (sekali sehari dari event masuk, RPC `traffic_retention_apply`).
  `traffic_cleanup_old()` lama diarahkan ke aturan baru ini.
- Kartu **Penyimpanan detail & peringatan**: ukuran tabel, persen
  dari anggaran 250 MB, jumlah detail/sesi, pertumbuhan per hari,
  perkiraan hari menuju penuh. Notice merah bila pemakaian
  mencapai 70% (peringatan) atau 90% (kritis) anggaran, dengan
  langkah berikutnya. Notice kuning **Kunjungan hari ini
  melonjak** bila pageview hari ini minimal 20 dan minimal 3x
  rata-rata harian 7 hari sebelumnya.
- Kartu **Detail Pengunjung Lama**: pilihan 7/30/90 hari,
  1 tahun, sepanjang masa, maks 200 sesi terakhir. IP hanya
  tampil untuk sesi 90 hari terakhir.
- Kartu **Cek Hari Tertentu**: pilih tanggal, klik Lihat Tanggal
  Ini, tampil pengunjung, halaman dibuka, sesi, klik WhatsApp,
  halaman teratas, sumber, perangkat, dan detail sesi hari itu.
  Tanggal tanpa data menampilkan hasil kosong yang jelas.
- Tiap grafik berlabel Bahasa Indonesia sederhana, angka asli
  tampil, dan ada penjelasan singkat di bawah grafik artinya apa.

Pasang: jalankan ulang `supabase/traffic-gtg.sql` versi terbaru
sekali di Supabase SQL Editor project gtg (idempoten). Sebelum
SQL, dashboard tetap tampil dan kartu baru menampilkan
pemberitahuan belum aktif.
