# PRD — GTG COMPUTER: Website Catatan Pekerjaan Harian & Invoice Digital

**Product Requirements Document**
Versi: 1.0 (Draft untuk persetujuan)
Tanggal: 11 Desember 2026
Pemilik produk: Diyan Santoso — GTG Computer
Status: Disetujui Diyan 11 Desember 2026 — pembangunan Fase 1 dimulai (keputusan Bab 14 memakai rekomendasi)

---

## 1. Ringkasan Eksekutif

**GTG COMPUTER** adalah aplikasi web untuk mencatat pekerjaan harian GTG Computer dan membuat invoice (invoice) profesional yang dapat dicetak ukuran **A4 atau A5**, diunduh sebagai PDF, dan **dibagikan ke pelanggan melalui tautan online** (termasuk kirim via WhatsApp). Aplikasi dilengkapi pengelolaan data **pelanggan** dan **pengguna** (tambah, edit, nonaktifkan), dashboard ringkasan harian, dan laporan pendapatan sederhana.

Aplikasi dirancang **mobile-first** (nyaman dipakai dari HP di lokasi kerja), responsif untuk tablet dan desktop, berbahasa Indonesia, dan memakai identitas visual GTG Computer yang sudah ada.

Dokumen ini adalah tahap perencanaan. Setelah PRD dan mockup disetujui, aplikasi dibangun dengan stack yang sama seperti English Mastery (Next.js + Supabase + Vercel) yang sudah terbukti berjalan.

## 2. Latar Belakang & Masalah

Saat ini pencatatan pekerjaan dan pembuatan invoice GTG Computer masih tersebar dan sebagian manual:

1. **Catatan pekerjaan tidak terpusat** — riwayat pekerjaan per pelanggan sulit ditelusuri kembali (kapan terakhir servis, apa yang dikerjakan, berapa biayanya).
2. **Invoice dibuat manual** — format tidak konsisten, penomoran tidak otomatis, dan mencetak ulang invoice lama merepotkan.
3. **Berbagi invoice ke pelanggan terbatas** — pelanggan yang meminta salinan invoice digital harus dikirim file secara manual; tidak ada tautan yang bisa dibuka kapan saja.
4. **Status pembayaran sulit dipantau** — invoice yang belum lunas atau baru DP tidak terlihat dalam satu daftar.
5. **Rekap pendapatan manual** — total pemasukan harian/mingguan/bulanan harus dihitung sendiri.

Aplikasi ini menyelesaikan kelima masalah tersebut dalam satu tempat yang bisa dibuka dari HP maupun komputer.

### Hubungan dengan sistem yang sudah ada

- **Admin GTG Computer** (gtgcomputer.github.io/admin) sudah memiliki data klien, perangkat, tiket, dan log kerja di Supabase. GTG COMPUTER dirancang agar dapat **memakai project Supabase yang sama** sehingga data pelanggan menyatu dan tidak dobel (lihat rekomendasi di Bab 10).
- **Rencana POS/Kasir** (RPD 11 Oktober 2026, sudah disetujui) adalah sistem yang lebih besar (kasir, stok, pembelian). GTG COMPUTER adalah **subset yang paling dibutuhkan sekarang** (catatan kerja + invoice) dan dibangun dengan model data yang selaras, sehingga menjadi fondasi — bukan pekerjaan yang terbuang — bila POS dibangun kemudian.

## 3. Tujuan & Indikator Keberhasilan

| Tujuan | Indikator keberhasilan |
|---|---|
| Semua pekerjaan tercatat di satu tempat | Setiap pekerjaan selesai tercatat pada hari yang sama |
| Invoice profesional dalam hitungan menit | Invoice dibuat < 2 menit dari catatan pekerjaan |
| Pelanggan mudah menerima invoice | Invoice dibagikan via tautan/WhatsApp tanpa kirim file manual |
| Pembayaran terpantau | Daftar invoice belum lunas selalu akurat dan terlihat di dashboard |
| Rekap pendapatan otomatis | Total harian/mingguan/bulanan tersedia tanpa hitung manual |

## 4. Ruang Lingkup

### 4.1 Termasuk (Fase 1)

1. Login aman (email + kata sandi) dengan peran **Admin** dan **Teknisi**.
2. Dashboard ringkasan: pekerjaan hari ini, pendapatan hari ini, invoice belum lunas, pekerjaan terbaru.
3. Catatan pekerjaan harian: tambah, edit, hapus, cari, filter tanggal/status; terhubung ke pelanggan.
4. Invoice: buat dari catatan pekerjaan atau manual; item jasa/barang, qty, harga, diskon; nomor otomatis; status Lunas / DP / Belum Lunas; jatuh tempo.
5. Cetak invoice **A4 dan A5** (pratinjau sesuai ukuran kertas) dan unduh PDF.
6. Bagikan invoice via **tautan online** (halaman publik hanya-baca) dan tombol kirim WhatsApp.
7. **Katalog produk**: tambah, edit, nonaktifkan produk beserta detailnya (kode/SKU, kategori, harga jual, harga modal, satuan, stok, deskripsi); produk dapat dipilih langsung saat membuat invoice.
8. Data pelanggan: tambah, edit, nonaktifkan, cari; riwayat pekerjaan & invoice per pelanggan.
9. Pengguna aplikasi: tambah, edit, ubah peran, nonaktifkan (khusus Admin).
10. Laporan sederhana: pendapatan per periode, jumlah pekerjaan, invoice belum lunas.
11. Pengaturan usaha: nama, alamat, telepon/WA, logo, ukuran kertas default, catatan kaki invoice (mis. garansi 7 hari).

### 4.2 Tidak termasuk (Fase 2/3)

- Kasir POS, stok/inventori, pembelian & supplier (sesuai RPD POS).
- Akuntansi/laba-rugi lengkap, PPN otomatis.
- Notifikasi WhatsApp otomatis (Fase 1: tombol kirim manual).
- Aplikasi Android/iOS native (web responsif dapat dipasang sebagai pintasan di layar utama HP).
- Pembayaran online (payment gateway) pada tautan invoice.

## 5. Pengguna & Peran

| Peran | Hak akses |
|---|---|
| **Admin** (Owner) | Semua fitur, termasuk kelola pengguna, pengaturan usaha, laporan, hapus data |
| **Teknisi** | Catat pekerjaan, buat & bagikan invoice, kelola pelanggan; tidak bisa kelola pengguna/pengaturan |
| **Pelanggan** | Tanpa login; hanya membuka tautan invoice miliknya (hanya-baca) |

## 6. Fitur Utama

### 6.1 Dashboard

- Kartu ringkasan: **Pekerjaan Hari Ini**, **Pendapatan Hari Ini**, **Invoice Belum Lunas** (jumlah + total rupiah), **Pekerjaan Minggu Ini**.
- Daftar pekerjaan terbaru dan invoice terbaru dengan status berwarna.
- Tombol aksi cepat: **+ Catat Pekerjaan** dan **+ Buat Invoice** (selalu mudah dijangkau di HP).

### 6.2 Catatan Pekerjaan Harian

Setiap catatan berisi: tanggal & jam, pelanggan, jenis pekerjaan (instal ulang, servis laptop/PC, servis printer, CCTV, jaringan, home service, lainnya), deskripsi pekerjaan, perangkat (opsional), status (**Selesai / Proses / Menunggu**), biaya jasa, biaya sparepart, total, metode pembayaran, dan catatan tambahan.

- Daftar dikelompokkan per hari (Hari Ini, Kemarin, tanggal), dapat dicari dan difilter.
- Dari satu catatan pekerjaan dapat langsung **dibuatkan invoice** (data terisi otomatis).
- Edit dan hapus dengan konfirmasi; perubahan tercatat (siapa & kapan) untuk audit sederhana.

### 6.3 Invoice (Invoice)

- Nomor otomatis berurutan, format `INV/00091` (melanjutkan penomoran yang sudah berjalan; nomor awal dapat diatur).
- Isi invoice: identitas GTG Computer (logo, nama, alamat, telepon/WA, email), data pelanggan, tanggal terbit & jatuh tempo, tabel item (deskripsi, qty, harga satuan, subtotal), diskon, total, jumlah dibayar (DP), sisa tagihan, status pembayaran, catatan kaki (garansi, info transfer), dan cap/stempel digital GTG.
- Item dapat dipilih dari daftar harga layanan yang sudah ada (mis. Instal Ulang Basic Rp50.000, Standar Rp100.000, Lengkap Rp150.000, add-on software design Rp50.000) atau diketik bebas.
- Status: **Lunas**, **DP** (dibayar sebagian), **Belum Lunas**, **Batal**. Pelunasan dapat dicatat kapan saja; status berubah otomatis.
- Invoice yang sudah dibagikan tetap dapat diperbarui (mis. setelah pelunasan, tautan yang sama menampilkan status Lunas).

### 6.4 Cetak & PDF (A4 / A5)

- Pratinjau invoice dengan pilihan ukuran kertas **A4** dan **A5** (tata letak menyesuaikan, bukan sekadar diperkecil).
- Tombol **Cetak** memakai dialog cetak browser dengan CSS khusus cetak (hanya invoice yang tercetak, tanpa menu aplikasi).
- Tombol **Unduh PDF** menghasilkan file PDF siap kirim/arsip.
- Ukuran kertas terakhir dipakai menjadi default berikutnya.

### 6.5 Bagikan via Tautan Online

- Setiap invoice memiliki **tautan unik yang tidak dapat ditebak** (token acak), contoh: `it.gtg.my.id/invoice/x7k9p2...`.
- Pelanggan membuka tautan **tanpa login** dan melihat invoice yang sama persis dengan versi cetak, termasuk status pembayaran terkini.
- Tombol **Kirim via WhatsApp** membuka WhatsApp dengan pesan siap kirim berisi tautan invoice (ke nomor pelanggan bila terisi).
- Tautan dapat **dinonaktifkan/diganti** oleh Admin bila perlu (tautan lama berhenti berfungsi).
- Halaman publik tidak menampilkan data lain apa pun selain invoice tersebut.

### 6.6 Pelanggan

- Tambah, edit, nonaktifkan, dan cari pelanggan: nama, nomor WhatsApp, alamat, catatan.
- Halaman detail pelanggan: riwayat pekerjaan, daftar invoice, total transaksi, dan sisa tagihan.
- Nomor WhatsApp dipakai untuk tombol kirim invoice dan pengingat tagihan manual.

### 6.7 Pengguna Aplikasi

- Admin dapat **menambah pengguna** (nama, email, kata sandi awal, peran Admin/Teknisi), **mengedit** nama/peran, **menonaktifkan** pengguna (tidak bisa login, data riwayat tetap ada), dan **mereset kata sandi** pengguna.
- Setiap catatan pekerjaan dan invoice mencatat siapa yang membuatnya.

### 6.8 Laporan

- Pendapatan per hari/minggu/bulan (grafik batang sederhana + total).
- Jumlah pekerjaan per jenis layanan.
- Daftar piutang (invoice belum lunas + umur tagihan).
- Ekspor CSV untuk catatan pekerjaan dan invoice (untuk pembukuan lanjutan).

### 6.9 Pengaturan

- Profil usaha: nama, alamat, telepon/WA, email, logo, cap stempel.
- Nomor invoice berikutnya, ukuran kertas default, catatan kaki invoice, info rekening transfer.
- Daftar harga layanan (tambah/edit/nonaktifkan) untuk pilihan cepat saat membuat invoice.

### 6.10 Produk & Layanan (Katalog)

Katalog barang dan jasa yang dijual GTG Computer, dipakai sebagai pilihan cepat saat membuat invoice:

- Setiap produk memiliki **detail lengkap**: nama, kode/SKU, kategori (mis. Sparepart, Aksesori, Jasa), harga jual, harga modal (opsional, untuk melihat margin), satuan (pcs/unit/paket), stok, deskripsi/detail (spesifikasi, garansi produk), dan status aktif.
- **Tambah, edit, nonaktifkan, dan cari** produk; produk nonaktif tidak muncul saat membuat invoice tetapi riwayat invoice lama tetap utuh.
- **Pelacakan stok opsional per produk** (pola yang sama dengan RPD POS): barang seperti RAM/SSD stoknya dilacak — berkurang otomatis saat invoice terbit, kembali bila invoice dibatalkan, dan ada peringatan bila stok menipis; jasa tidak dilacak stoknya.
- Saat membuat invoice, produk dipilih dari katalog (cari nama/kode) dan baris item terisi otomatis: nama + detail produk, harga jual, qty dapat diubah, subtotal terhitung. Harga pada invoice tetap dapat disesuaikan per transaksi (mis. harga khusus pelanggan) tanpa mengubah harga katalog.
- Detail produk yang relevan (mis. spesifikasi singkat/garansi) dapat ditampilkan pada baris item invoice agar pelanggan tahu persis barang yang dibeli.
- Halaman detail produk menampilkan stok saat ini, harga modal vs jual, dan riwayat penjualan produk tersebut.

## 7. Alur Pengguna Utama

**Alur A — Selesai kerja, kirim invoice (paling sering):**
Buka aplikasi di HP → **+ Catat Pekerjaan** → pilih/buat pelanggan → isi pekerjaan & biaya → Simpan → **Buat Invoice** → periksa pratinjau → **Kirim via WhatsApp** (tautan) atau **Cetak A5** bila pelanggan di tempat.

**Alur B — Pelanggan melunasi:**
Buka daftar Invoice → filter Belum Lunas → buka invoice → **Catat Pelunasan** → status menjadi Lunas → tautan yang sama kini menampilkan Lunas.

**Alur C — Tambah teknisi:**
Admin → Pengguna → **+ Tambah Pengguna** → isi nama, email, peran Teknisi → simpan → teknisi login dengan kata sandi awal dan menggantinya sendiri.

## 8. Desain & Pengalaman Pengguna

- **Mobile-first dan responsif**: navigasi bawah (bottom navigation) di HP — Dashboard, Pekerjaan, Invoice, Pelanggan, Lainnya (Produk, Pengguna, Laporan, Pengaturan); sidebar lengkap di desktop.
- **Identitas visual GTG**: Deep Navy `#142B4A`, Royal Blue `#2563EB`, Sky Blue `#38BDF8`, font Plus Jakarta Sans — konsisten dengan website dan invoice GTG saat ini.
- Bahasa Indonesia penuh, istilah sederhana, tombol besar mudah disentuh, formulir singkat dengan nilai bawaan yang cerdas (tanggal hari ini, harga dari daftar layanan).
- Status memakai warna konsisten: hijau = lunas/selesai, kuning = DP/proses, merah = belum lunas/terlambat.
- Mode gelap mengikuti pengaturan perangkat (opsional, Fase 1 bila tidak menambah kompleksitas).
- Mockup interaktif menyertai PRD ini untuk persetujuan tampilan sebelum pembangunan.

## 9. Spesifikasi Invoice

| Aspek | Spesifikasi |
|---|---|
| Nomor | Otomatis berurutan `INV/#####`, nomor awal dapat diatur (melanjutkan INV/00090) |
| Ukuran cetak | A4 (210×297 mm) dan A5 (148×210 mm), pratinjau akurat |
| Isi | Logo, identitas usaha, pelanggan, item, diskon, total, dibayar, sisa, status, jatuh tempo, catatan garansi, info transfer, cap stempel |
| Digital | Tautan publik hanya-baca bertoken; PDF unduhan; kirim WhatsApp |
| Pembaruan | Status pembayaran pada tautan selalu terkini |

## 10. Arsitektur Teknis (Rekomendasi)

Stack sama dengan English Mastery yang sudah terbukti: **Next.js + Supabase (PostgreSQL, Auth, RLS) + Vercel**, kode di repo GitHub `diyansantoso/gtg`.

**Basis data (diputuskan 11 Desember 2026):** memakai **project Supabase GTG Admin yang sudah ada** (menambah tabel baru di samping tabel klien/tiket yang sudah berjalan), karena:
1. Data pelanggan menyatu dengan panel admin yang sudah dipakai.
2. Kuota project gratis Supabase terbatas; project baru berisiko harus menonaktifkan project lain.
3. Satu login admin untuk semua alat internal GTG.

Project gratis Supabase di-pause bila aktivitas sangat rendah selama ±7 hari. Untuk mencegahnya, sejak go-live dipasang **ping keep-alive otomatis** berkala (beberapa request ringan per hari), di samping pemakaian harian aplikasi itu sendiri yang sudah cukup untuk menjaga project tetap aktif. Data tidak hilang saat pause dan pemulihan cukup sekali klik Resume. Alternatif yang dipertimbangkan dan ditolak: GitHub sebagai database (tidak aman untuk data pelanggan/keuangan), Neon/Turso (tanpa login bawaan), Firebase (model data dokumen).

**Tabel utama:** `profiles` (pengguna & peran), `customers` (pelanggan), `products` (katalog produk & jasa beserta stok), `work_logs` (catatan pekerjaan), `invoices` (invoice + token berbagi + status), `invoice_items`, `payments` (riwayat pembayaran/DP), `services` (daftar harga), `settings` (profil usaha).

**Keamanan:**
- Row Level Security aktif; hanya pengguna login yang dapat mengakses data operasional.
- Halaman invoice publik hanya membaca satu invoice berdasarkan token acak panjang melalui fungsi khusus — daftar invoice tidak dapat ditelusuri publik.
- Kunci rahasia (service role) hanya di server Vercel, tidak pernah di browser.
- Kata sandi pengguna dikelola Supabase Auth (hash aman), reset kata sandi tersedia.

**Domain (diputuskan 11 Desember 2026):** `it.gtg.my.id` — subdomain dari domain yang sudah dimiliki, diarahkan ke Vercel. Tautan invoice publik berbentuk `it.gtg.my.id/invoice/<token>`.

## 11. Rencana Pengembangan Bertahap

| Fase | Isi | Hasil |
|---|---|---|
| **0 — Persetujuan** | PRD + mockup interaktif | Keputusan Bab 14 |
| **1 — Inti** | Login & peran, pelanggan, catatan pekerjaan, invoice + cetak A4/A5 + PDF + tautan berbagi + WhatsApp, dashboard, pengguna | Aplikasi siap pakai harian |
| **2 — Penyempurnaan** | Laporan & ekspor CSV, foto pekerjaan, pengingat piutang, daftar harga layanan | Operasional lebih rapi |
| **3 — Integrasi** | Penyatuan dengan Admin GTG / modul POS sesuai RPD (kasir, stok, tiket servis) | Satu sistem GTG |

Pembangunan Fase 1 mengikuti pola yang sudah berjalan: Muse membangun kode lengkap dan mengunggahnya ke GitHub; Diyan melakukan langkah manual singkat (isi environment variable di Vercel, jalankan SQL, jadikan akun admin) dengan panduan langkah demi langkah.

### Jadwal rinci pelaksanaan

| Tahap | Pekerjaan | Pelaksana | Perkiraan |
|---|---|---|---|
| **0. Persetujuan** | Setujui 4 keputusan tersisa (Bab 14); masukan tampilan dari mockup bila ada | Diyan | Hari ini |
| **1. Fondasi** | Skema database (tabel + RLS + data awal daftar harga & pengaturan usaha); kode login & peran, dashboard, pelanggan, katalog produk, catatan pekerjaan; unggah ke repo `diyansantoso/gtg` | Muse | 1 sesi kerja |
| **2. Invoice & berbagi** | Modul invoice (pilih produk dari katalog, nomor otomatis, DP/pelunasan), cetak A4/A5 + PDF, tautan publik + kirim WhatsApp, pengelolaan pengguna, laporan, pengaturan; uji build | Muse | 1 sesi kerja |
| **3. Go-live** | Jalankan SQL di Supabase; deploy Vercel dari repo + isi environment variable; tambah domain `it.gtg.my.id` di Vercel + record DNS di Cloudflare; daftar akun admin; pasang ping anti-pause otomatis; verifikasi situs live & uji alur catat kerja → invoice → tautan → cetak | Diyan (dipandu) + Muse | ±30–60 menit |
| **4. Uji pakai** | Dipakai untuk pekerjaan nyata; laporan kendala/masukan; perbaikan & penyesuaian template invoice/daftar harga | Diyan + Muse | Beberapa hari pemakaian |
| **5. Fase 2** | Laporan & ekspor CSV, foto pekerjaan, pengingat piutang | Muse | Setelah Fase 1 stabil |

Catatan jadwal: Tahap 1–2 dapat selesai pada hari yang sama bila persetujuan Tahap 0 cepat; Tahap 3 bergantung pada langkah manual Diyan. Tidak ada biaya tambahan: memakai Supabase, Vercel, dan domain yang sudah dimiliki.

## 12. Kriteria Penerimaan (Fase 1)

1. Admin dan Teknisi dapat login; Teknisi tidak dapat membuka menu Pengguna/Pengaturan.
2. Catatan pekerjaan dapat ditambah, diedit, dihapus, dicari, dan difilter per tanggal/status.
3. Invoice dapat dibuat dari catatan pekerjaan dengan data terisi otomatis dan nomor berurutan.
4. Invoice tercetak rapi di A4 dan A5 (pratinjau = hasil cetak), dan PDF dapat diunduh.
5. Tautan invoice dapat dibuka tanpa login, menampilkan status terkini, dan tidak dapat ditebak/ditelusuri.
6. Pelanggan, pengguna, dan produk dapat ditambah, diedit, dan dinonaktifkan; produk dari katalog dapat dipilih saat membuat invoice dengan detail dan harga terisi otomatis, dan stok produk terlacak berkurang saat invoice terbit.
7. Dashboard menampilkan ringkasan hari ini dan invoice belum lunas secara akurat.
8. Tampilan nyaman di HP (navigasi bawah) dan desktop (sidebar), tanpa elemen tumpang tindih.

## 13. Risiko & Mitigasi

| Risiko | Mitigasi |
|---|---|
| Tautan invoice tersebar ke pihak lain | Token acak panjang; Admin dapat mengganti/menonaktifkan tautan |
| Data hilang | Basis data cloud Supabase dengan cadangan otomatis paket gratis; ekspor CSV berkala |
| Kuota email Supabase (reset kata sandi) | SMTP Gmail yang sedang disiapkan dapat dipakai bersama |
| Salah catat pembayaran | Riwayat pembayaran tercatat; status invoice dihitung dari pembayaran, bukan diketik manual |

## 14. Keputusan yang Membutuhkan Persetujuan

1. **Nama aplikasi**: awalnya GTG Kerja, diganti Diyan menjadi **GTG COMPUTER** (11 Desember 2026).
2. **Basis data**: ✅ diputuskan Supabase (project GTG Admin yang sudah ada) + ping anti-pause otomatis (11 Desember 2026).
3. **Domain**: ✅ diputuskan `it.gtg.my.id` (11 Desember 2026).
4. **Pengguna awal**: ✅ Diyan sendiri sebagai Admin; teknisi ditambah kemudian lewat menu Pengguna.
5. **Nomor invoice awal**: ✅ melanjutkan **INV/00091**.

Setelah kelima keputusan ini disetujui (boleh sekaligus dengan kata "setuju pakai rekomendasi"), pembangunan Fase 1 dimulai.

---

*Lampiran — Daftar harga layanan awal (dari price list GTG Computer yang berlaku): Instal Ulang Basic Rp50.000; Standar Rp100.000; Lengkap Rp150.000; Add-on software design Rp50.000; Home service gratis ≤ 6 km, di atasnya +Rp25.000; Garansi 7 hari. Harga dapat diubah kapan saja di menu Pengaturan.*
