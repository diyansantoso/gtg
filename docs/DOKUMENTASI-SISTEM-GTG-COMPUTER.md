# Dokumentasi Sistem GTG COMPUTER — it.gtg.my.id

> Dokumen pegangan untuk update, backup/restore, dan install ulang sistem
> GTG COMPUTER. Terakhir diperbarui: 14 Desember 2026.
> Sistem internal Team GTG COMPUTER untuk catatan pekerjaan, RAB,
> tanda terima, dan invoice digital.

## Daftar Isi

1. [Gambaran Umum](#1-gambaran-umum)
2. [Flowchart Struktur Sistem](#2-flowchart-struktur-sistem)
3. [Fitur dan Penjelasannya](#3-fitur-dan-penjelasannya)
4. [Peran Admin vs Teknisi](#4-peran-admin-vs-teknisi)
5. [Arsitektur Teknis](#5-arsitektur-teknis)
6. [Backup Database dan Restore](#6-backup-database-dan-restore)
7. [Install dengan Domain Baru](#7-install-dengan-domain-baru)
8. [Checklist Uji Akhir](#8-checklist-uji-akhir)
9. [Catatan Keamanan](#9-catatan-keamanan)

---

## 1. Gambaran Umum

GTG COMPUTER adalah aplikasi web internal usaha GTG Computer (IT Support
Canggu, Bali) untuk mengelola pekerjaan harian: catatan pekerjaan, jadwal,
RAB (penawaran), invoice, tanda terima barang, produk/stok, jasa, pelanggan,
laporan, pengguna, dan pengaturan. Pelanggan menerima dokumen lewat tautan
publik + WhatsApp, bisa tanda tangan elektronik dengan PIN, dan bisa cek
status lewat bot Telegram.

| Bagian | Keterangan |
|---|---|
| Domain produksi | `https://it.gtg.my.id` |
| Repo source code | GitHub `diyansantoso/gtg` (branch `main`) |
| Hosting aplikasi | Vercel (deploy otomatis tiap push ke `main`) |
| Database + Auth + Storage | Supabase project **gtg** (ref `ludqzgdydzjdawhwghqr`) |
| Bot pelanggan | Telegram, webhook di Vercel yang sama |
| APK Android | Pembungkus TWA situs (package `my.id.gtg.computer`) |

Alur deploy: ubah kode → push ke `main` → Vercel build + deploy otomatis →
service worker versi baru (mengikuti commit) mengaktifkan cache baru di HP.

---

## 2. Flowchart Struktur Sistem

### 2.1 Peta sistem keseluruhan

```mermaid
flowchart TB
    subgraph Pengguna
        A[Admin]
        T[Teknisi]
        P[Pelanggan]
    end
    subgraph Vercel["Vercel — it.gtg.my.id (Next.js)"]
        APP[Aplikasi web<br/>Beranda, Pekerjaan, Jadwal,<br/>RAB, Invoice, Tanda Terima,<br/>Produk, Jasa, Pelanggan,<br/>Laporan, Pengguna, Pengaturan]
        PUB[Halaman publik dokumen<br/>/invoice/token, /rab/token,<br/>/tanda-terima/token]
        API[API server<br/>/api/register, /api/admin/users,<br/>/api/telegram/*]
    end
    subgraph Supabase["Supabase project gtg"]
        DB[(PostgreSQL + RLS)]
        AUTH[Auth email/password]
        ST[Storage bukti pembayaran]
    end
    WA[WhatsApp pelanggan]
    TG[Bot Telegram pelanggan]

    A --> APP
    T --> APP
    APP --> DB
    APP --> AUTH
    APP --> ST
    API --> DB
    PUB -->|RPC token + PIN| DB
    APP -->|kirim tautan + PIN| WA
    WA --> P
    P --> PUB
    P --> TG
    TG -->|webhook| API
    API -->|notifikasi status| TG
```

### 2.2 Pendaftaran dan persetujuan akun

```mermaid
flowchart TD
    S([Orang membuka /daftar]) --> Q{Saklar pendaftaran<br/>di Pengaturan terbuka?}
    Q -->|Ditutup| X[Halaman Pendaftaran Ditutup<br/>server menolak akun baru]
    Q -->|Terbuka| R[Daftar email + password]
    R --> E{Konfirmasi email<br/>aktif di Supabase?}
    E -->|Ya| M[Klik tautan di email]
    E -->|Tidak| L
    M --> L[Login]
    L --> W[Layar Selamat Datang<br/>status Menunggu Persetujuan Admin<br/>tanpa menu, tanpa data]
    W --> AD{Admin membuka<br/>menu Pengguna}
    AD -->|Aktifkan| OK[Akun aktif sesuai peran<br/>Admin / Teknisi]
    AD -->|Biarkan / Nonaktifkan / Hapus| NO[Tetap terkunci]
    OK --> APP([Masuk aplikasi])
```

Catatan: akun yang dibuat admin sendiri dari menu Pengguna langsung aktif.
Penegakan di database (RLS): akun menunggu/nonaktif tidak bisa membaca atau
menulis data usaha, termasuk lewat API langsung.

### 2.3 Pekerjaan dan jadwal

```mermaid
flowchart LR
    J[Jadwal dibuat] --> S[Selesai dikerjakan]
    S --> W[Catat Pekerjaan<br/>status Selesai]
    P[Pekerjaan Baru] --> MW[Menunggu]
    MW -->|Mulai Proses| PR[Proses]
    PR -->|Selesaikan| SL[Selesai]
    PR -->|kembali| MW
    SL --> INV[Buat Invoice]
    MW -.->|Batal dari Edit| B[Batal, bisa dipulihkan]
```

Papan proses kerja: kolom Menunggu (kuning) / Proses (biru) / Selesai
(hijau), hitungan + total rupiah per kolom, drag antar-kolom di desktop,
tab per status di HP. Model tampilan bisa diganti: Papan, Daftar ringkas,
Tabel, Kartu besar (tersimpan per menu).

### 2.4 RAB → Invoice

```mermaid
flowchart TD
    R[Buat RAB: pelanggan, item<br/>Perangkat/Jasa/Lain-lain,<br/>diskon, PPN, DP] --> K[Kirim WhatsApp<br/>tautan publik + PIN]
    K --> C{Pelanggan}
    C -->|Lihat dokumen| V[Tanpa PIN]
    C -->|Setujui| SG[Masukkan PIN →<br/>tanda tangan elektronik]
    SG --> ST[Status RAB = Disetujui]
    ST --> CV[Jadikan Invoice<br/>item + garansi tersalin]
    CV --> I[Invoice terbit<br/>nomor otomatis INV/xxxxx]
    I --> PAY[Catat pembayaran<br/>DP / pelunasan + bukti foto]
    PAY --> L{Lunas?}
    L -->|Ya| LS[Stempel LUNAS hijau<br/>di blok total]
    L -->|Belum| DP[Badge DP bila ada pembayaran]
```

### 2.5 Tanda terima barang

```mermaid
flowchart TD
    A[Barang diterima / diambil<br/>buat tanda terima TT/xxxxx] --> B[Kirim WA tautan + PIN<br/>pelanggan tanda tangan penyerah]
    B --> C[Status: Diterima]
    C --> D[Proses]
    D --> E{Estimasi berubah?}
    E -->|Ya| U[Update Estimasi & Berita<br/>alasan WAJIB, tercatat riwayat<br/>lama → baru + alasan + waktu]
    U --> N[Kabari pelanggan via WA<br/>tautan yang sama]
    N --> D
    E -->|Tidak| F[Siap Diambil]
    F --> G[Serahkan barang di depan pemilik]
    G --> H[Sudah Diambil<br/>kirim lagi tautan sama sebagai bukti]
```

Satu tautan yang sama dipakai dari awal sampai akhir; isinya selalu status
terbaru. Estimasi hanya bisa diubah lewat menu Update Estimasi & Berita
dengan alasan (anti asal ubah).

### 2.6 Tanda tangan elektronik + PIN

```mermaid
flowchart TD
    D[Dokumen invoice/RAB/tanda terima<br/>PIN 6 angka otomatis per dokumen] --> K[Kirim WA: tautan + PIN]
    K --> V[Pelanggan membuka tautan<br/>dokumen langsung terlihat TANPA PIN]
    V --> S{Mau tanda tangan?}
    S -->|Ya| PIN[Masukkan PIN]
    PIN --> Q{PIN benar?}
    Q -->|Salah 5x| LOCK[Terkunci 15 menit<br/>admin bisa Ganti PIN untuk membuka]
    Q -->|Benar| SIGN[Gambar tanda tangan + nama terang<br/>+ centang persetujuan]
    SIGN --> DONE[Terkunci permanen, gambar/nama/waktu<br/>tampil di dokumen, Print/PDF, tautan publik]
```

### 2.7 Bot Telegram pelanggan

```mermaid
flowchart TD
    W[Pesan WA berisi tautan<br/>t.me/bot?start=KODE_ACAK] --> B[Pelanggan ketuk tautan<br/>atau ketik kode manual]
    B --> PIN[Masukkan PIN dokumen<br/>PIN tanda tangan yang sama]
    PIN --> Q{Benar?}
    Q -->|Salah 5x| L[Terkunci 15 menit]
    Q -->|Benar| R[Ringkasan status saja:<br/>tanda terima / invoice / RAB<br/>tanpa alamat, nomor HP, data sensitif]
    R --> BTN[Tombol: Cek Lagi, Lihat Riwayat/<br/>Info Pembayaran/Setujui,<br/>Lihat Dokumen, Hubungi via WhatsApp]
    CH[Status/estimasi/pembayaran<br/>berubah di aplikasi] --> NT[Notifikasi Telegram otomatis<br/>ke pelanggan yang pernah membuka bot]
```

Bot hanya membaca database; update tetap dari aplikasi. `/stop` di bot
mematikan notifikasi. Sesi terverifikasi berlaku 90 hari.

---

## 3. Fitur dan Penjelasannya

### Menu (berkelompok)

- **Operasional:** Beranda, Pekerjaan, Jadwal.
- **Dokumen:** RAB, Invoice, Tanda Terima.
- **Katalog:** Produk, Jasa, Pelanggan.
- **Sistem:** Laporan, Pengguna (admin), Pengaturan.
- HP: menu bawah Beranda/Pekerjaan/RAB/Invoice/Menu; navigasi utama
  hamburger + drawer.

### Beranda
Ringkasan pekerjaan, pendapatan, piutang, jadwal terdekat, pintasan catat
pekerjaan. Angka mengikuti batas peran (teknisi hanya data buatannya).

### Pekerjaan
Papan proses Menunggu/Proses/Selesai/Batal + model tampilan Daftar/Tabel/
Kartu besar. Form mobile full-screen, input 16px, tombol Simpan sticky.
`started_at`/`completed_at` tercatat otomatis.

### Jadwal
Jadwal kunjungan/pekerjaan mendatang; menyelesaikan jadwal mencatat
pekerjaan berstatus Selesai.

### RAB
Penawaran: nomor otomatis, item berkelompok Perangkat/Jasa/Lain-lain,
subtotal kelompok, diskon, PPN opsional, total, terbilang, DP dan sisa,
ketentuan 5 poin, garansi per item. Status Draft/Terkirim/Disetujui/Batal
(badge status tidak tampil di lembar dokumen). Print/Unduh PDF A4, tautan
publik `/rab/<token>`, kirim WA, **Jadikan Invoice**.

### Invoice
Nomor otomatis mulai INV/00091, item + detail + garansi per item, terbilang,
subtotal/diskon/total/dibayar/sisa, ketentuan pembayaran 3 poin, info bank
bila diisi di Pengaturan. Status dihitung dari pembayaran. Stempel LUNAS
hijau miring di blok total bila lunas; tanpa label Belum Lunas. Lampiran
bukti pembayaran (foto/PDF maks 5 MB, hanya pengguna login, foto dikompres
otomatis di browser sebelum upload). Print/Unduh PDF A4, tautan publik
`/invoice/<token>`, rute lama `/nota/...` redirect. Pesan WA tanpa status
pembayaran.

### Tanda Terima
Barang ditinggal/diambil: pelanggan, barang, kelengkapan, kondisi, keluhan,
keperluan, tanggal terima, estimasi selesai, foto barang (kompres otomatis),
status Diterima → Proses → Siap Diambil → Sudah Diambil, tombol tahap cepat,
riwayat perjalanan barang, Update Estimasi & Berita (alasan wajib, riwayat
lama → baru tercatat), tautan publik + PIN tanda tangan penyerah.

### Produk & Jasa
Katalog dengan SKU/kategori/harga/stok + peringatan stok menipis/
spesifikasi/garansi/margin/riwayat stok, saklar lacak stok (stok berkurang
saat invoice terbit, kembali saat batal/hapus — trigger database).
Edit/hapus di semua model tampilan; hapus produk tidak merusak invoice lama
(nama + harga item tersimpan sebagai teks).

### Pelanggan
Data pelanggan, tambah baru dari form dokumen (peringatan duplikat),
edit/nonaktifkan/hapus. Pelanggan yang punya riwayat tidak bisa dihapus
(diarahkan Nonaktifkan) agar nama di dokumen lama utuh. Berbagi pelanggan:
lihat Bab 4.

### Laporan
Pendapatan/piutang Harian–Tahunan + grafik, mengikuti batas peran.

### Pengguna (admin)
Daftar akun (menunggu tampil paling atas + badge), Aktifkan/Nonaktifkan,
Edit peran/status, Reset Kata Sandi, Hapus dengan konfirmasi wajib ketik
`DELETE` (admin tidak bisa menghapus akun sendiri; data usaha lama utuh).

### Pengaturan
- **Profil Usaha:** nama, tagline kop surat, alamat, WhatsApp, telepon,
  email, nomor invoice berikutnya, catatan kaki.
- **Kop Surat Dokumen:** desain A (berlogo), B (aksen teal), C (logo besar),
  D (tanpa logo, tagline simetris — bawaan). Switch tampil/sembunyi Logo,
  Tagline, Alamat, WhatsApp, Telepon, Email. GTG COMPUTER satu warna navy
  `#0B2A4A`; tagline bawaan "IT Support Canggu, Bali". Klik desain langsung
  tersimpan, berlaku invoice/RAB/tanda terima + tautan publik + PDF.
- **Logo Kop Surat & Cap Stempel:** upload PNG transparan, dikecilkan
  otomatis, Hapus/Kembali ke bawaan.
- **Pembayaran:** Bank, Nomor rekening, Atas nama (tampil di invoice bila
  diisi).
- **Pendaftaran Akun Baru:** saklar pendaftaran publik Terbuka/Ditutup.
- **Cache Aplikasi:** tombol Bersihkan Cache (sesi login tidak disentuh).
- Teknisi: Pengaturan versi terbatas — hanya Nama User + Ganti Kata Sandi
  sendiri (wajib kata sandi lama).

### Dokumen A4 (invoice/RAB/tanda terima)
Satu template kop seragam, judul + nomor + tanggal kanan atas, WA pelanggan
teks saja format `WA: 08xx-xxxx-xxxx`, tabel item + detail kecil + garansi
italic, tanda tangan dua kolom inset + cap, tanpa footer bawah. Kop hanya
halaman 1; halaman 2+ kepala tabel berulang, blok penutup utuh di lembar
terakhir. Tombol dokumen: **Print** dan **Unduh**. Judul tautan publik bersih:
"GTG COMPUTER — Invoice/RAB/Tanda Terima", `noindex`.

### Cache & kecepatan (PWA/APK)
Service worker berversi mengikuti commit deploy; shell + aset statis
cache-first, navigasi network-first dengan fallback cache, cache lama
dihapus otomatis saat versi baru aktif. Tidak pernah di-cache: API Supabase,
`/api/`, tautan publik token. Data terakhir disimpan terikat userId (PIN dan
tanda tangan dibuang sebelum cache), kedaluwarsa 7 hari, dihapus saat
keluar akun. APK TWA ikut cepat tanpa install ulang.

### Mode demo
Tanpa env Supabase, aplikasi jalan mode demo (data contoh di localStorage).
Akun contoh ada di README repo. Mode demo mengikuti batas peran yang sama.

---

## 4. Peran Admin vs Teknisi

| Kemampuan | Admin | Teknisi |
|---|---|---|
| Lihat semua data usaha | Ya | Tidak — hanya buatannya sendiri |
| Pekerjaan, jadwal | Semua | Hanya miliknya sendiri |
| Invoice, RAB, tanda terima | Semua | Buat bisa, hanya lihat/edit buatannya |
| Produk, jasa | Semua | Hanya buatannya sendiri |
| Pelanggan | Semua | Buatannya + yang dibagikan admin |
| Laporan | Penuh | Hanya dari data buatannya |
| Menu Pengguna | Ya | Tidak tampil |
| Pengaturan usaha, kop, cap, logo, pembayaran, saklar pendaftaran | Ya | Tidak tampil |
| Pengaturan nama user + ganti kata sandi sendiri | Ya | Ya (versi terbatas) |
| Aktifkan/nonaktifkan/hapus akun | Ya | Tidak |
| Hapus pelanggan | Ya (tanpa riwayat) | Hanya pelanggan buatannya tanpa riwayat |

Aturan kepemilikan (`created_by`):

- Teknisi hanya melihat/mengedit data dengan `created_by` = dirinya:
  invoice, RAB, tanda terima (termasuk item, pembayaran, bukti pembayaran),
  pekerjaan, jadwal, produk, jasa, pelanggan.
- Data lama tanpa `created_by` hanya terlihat admin.
- Penegakan berlapis: penyaringan di aplikasi (daftar, detail, pencarian,
  papan proses, beranda, laporan, katalog pemilih) + penjaga mutasi di
  store + RLS database `own_data(created_by)` termasuk lewat API langsung.
- Belum ada kolom penugasan (`assigned_to`): pekerjaan/jadwal buatan admin
  tidak terlihat teknisi. Bila perlu admin menugaskan ke teknisi tertentu,
  itu fitur tambahan berikutnya.

Berbagi pelanggan (keputusan admin):

- Tiap pelanggan: **Dibagikan ke Semua Teknisi** (bawaan/default, termasuk
  pelanggan lama) atau **Hanya Admin**, dengan lencana status.
- Pelanggan baru: pilihan berbagi di form + konfirmasi eksplisit saat simpan.
- Admin bisa select banyak sekaligus (centang per pelanggan di semua model
  tampilan, Pilih semua) lalu ubah berbagi massal.
- Teknisi bisa memakai pelanggan yang dibagikan di dokumennya, tetapi tidak
  bisa edit/nonaktifkan/hapus pelanggan admin dan tidak bisa mengubah
  status berbaginya. Pelanggan buatannya sendiri bisa ia atur (Hanya Saya).
- Nama pelanggan yang terikat dokumen buatan teknisi tetap terbaca pada
  dokumennya sendiri walau pelanggan itu tidak dibagikan.

Akun menunggu/nonaktif: hanya layar Selamat Datang (background 3D animasi,
imbauan "Aplikasi internal khusus Team GTG COMPUTER"), tanpa menu/data.
Fail-closed: hanya status persetujuan eksplisit aktif yang boleh masuk.

---

## 5. Arsitektur Teknis

### Stack

- **Frontend/backend:** Next.js 14.2 (App Router) + React 18 + TypeScript
  strict + Tailwind CSS 3, ikon lucide-react.
- **Database/Auth/Storage:** Supabase (PostgreSQL + Row Level Security,
  Auth email/password, Storage bucket bukti pembayaran).
- **Hosting:** Vercel, deploy otomatis dari GitHub `diyansantoso/gtg`
  branch `main`. Vercel tidak tidur walau tidak dipakai.
- **Bot:** Telegram Bot API via webhook `app/api/telegram/webhook`
  (+ `notify`, `setup`), kode di `lib/telegram/`.
- **PWA/APK:** manifest + service worker `app/sw.js/route.ts`; APK TWA
  package `my.id.gtg.computer` versi 1.0.1, keystore wajib dipertahankan
  untuk update (di `~/workspace/gtg-computer-apk-build/keystore/`, izin 600).

### Struktur kode (terstruktur, terbaca manusia)

```
app/            halaman per menu + api/ (register, admin/users, telegram/*)
components/     Shell, WelcomeGate, editor & pratinjau dokumen, form, UI
lib/            store.tsx (state + penjaga mutasi), types, supabase,
                cache, imageCompression, receipt-flow, telegram/
supabase/       schema.sql (gabungan, idempoten) + SQL per fitur
docs/           PRD.md, telegram-bot.md, DOKUMENTASI-SISTEM-GTG-COMPUTER.md
public/         manifest.webmanifest, icon.svg, assetlinks.json
```

Perintah: `npm install`, `npm run dev`, `npm run build`,
`npm run typecheck` (`tsc --noEmit`).

### Tabel database utama

`profiles`, `clients`, `products`, `services`, `work_records`, `schedules`,
`invoices`, `invoice_items`, `payments`, `rabs`, `rab_items`, `receipts`,
`app_settings`, `telegram_bot_sessions`, `telegram_bot_pending`,
`registration_allowances`.

RPC penting: `get_public_invoice`, `get_public_rab`, `get_public_receipt`
(tautan publik token, PIN tidak ikut), `verify_sign_pin`, `sign_document`,
`is_admin`, `is_approved`, `own_data`, `update_own_profile_name`,
`enforce_registration_open`, trigger stok produk dan `handle_new_user`.

### Environment Variables (nama saja, nilai rahasia tidak dicatat)

Di Vercel → Settings → Environment Variables (lokal: `.env.local` dari
`.env.example`). Tanpa variabel Supabase aplikasi jalan mode demo.

| Nama | Keterangan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase gtg |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | RAHASIA, server saja, tanpa awalan NEXT_PUBLIC_ |
| `TELEGRAM_BOT_TOKEN` | RAHASIA, token dari @BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | RAHASIA, kata rahasia bebas buatan sendiri |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | username bot tanpa @ |
| `NEXT_PUBLIC_APP_URL` | opsional, URL aplikasi |

Setelah mengubah env var: Redeploy (Deployments → titik tiga deployment
teratas → Redeploy).

### SQL yang pernah dijalankan (Supabase project gtg)

Semua idempoten (aman dijalankan ulang), juga tergabung di
`supabase/schema.sql`. Bila Supabase menampilkan "Potential issues", pilih
**Run and enable RLS**.

| File | Isi | Status |
|---|---|---|
| `schema.sql` | Skema dasar gabungan | Jalan |
| `rab.sql` | Tabel RAB + RPC publik | Jalan (RAB terbukti dibuat) |
| `garansi-per-item.sql` | Garansi per item | Jalan (dikonfirmasi Diyan) |
| `tanda-tangan-pin.sql` | PIN + tanda tangan elektronik | Tampak jalan (PIN terkirim, dokumen tertandatangani) |
| `proses-kerja.sql` | Status proses + Batal | Konfirmasi belum tercatat |
| `pengaturan-cap-pembayaran.sql` | Cap + pembayaran (opsional) | Opsional, kunci dibuat otomatis |
| `kop-custom.sql` | Kop custom (opsional) | Opsional |
| `logo-upload.sql` | Logo di tautan publik | Konfirmasi belum tercatat |
| `tanda-terima.sql` | Tabel tanda terima + RPC | Tampak jalan |
| `tanda-terima-alur.sql` | Riwayat status | Konfirmasi belum tercatat |
| `tanda-terima-estimasi.sql` | Riwayat estimasi & berita | Diyan menyatakan sudah |
| `telegram-bot.sql` | Sesi bot Telegram | Jalan (bot terbukti bekerja) |
| `pendaftaran-approval.sql` + `pendaftaran-saklar.sql` | Persetujuan + saklar | Digantikan file gabungan di bawah |
| `keamanan-pendaftaran-sekali-jalan.sql` | Approval + saklar + bersihkan policy lama | Jalan (gerbang terbukti bekerja) |
| `teknisi-dokumen-sendiri.sql` | Batas data teknisi (versi terkoreksi) | Jalan (dikonfirmasi Diyan) |
| `teknisi-pelanggan-profil.sql` | Pelanggan sendiri + profil teknisi | Dikirim, konfirmasi belum tercatat |
| `pelanggan-berbagi-teknisi.sql` | Berbagi pelanggan | Dikirim, konfirmasi belum tercatat |
| `pelanggan-perusahaan-tempat.sql` | Nama perusahaan/tempat pelanggan + salinan beku tanda tangan | Dikirim 19 Des 2026, menunggu Diyan menjalankan; jalankan paling terakhir, jangan jalankan ulang SQL dokumen lama sesudahnya |

Catatan: aplikasi dirancang aman sebelum SQL fitur dijalankan (fitur
menampilkan pesan jelas meminta SQL), tetapi penegakan database baru aktif
setelah SQL-nya jalan. Untuk install baru cukup jalankan `schema.sql`
terbaru sekali — isinya sudah gabungan semua fitur di atas.

Pengaturan Supabase terkait:

- Authentication → Providers → Email: Confirm email (template konfirmasi
  bahasa GTG COMPUTER di Authentication → Email Templates → Confirm signup).
- Authentication → URL Configuration: Site URL `https://it.gtg.my.id`,
  Redirect URLs `https://it.gtg.my.id/**`.
- Project gratis bisa pause bila tidak dipakai ±7 hari; ada ping anti-pause
  tiap 48 jam dari Muse. Kapasitas gratis ±500 MB database + 1 GB storage;
  dokumen teks kecil (puluhan ribu dokumen), yang cepat penuh adalah foto —
  karena itu semua upload foto dikompres otomatis di browser.

---

## 6. Backup Database dan Restore

### Keadaan sekarang (jujur)

- Backup terenkripsi mingguan dirancang jalan di repo **PRIVATE**
  `gtgcomputer/backup` via GitHub Actions, Senin 03:00 WITA.
- Sampai 14 Desember 2026 pagi **belum ada backup sukses terverifikasi**
  (folder `backups/` belum berisi file `.sql.enc`). Jangan anggap backup
  aktif sebelum dua file `.sql.enc` terlihat dan ukurannya masuk akal.
- Cadangan kedua: backup PC di `C:\Users\DS\gtg-vibe-coding\backup-supabase\`
  (Task Scheduler "Backup Supabase GTG", Senin 03:00 + saat login, retensi
  8 file). `backup.env` harus diisi Diyan sendiri; sampai terisi dan
  `cek-backup.bat` menampilkan "SIAP backup", belum ada backup dari PC.

### Cara kerja backup

- `pg_dump` skema `public`, `auth`, `storage` (metadata file; isi file
  Storage bucket tidak ikut) dengan `--no-owner --no-privileges`.
- Enkripsi OpenSSL AES-256-CBC + PBKDF2, hasil `gtg-YYYY-MM-DD.sql.enc`
  (dan `english-mastery-...` untuk project English Mastery).
- Retensi 8 file terbaru per database. File `.sql` polos selalu dihapus
  setelah enkripsi.
- Secret GitHub (nama saja): `GTG_DATABASE_URL`, `EN_DATABASE_URL`
  (URI **Session pooler** port 5432, bukan Transaction 6543),
  `BACKUP_PASSPHRASE`. Nilai tidak boleh dikirim ke chat.

### Verifikasi backup

1. Repo `gtgcomputer/backup` → tab Actions → run terakhir harus hijau.
2. Folder `backups/` berisi `gtg-YYYY-MM-DD.sql.enc` terbaru (Senin
   terakhir) dengan ukuran wajar (bukan 0 byte).
3. Sesekali uji dekripsi satu file (tanpa restore) untuk memastikan
   passphrase benar.

### Restore

1. Unduh file `.sql.enc` dari repo backup (atau folder `backups\` di PC).
2. Dekripsi (passphrase diminta saat perintah jalan, jangan ditulis di
   perintah/chat):

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -in gtg-YYYY-MM-DD.sql.enc -out gtg.sql
   ```

3. Pulihkan ke project Supabase tujuan dengan `psql` memakai URI Session
   pooler project tujuan:

   ```bash
   psql "URI_SESSION_POOLER_TUJUAN" -f gtg.sql
   ```

4. File Storage (bukti pembayaran, foto barang) tidak ikut backup database;
   bila project tujuan baru, file lama tidak kembali dari backup ini.
5. Setelah restore: cek login admin, daftar invoice/RAB/tanda terima,
   tautan publik, dan bot Telegram (Bab 8). Bila backup berasal dari
   sebelum SQL `pelanggan-perusahaan-tempat.sql`, jalankan ulang file
   itu setelah restore agar kolom perusahaan/tempat kembali. Hapus
   file `gtg.sql` polos setelah selesai.

Peringatan: restore menimpa data tujuan. Untuk uji, restore ke project
Supabase kosong terpisah dulu, jangan langsung ke produksi.

---

## 7. Install dengan Domain Baru

Memakai source code dan database yang ada (data tidak pindah). Contoh domain
baru: `app.contoh.my.id`.

### 7.1 Clone dan jalankan lokal (opsional, untuk cek)

```bash
git clone https://github.com/diyansantoso/gtg.git
cd gtg
npm install
cp .env.example .env.local   # isi env vars Bab 5
npm run dev                  # http://localhost:3000
```

Tanpa `.env.local` aplikasi jalan mode demo.

### 7.2 Deploy Vercel

1. Vercel → Add New Project → Import repo `diyansantoso/gtg`
   (framework Next.js terdeteksi otomatis, root directory bawaan).
2. Isi semua Environment Variables Bab 5 sebelum/sesudah deploy pertama.
3. Deploy, lalu Redeploy sekali agar env var terbaca penuh.
4. Bila database yang dipakai project Supabase baru (bukan yang ada):
   jalankan `supabase/schema.sql` sekali di SQL Editor (Run and enable RLS
   bila ditanya), daftar akun pemilik, jadikan admin:

   ```sql
   update public.profiles set role = 'admin', approval_status = 'aktif', is_active = true
   where email = 'email-anda@contoh.com';
   ```

### 7.3 Domain dan DNS

1. Vercel → project → Settings → Domains → tambahkan `app.contoh.my.id`.
2. Di pengelola DNS (Cloudflare) buat record sesuai petunjuk Vercel,
   umumnya CNAME `app` → `cname.vercel-dns.com`, status DNS only.
3. Tunggu status domain Valid + sertifikat HTTPS terbit di Vercel.
4. Domain lama boleh tetap terpasang berdampingan selama masa pindah.

### 7.4 Supabase Site URL

Supabase project gtg → Authentication → URL Configuration:

- Site URL: `https://app.contoh.my.id`
- Redirect URLs: tambahkan `https://app.contoh.my.id/**`
  (domain lama boleh dibiarkan selama transisi).

Tanpa ini email konfirmasi/reset password mengarah ke domain lama.

### 7.5 Webhook Telegram (domain baru)

Webhook bot menunjuk satu domain. Setelah domain baru aktif, pasang ulang
webhook sekali (PowerShell di PC memakai `curl.exe`, bukan `curl`):

```powershell
curl.exe -X POST https://app.contoh.my.id/api/telegram/setup -H "x-telegram-setup-secret: KATA_RAHASIA_KAMU"
```

Jawaban benar `{"ok":true}`. Cek kesehatan:
`https://app.contoh.my.id/api/telegram/webhook` harus menampilkan
`bot_configured: true` dan `service_key_configured: true`.
Token bot dan username tidak berubah; tautan `t.me/...` di pesan WA tetap
sama, hanya alamat webhook di belakangnya yang pindah.

### 7.6 Hal lain saat pindah domain

- Tautan publik lama (invoice/RAB/tanda terima) tetap membuka domain lama;
  tautan yang dikirim setelah pindah memakai domain baru. Kirim ulang WA
  bila pelanggan perlu tautan baru.
- APK TWA menunjuk domain lama; untuk domain baru perlu APK baru dengan
  keystore yang sama + `assetlinks.json` di domain baru.
- Ping anti-pause Supabase tidak berubah (menunjuk project, bukan domain).
- Backup tidak berubah (menunjuk database, bukan domain).

---

## 8. Checklist Uji Akhir

Setelah update besar, restore, atau pindah domain:

- [ ] Login admin berhasil, Beranda menampilkan angka wajar.
- [ ] Daftar akun uji → layar Selamat Datang menunggu, tanpa menu/data.
- [ ] Admin aktifkan akun uji (peran Teknisi) → Cek Lagi → aplikasi terbuka.
- [ ] Sebagai teknisi: data admin tidak terlihat; buat invoice + produk +
      pelanggan sendiri → terlihat; Pengaturan hanya nama + kata sandi.
- [ ] Pelanggan dibagikan tampil untuk teknisi, Hanya Admin tidak tampil.
- [ ] Buat RAB → kirim WA ke diri sendiri → tautan publik terbuka tanpa
      PIN → tanda tangan dengan PIN → status Disetujui → Jadikan Invoice.
- [ ] Invoice: catat pembayaran, upload bukti, stempel LUNAS tampil,
      Print dan Unduh PDF A4 rapi 1 halaman untuk item sedikit.
- [ ] Tanda terima: ubah status tiap tahap, Update Estimasi dengan alasan,
      riwayat tampil di dokumen + tautan publik, Kabari via WA.
- [ ] Bot Telegram: ketuk tautan dari WA, masukkan PIN, ringkasan tampil;
      ubah status dokumen, notifikasi masuk.
- [ ] Saklar pendaftaran ditutup → /daftar menampilkan Pendaftaran
      Ditutup; admin tetap bisa buat pengguna dari menu Pengguna.
- [ ] Buka aplikasi dua kali di HP: buka kedua lebih instan (cache),
      data tetap segar.
- [ ] Backup terakhir terverifikasi (Bab 6) sebelum perubahan besar.

---

## 9. Catatan Keamanan

- Secret (token bot, service role key, passphrase backup, kata sandi)
  tidak pernah ditulis di chat, dokumen, atau repo. Diyan mengisinya
  sendiri di Vercel/GitHub/PC.
- `SUPABASE_SERVICE_ROLE_KEY` hanya di server, tanpa awalan `NEXT_PUBLIC_`.
- Tautan publik memakai token acak panjang; rincian bot Telegram wajib PIN;
  salah PIN 5 kali terkunci 15 menit.
- Repo backup wajib PRIVATE walau file terenkripsi.
- Data pelanggan/keuangan tidak dibuat publik; backup selalu terenkripsi.
- Kata rahasia webhook yang pernah tampil di chat harus diganti di Vercel
  lalu webhook dipasang ulang (Bab 7.5).
- Hapus pengguna wajib ketik `DELETE`; hapus pelanggan berriwayat ditolak.
