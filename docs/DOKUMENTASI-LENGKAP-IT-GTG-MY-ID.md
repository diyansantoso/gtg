# Dokumentasi Lengkap it.gtg.my.id — GTG COMPUTER

> **Untuk siapa dokumen ini:** programmer junior atau AI model murah yang
> harus membaca, memahami, dan mengerjakan sistem ini **tanpa menebak**.
> Baca dokumen ini sampai habis sebelum mengubah apa pun.
>
> Terakhir diperbarui: **31 Desember 2026** (Bab 27.24: Panel Perlu Perhatian aktif + halaman status pelanggan kode+PIN, Tahap E) (pembaruan menyeluruh sesudah
> rangkaian fitur WhatsApp, katalog, catatan pelanggan, email dokumen,
> desain email, Logo Usaha, dan tampilan tahap 1 mirip Prototype 02
> yang masih lokal belum deploy).
> Dokumen pendamping: `docs/PRD.md` (kebutuhan awal 11 Des 2026),
> `docs/DOKUMENTASI-SISTEM-GTG-COMPUTER.md` (ringkasan sistem + flowchart,
> 14 Des 2026), `docs/telegram-bot.md` (panduan pasang bot Telegram).
> Bila dokumen ini bertentangan dengan kode, **kode yang benar** — lalu
> perbarui dokumen ini.

### Cara membaca status dalam dokumen ini

Agar tidak terjadi klaim berlebihan, istilah status dipakai persis:

| Istilah | Arti |
|---|---|
| **Live** | Kode sudah dipush ke `main`, terdeploy Vercel, dan halaman/bundle live sudah diverifikasi. |
| **SQL sudah dijalankan** | Diyan menyatakan file/gabungan SQL berhasil dijalankan di Supabase project **gtg**. |
| **Env sudah dibuat** | Diyan menyatakan variabel sudah dibuat di Vercel; nilainya tidak pernah dicatat di dokumen ini. |
| **Belum terkonfirmasi** | Belum ada bukti uji nyata/screenshot/pernyataan Diyan; jangan disebut terbukti. |
| **Lokal, belum deploy** | Kode ada di salinan kerja Muse dan build pernah lulus, tetapi sengaja belum dipush/dideploy. |
| **Mockup saja** | Rancangan sudah disiapkan/dibahas, belum dibangun ke aplikasi. |

**Peringatan penting per 22 Desember 2026:** tampilan tahap 1 mirip
Prototype 02 (Shell berkelompok, Beranda kartu, tema Profil, HP)
masih lokal dan belum deploy; kemudahan **Salin Pesan
WhatsApp / Salin PIN** live 31 Desember 2026 (Bab 27.23); label
**Lewat Jatuh Tempo / Segera Jatuh Tempo / Masa Berlaku Habis** masih
mockup dan belum dibangun. Sebaliknya fitur lain yang disebut live di
Bab 24 tidak boleh lagi ditulis "belum live".

## Daftar Isi

1. [Aturan Main untuk yang Mengerjakan](#1-aturan-main-untuk-yang-mengerjakan)
2. [Tujuan dan Gambaran Sistem](#2-tujuan-dan-gambaran-sistem)
3. [URL dan Domain](#3-url-dan-domain)
4. [Stack Teknologi](#4-stack-teknologi)
5. [Arsitektur](#5-arsitektur)
6. [Struktur Folder dan File Penting](#6-struktur-folder-dan-file-penting)
7. [Environment Variables](#7-environment-variables-nama-saja-tanpa-nilai)
8. [Database: Tabel, RLS, RPC](#8-database-tabel-rls-rpc)
9. [Auth dan Peran](#9-auth-dan-peran-admin--teknisi--pelanggan)
10. [Modul Satu per Satu](#10-modul-satu-per-satu)
    - 10.8 Pelanggan, WhatsApp, Email, Catatan Umum/Rahasia
    - 10.14 Traffic dan daftar per pengunjung
11. [Alur Data Penting](#11-alur-data-penting)
12. [Aturan Bisnis, Warna, dan Label Persis](#12-aturan-bisnis-warna-dan-label-persis)
13. [Print dan Unduh Dokumen](#13-print-dan-unduh-dokumen)
14. [Tanda Tangan Elektronik + PIN](#14-tanda-tangan-elektronik--pin)
15. [Bot Chat AI dan Bot Telegram](#15-bot-chat-ai-dan-bot-telegram)
16. [Backup dan Restore](#16-backup-dan-restore)
17. [Menjalankan Lokal, Build, Typecheck](#17-menjalankan-lokal-build-typecheck)
18. [Deploy: GitHub dan Vercel](#18-deploy-github-dan-vercel)
19. [Urutan SQL](#19-urutan-sql)
20. [Cara Menambah Fitur dengan Aman](#20-cara-menambah-fitur-dengan-aman)
21. [Checklist Uji Manual](#21-checklist-uji-manual-hp--desktop--print)
22. [Troubleshooting Umum](#22-troubleshooting-umum)
23. [Batasan: Jangan Dilakukan](#23-batasan-jangan-dilakukan)
24. [Status Terverifikasi vs Belum Terkonfirmasi](#24-status-terverifikasi-vs-belum-terkonfirmasi)
    - 24.1 Matriks status fitur terbaru
    - 24.2 Riwayat perubahan penting 19–22 Desember 2026
25. [Glosarium](#25-glosarium)
26. [Template Prompt untuk AI Murah / Junior](#26-template-prompt-untuk-ai-murah--junior)

---

## 1. Aturan Main untuk yang Mengerjakan

Pemilik sistem: **Diyan Santoso**, usaha **GTG Computer** (IT Support
Canggu, Bali). Bahasa aplikasi dan dokumentasi: **Bahasa Indonesia**.

1. **Jangan menebak.** Bila label, warna, alur, atau aturan tidak ada di
   dokumen ini, baca kodenya. Bila tetap tidak jelas, tanyakan ke Diyan.
2. **Jelaskan dulu, baru kerjakan** untuk perubahan besar: analisis →
   rekomendasi → mockup/rencana dicek Diyan → Diyan setuju → kerjakan.
   Kata "jelaskan dulu/saja", "nanti saja", "biarkan dulu", "mockup dulu"
   berarti **jangan** membangun/mengirim apa pun.
3. **Secret tidak pernah** ditulis di chat, dokumen, atau repo: token bot,
   API key, service role key, passphrase backup, kata sandi. Diyan mengisi
   sendiri di Vercel/Supabase/PC. Dokumen ini hanya menyebut **nama**
   environment variable.
4. **Data pelanggan dan keuangan tidak publik.** Backup selalu private dan
   terenkripsi. Jangan membuat halaman publik berisi data asli.
5. **Kode terstruktur dan terbaca manusia** agar Diyan bisa update sendiri:
   isi/tampilan/logika dipisah, nama jelas, komentar seperlunya dalam
   Bahasa Indonesia.
6. **Rename label hanya yang disebut Diyan persis.** Jangan memendekkan
   label deskriptif yang tidak ia sebut (contoh nyata 17 Des 2026 di
   sistem laporan: tombol "Unduh Ringkasan Laporan" tidak boleh
   dipendekkan).
7. **Verifikasi dari sumber asli** sebelum menyatakan selesai: halaman
   live, database, log, repo, screenshot, perangkat asli. HTTP 200 saja
   tidak membuktikan tampilan benar.
8. **Langkah manual untuk Diyan wajib bernomor** (SQL, Vercel, DNS, token)
   dan ada cara cek sendiri. Ia berulang meminta "step step nya".
9. **Satu blok copy-paste** untuk perintah terminal. Sebut jelas mesinnya:
   VM Muse vs PC Diyan vs Vercel vs Supabase.
10. **Jangan commit/push/deploy tanpa persetujuan Diyan** pada tugas itu.

---

## 2. Tujuan dan Gambaran Sistem

GTG COMPUTER adalah aplikasi web internal GTG Computer untuk mengelola
pekerjaan harian satu usaha jasa IT (instal ulang Windows, servis
laptop/PC/printer, CCTV, jaringan, home service Denpasar–Badung/Canggu):

- catatan pekerjaan harian dan jadwal kunjungan,
- dokumen pelanggan: **RAB** (penawaran), **Invoice**, **Tanda Terima**
  barang — masing-masing punya tautan publik, kirim WhatsApp, tanda
  tangan elektronik + PIN, Print/Unduh A4,
- katalog **Produk** (dengan stok) dan **Jasa**,
- data **Pelanggan** (nama orang + nama perusahaan/tempat),
- **Laporan** pendapatan/piutang, **Pengguna** (admin/teknisi),
  **Pengaturan** usaha/kop surat/cap/logo/pembayaran,
- **Bot AI** chat untuk website gtg.my.id (aturan/menu + AI untuk
  pertanyaan bebas) dengan pengaturan persona/FAQ,
- **Bot Telegram** pelanggan untuk cek status dokumen dengan PIN,
- dashboard **Traffic** gtg.my.id — *live 20 Desember 2026,
  lihat Bab 10.14*,
- template WhatsApp formal dengan salam waktu WITA dan sapaan
  pelanggan dari master admin (seed **Bapak/Ibu/Kak/Bapak/Ibu**),
- master **Sapaan Pelanggan**, **Kategori & Satuan** Produk dan Jasa
  yang dikelola admin,
- **Catatan Umum** dan **Catatan Rahasia** per pelanggan yang
  tersimpan terenkripsi di database,
- kirim RAB/Invoice/Tanda Terima via **email it@gtg.my.id** dengan
  desain HTML GTG, logo inline, tautan dokumen, dan PIN terpisah,
- **Logo Usaha** yang dapat diganti admin di Pengaturan dan dipakai
  aplikasi, kop dokumen, serta email.

Masalah yang diselesaikan (dari PRD): catatan pekerjaan tidak terpusat,
invoice manual tidak konsisten, berbagi invoice terbatas, status
pembayaran sulit dipantau, rekap pendapatan manual.

Sistem terkait yang **bukan** bagian repo ini:

| Sistem | Keterangan |
|---|---|
| `gtg.my.id` | Website publik GTG Computer (WordPress lokal diekspor statis). Widget bot chat-nya memuat script dari it.gtg.my.id. |
| `laporan.gtg.my.id` | Laporan pengecekan CCTV untuk owner. Repo terpisah `diyansantoso/laporan-gtg`, database Supabase yang sama (tabel `laporan_*`). |
| `en.gtg.my.id` | English Mastery, project Supabase terpisah. |
| APK GTG COMPUTER | Pembungkus TWA situs ini, package `my.id.gtg.computer`. Keystore wajib dipertahankan untuk update. |

---

## 3. URL dan Domain

| Alamat | Isi |
|---|---|
| `https://it.gtg.my.id` | Aplikasi utama (login). |
| `https://it.gtg.my.id/login` | Halaman login. |
| `https://it.gtg.my.id/daftar` | Pendaftaran akun baru (bisa ditutup saklar admin). |
| `https://it.gtg.my.id/invoice/<token>` | Invoice publik pelanggan (tanpa login). |
| `https://it.gtg.my.id/rab/<token>` | RAB publik pelanggan. |
| `https://it.gtg.my.id/tanda-terima/<token>` | Tanda terima publik pelanggan. |
| `https://it.gtg.my.id/bot-ai` | Pengaturan Bot AI (admin). |
| `https://it.gtg.my.id/api/bot/chat` | API bot chat website (dipakai widget gtg.my.id). |
| `https://it.gtg.my.id/api/telegram/webhook` | Webhook bot Telegram; dibuka di browser menampilkan status kesehatan bot. |
| `https://it.gtg.my.id/gtg-bot-widget.js` | Script widget chat yang dipasang di gtg.my.id. |
| `https://it.gtg.my.id/traffic` | Dashboard traffic gtg.my.id, khusus admin. |
| `https://it.gtg.my.id/pengaturan` | Pengaturan usaha, pembayaran, kop, cap, Logo Usaha, saklar pendaftaran. |

Catatan:

- Rute lama `/nota/...` redirect ke `/invoice/...` (label lama "Nota"
  diganti "Invoice" 11 Des 2026). Uji token lama belum dilaporkan.
- Halaman publik dokumen berjudul bersih nama dokumen
  ("GTG COMPUTER — Invoice/RAB/Tanda Terima") dan `noindex`.
- Token publik adalah acak panjang, bukan nomor urut; daftar dokumen
  tidak bisa ditelusuri publik.

---

## 4. Stack Teknologi

Dari `package.json` (nama paket `gtg-kerja`, private):

| Bagian | Teknologi |
|---|---|
| Framework | Next.js 14.2 (App Router) |
| UI | React 18.3, Tailwind CSS 3.4, ikon `lucide-react` |
| Bahasa | TypeScript 5.6 (strict) |
| Database/Auth/Storage | Supabase (`@supabase/supabase-js` 2.x): PostgreSQL + RLS, Auth email/password, Storage bucket bukti pembayaran |
| Hosting | Vercel (deploy otomatis tiap push ke branch `main`) |
| Repo | GitHub `diyansantoso/gtg`, branch `main`; push memakai akun GitHub `gtgcomputer` |
| PWA | Manifest + service worker berversi mengikuti commit deploy |
| Email dokumen | Nodemailer di API route server; SMTP Gmail App Password atau SMTP penyedia domain; HTML email-safe + versi teks |
| Enkripsi catatan | AES-256-GCM di server; ciphertext saja di database |

Script npm yang ada: `dev`, `build`, `start`, `typecheck`
(`tsc --noEmit`). Tidak ada test otomatis; pengujian manual
(Bab 21).

Supabase project: **gtg**, ref `ludqzgdydzjdawhwghqr`
(URL `https://ludqzgdydzjdawhwghqr.supabase.co`). Project ini dipakai
bersama laporan.gtg.my.id (tabel `laporan_*`). Jangan tertukar dengan
project panel admin lama ref `wrasowhlqbyjcylfcqvo`.

---

## 5. Arsitektur

```text
Admin/Teknisi ──login──> Next.js di Vercel (it.gtg.my.id)
                            │  halaman app/ + komponen components/
                            │  state global lib/store.tsx
                            ├──> Supabase Auth (email/password)
                            ├──> Supabase PostgreSQL + RLS (data usaha)
                            └──> Supabase Storage (bukti pembayaran)
Pelanggan ──tautan token──> Halaman publik /invoice|rab|tanda-terima/<token>
                            └──> RPC get_public_* (PIN tidak ikut terkirim)
Pelanggan ──WhatsApp──────> menerima tautan + PIN dari aplikasi
Pengunjung gtg.my.id ─────> widget gtg-bot-widget.js
                            └──> POST /api/bot/chat (aturan/menu + AI)
Pelanggan ──Telegram──────> webhook /api/telegram/webhook
                            └──> baca ringkasan dokumen (wajib PIN)
Admin/Teknisi ──email─────> POST /api/admin/send-document-email
                            └──> SMTP server ──> email pelanggan
Admin ──catatan───────────> API catatan server ──> ciphertext Supabase
Pengunjung gtg.my.id ─────> tracker widget ──> /api/traffic/collect
```

Prinsip arsitektur yang wajib dijaga:

1. **Penegakan akses berlapis.** Penyaringan di aplikasi (menu, daftar,
   detail, pencarian, laporan) **dan** RLS di database. Menyembunyikan
   menu saja tidak cukup; API langsung pun harus ditolak database.
2. **Fail-closed.** Akun yang belum disetujui admin tidak melihat menu
   dan data apa pun, hanya layar Selamat Datang.
3. **Aman sebelum SQL fitur dijalankan.** Fitur baru dirancang tetap
   jalan (atau menampilkan pesan jelas meminta SQL) sebelum SQL-nya
   dijalankan Diyan, karena langkah SQL adalah manual oleh Diyan.
   Contoh: kolom `company_name` opsional di tipe `Client`; `undefined`
   berarti SQL belum jalan.
4. **Server memegang secret.** Service role key, token Telegram, API key
   AI hanya dibaca di API route server (`app/api/**`, `lib/telegram/`,
   `lib/bot/` sisi server), tidak pernah di browser.
5. **Mode demo.** Tanpa env Supabase, aplikasi berjalan dengan data
   contoh di `localStorage` browser (`lib/demo.ts`), mengikuti batas
   peran yang sama. Berguna untuk mencoba tanpa database.
6. **Email dan catatan hanya lewat server.** Browser tidak memegang
   password SMTP, kunci enkripsi catatan, atau service role key.
   Isi email disusun server dari database agar total, tautan, PIN,
   dan hak akses tidak bisa dimanipulasi dari browser.
7. **Cache PWA hati-hati.** Shell + aset statis cache-first, navigasi
   network-first; tidak pernah di-cache: API Supabase, `/api/`, tautan
   publik token. Data terakhir disimpan terikat userId, PIN dan tanda
   tangan dibuang sebelum cache, kedaluwarsa 7 hari, dihapus saat keluar.

---

## 6. Struktur Folder dan File Penting

```text
app/                  Halaman (App Router) per menu + API route
  page.tsx            Beranda
  pekerjaan/ jadwal/  Operasional
  rab/ invoice/ tanda-terima/
                      Daftar, baru/, detail/[id]/, edit/[id]/,
                      dan [token]/ = halaman publik pelanggan
  produk-jasa/ pelanggan/  Katalog satu halaman tab Semua/Produk/Jasa
                      (produk/ jasa/ = rute lama, redirect ke tab terkait;
                      + pelanggan/[id], produk/[id] detail produk)
  laporan/ pengguna/ pengaturan/ bot-ai/ traffic/
  login/ daftar/
  api/register/       Pendaftaran (cek saklar)
  api/admin/users/    Kelola pengguna (server, service role)
  api/admin/client-secret/       Catatan Rahasia khusus admin
  api/client-general-note/       Catatan Umum terenkripsi
  api/admin/send-document-email/ Kirim + riwayat email dokumen
  api/bot/chat/       Bot chat website; api/bot/ai-test/ uji model AI
  api/telegram/       webhook/, notify/, setup/
  api/traffic/        Dashboard traffic live (Bab 10.14)
  sw.js/route.ts      Service worker berversi commit
  globals.css         Gaya global + CSS print dokumen (penting, Bab 13)
components/
  Shell.tsx           Kerangka Prototype 02: sidebar berkelompok,
                      header Ctrl K/Buat Baru/profil, drawer + menu bawah HP
  ThemePreference.tsx Profil akun + Preferensi tampilan (font/mode/palet)
  WelcomeGate.tsx     Layar akun menunggu/nonaktif
  AuthShell.tsx       Kerangka login/daftar
  InvoiceEditor.tsx / InvoicePreview.tsx
  RabEditor.tsx / RabPreview.tsx
  ReceiptEditor.tsx / ReceiptPreview.tsx / ReceiptStatusFlow.tsx /
  ReceiptEstimateUpdate.tsx
  DocumentPreviewPane.tsx  Kolom pratinjau dokumen sticky desktop
                      (scroll internal; HP mengalir di bawah form)
  DocumentItemOrder.tsx    Pegangan seret + panah urutan item dokumen
  ClientPicker.tsx    Pemilih pelanggan + tambah cepat di form dokumen
  ClientSharingField.tsx  Pilihan berbagi pelanggan ke teknisi
  ProductForm.tsx ServiceForm.tsx ScheduleForm.tsx
  SignPad.tsx SignInfo.tsx   Tanda tangan elektronik
  Stamp.tsx           Cap stempel dokumen
  PaymentProof.tsx    Lampiran bukti pembayaran
  BotSettings.tsx     Pengaturan Bot AI
  CatalogPage.tsx     Katalog Produk & Jasa satu tab (label jenis,
                      filter kategori/status/stok, kartu/daftar/tabel)
  CatalogMasterManager.tsx  Kelola Kategori & Satuan Produk/Jasa
  ClientSalutationMasterManager.tsx  Kelola Sapaan pelanggan (admin)
  ClientSalutationField.tsx  Dropdown sapaan master + nilai lama
  ClientGeneralNoteCard.tsx / ClientSecretNoteCard.tsx
  SendDocumentEmail.tsx     Tombol/modal/riwayat Kirim via Email
  WaCopyButtons.tsx         Salin Pesan WhatsApp + Salin PIN (live, Bab 27.23)
  PerluPerhatianPanel.tsx   Panel Perlu Perhatian Beranda/Pekerjaan (Bab 27.24)
  StatusPelangganShare.tsx  Salin Kode + PIN Status di kartu Bagikan (Bab 27.24)
  OwnAccountSettings.tsx  Nama user + ganti kata sandi sendiri
  ViewMode.tsx        Pilihan Kartu/Daftar/Tabel per menu
  charts.tsx ui.tsx Brand.tsx ThemeToggle.tsx ServiceWorker.tsx
lib/
  store.tsx           State global + semua mutasi + penjaga peran
                      (file terbesar; baca sebelum mengubah data)
  types.ts            Semua tipe + label status + konstanta pilihan
  supabase.ts         Klien Supabase browser (anon key)
  demo.ts             Data contoh mode demo
  cache.ts            Cache data terakhir per user
  imageCompression.ts Kompres foto di browser sebelum upload
  receipt-flow.ts     Aturan alur status tanda terima
  registration.ts / registration-server.ts  Saklar pendaftaran
  client.ts           Helper nama pelanggan + perusahaan/tempat
  telegram-link.ts    Tautan bot Telegram untuk pesan WA
  whatsapp-template.ts Template WA salam waktu + sapaan pelanggan
  email-template.ts   Subjek + teks + HTML email dokumen
  email-logo.ts       Logo GTG bawaan PNG base64 untuk CID email
  logo.ts             Validasi/raster logo Pengaturan untuk email
  theme.ts            Preferensi tema personal per akun (localStorage)
  bot/                engine.ts (aturan/menu), ai.ts (model AI),
                      config.ts (persona/FAQ), store.ts (booking/status),
                      notify-owner.ts (notifikasi Telegram ke owner)
  telegram/           config, api, handler, documents, sessions, notify
public/
  gtg-bot-widget.js   Widget chat untuk gtg.my.id
  manifest.webmanifest, icon.svg, bot-demo.html
supabase/             SQL per fitur (Bab 19)
docs/                 PRD, dokumentasi sistem, panduan bot, dokumen ini
```

Menu aplikasi (`components/Shell.tsx`, berkelompok ala Prototype 02,
tahap visual 1 live 22 Desember 2026, commit `04657a8`):

- **Beranda** `/` di atas kelompok.
- **Operasional:** Pekerjaan `/pekerjaan`, Jadwal `/jadwal`,
  Pelanggan `/pelanggan`.
- **Transaksi:** Tanda Terima `/tanda-terima`, RAB `/rab`,
  Invoice `/invoice`, Pembayaran **KONSEP / BELUM AKTIF** (admin saja,
  dialog penjelasan, tidak mencatat data nyata).
- **Inventaris:** Produk & Jasa `/produk-jasa` (satu menu, tab
  Semua/Produk/Jasa; rute lama `/produk` dan `/jasa` redirect ke
  tab terkait), Persediaan `/persediaan` (admin saja, aktif sejak
  30 Desember 2026).
- **Keuangan:** Laporan `/laporan`, Traffic `/traffic` (admin).
- **Sistem:** Pengguna `/pengguna` (admin), Bot AI `/bot-ai` (admin),
  Pengaturan `/pengaturan`, Audit & Backup **KONSEP / BELUM AKTIF**
  (admin saja).
- Grup Operasional/Transaksi/Inventaris/Keuangan/Sistem bisa
  dibuka-tutup dengan klik judul grup (panah berputar, animasi halus,
  target 48px, `aria-expanded`), desktop dan drawer HP sama; grup
  berisi halaman aktif otomatis terbuka, pilihan tertutup tersimpan di
  localStorage browser, sidebar ciut tetap ikon saja. Rute dan izin
  tidak berubah. (Lokal, belum deploy.)
- Header: judul halaman, pencarian **Ctrl K** (pelanggan, invoice,
  RAB, tanda terima, pekerjaan, jadwal, produk, jasa dari data yang
  sudah termuat dan tersaring peran), **Buat Baru** ke form existing,
  tombol gelap/terang, menu profil.
- HP: hamburger + drawer berkelompok sebagai navigasi utama,
  ditambah menu bawah Admin Beranda/Pekerjaan/Jadwal/Transaksi
  (hub Tanda Terima/RAB/Invoice/Pembayaran konsep) dan Teknisi
  Beranda/Pekerjaan/Jadwal tanpa Transaksi; safe-area dipertahankan.
  Menu bawah adalah pengecualian yang diminta Diyan untuk aplikasi
  ini; aturan umum proyek Diyan adalah hamburger+drawer.
- Lebar konten: header dan `main` Shell memakai
  `max-w-[1600px]` dengan padding responsif (`px-3` HP, `sm:px-6`,
  `md:px-8`, `xl:px-10`), sehingga halaman aplikasi desktop mengisi
  area kerja sesudah sidebar dan tidak lagi sempit di tengah seperti
  batas lama `max-w-6xl`. Kartu Pengaturan dua kolom di desktop dan
  satu kolom di HP. Batas ini hanya kerangka aplikasi login; tautan
  publik dokumen dan aturan Print/Unduh tidak berubah.

---

## 7. Environment Variables (nama saja, TANPA nilai)

Diisi Diyan sendiri: lokal di `.env.local` (salin dari `.env.example`),
produksi di Vercel → Settings → Environment Variables. Sesudah mengubah
env var di Vercel wajib **Redeploy** agar terbaca.

| Nama | Sifat | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | publik | URL project Supabase gtg. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publik | Anon key; aman di browser karena RLS menjaga data. |
| `SUPABASE_SERVICE_ROLE_KEY` | **RAHASIA server** | Bypass RLS; hanya API route server. Jangan diberi awalan `NEXT_PUBLIC_`. |
| `TELEGRAM_BOT_TOKEN` | **RAHASIA** | Token bot Telegram pelanggan dari @BotFather. |
| `TELEGRAM_WEBHOOK_SECRET` | **RAHASIA** | Kata rahasia webhook; pernah tampil di chat, **perlu diganti** lalu webhook dipasang ulang (belum terkonfirmasi). |
| `TELEGRAM_OWNER_CHAT_ID` | server | Chat ID Telegram Diyan untuk notifikasi booking bot chat. |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | publik | Username bot tanpa `@`; memunculkan baris tautan Telegram di pesan WA. |
| `NEXT_PUBLIC_APP_URL` | publik | URL aplikasi untuk tautan (opsional). |
| `BOT_AI_BASE_URL` | server | Base URL penyedia AI OpenAI-compatible untuk Bot AI. Harus HTTPS publik; Vercel tidak bisa menjangkau localhost PC/VM. |
| `BOT_AI_API_KEY` | **RAHASIA** | Kunci API model AI bot. |
| `BOT_AI_MODEL` | server | Nama model persis. Nilai yang terbukti: `openrouter/free` (tanpa titik dua; `openrouter:/free` pernah menyebabkan bot diam). |
| `BOT_ALLOWED_ORIGINS` | server | Origin yang boleh memanggil API bot chat (gtg.my.id). |
| `TRAFFIC_HASH_SALT` | **RAHASIA** | Garam hash id pengunjung dashboard traffic. |
| `CLIENT_SECRET_NOTES_KEY` | **RAHASIA server** | Kunci enkripsi Catatan Rahasia + Catatan Umum pelanggan. |
| `SMTP_HOST` | server | Host SMTP kirim email dokumen, mis. `smtp.gmail.com` atau SMTP penyedia email domain. |
| `SMTP_PORT` | server | Port SMTP, bawaan 465 (SSL); 587 untuk STARTTLS. |
| `SMTP_USER` | server | Username SMTP (akun Gmail pemilik / mailbox domain). |
| `SMTP_PASSWORD` | **RAHASIA server** | App Password Gmail atau password SMTP domain. Diisi pemilik sendiri di Vercel, jangan lewat chat. |
| `EMAIL_FROM` | server | Pengirim yang tampil, `it@gtg.my.id`. |

Status aktivasi per 22 Desember 2026: `CLIENT_SECRET_NOTES_KEY`
**sudah dibuat Diyan** (nilai tidak dicatat; kehilangan/mengganti kunci
membuat catatan terenkripsi lama tidak bisa dibuka). Env
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, dan
`EMAIL_FROM` **belum terkonfirmasi** sudah lengkap di Vercel, jadi
jangan menyatakan pengiriman email produksi terbukti hanya karena
tombol dan desainnya live. Sesudah env diisi wajib redeploy dan uji
kirim ke email Diyan sendiri.

Tanpa `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`
aplikasi masuk **mode demo**. Tanpa env Telegram bot nonaktif rapi.
Tanpa env `BOT_AI_*` bot chat tetap jalan aturan/menu dan pertanyaan
bebas diarahkan ke WhatsApp.

---

## 8. Database: Tabel, RLS, RPC

### 8.1 Tabel utama

| Tabel | Isi |
|---|---|
| `profiles` | Pengguna aplikasi: email, nama, `role` admin/teknisi, `approval_status` menunggu/aktif/nonaktif, `is_active`. |
| `client_secret_notes` | Catatan Rahasia per pelanggan (username/password): hanya ciphertext AES-256-GCM + iv + auth_tag, RLS tanpa policy, hanya API server admin. |
| `client_general_notes` | Catatan Umum per pelanggan: hanya ciphertext AES-256-GCM + iv + auth_tag, RLS tanpa policy, hanya API server sesudah verifikasi sesi + hak akses pelanggan. |
| `clients` | Pelanggan: `name` (nama orang), `company_name` (perusahaan/tempat, opsional), whatsapp, `salutation` (teks sapaan master admin, seed Bapak/Ibu/Kak/Bapak/Ibu), `email` (opsional, tujuan kirim dokumen), address, notes lama, `is_active`, `created_by`, `shared_with_technicians`. |
| `client_salutations` | Master sapaan pelanggan: name unik case-insensitive, sort_order, is_active, created_by. Baca akun aktif, kelola hanya admin (SQL `pelanggan-sapaan-master.sql`). |
| `document_email_sends` | Riwayat kirim email dokumen: kind invoice/rab/receipt, document_id, to_email, subject, status terkirim/gagal, error, sent_by. RLS tanpa policy, hanya API server (SQL `pelanggan-email.sql`). |
| `products` | Produk: sku, category, sell_price, cost_price, unit, track_stock, stock, min_stock, description, warranty, `created_by`. |
| `product_categories`, `product_units` | Master kategori & satuan produk: name unik case-insensitive, sort_order, is_active, created_by. Baca akun aktif, kelola hanya admin (SQL `produk-kategori-satuan.sql`). |
| `service_categories`, `service_units` | Master kategori & satuan jasa: struktur dan aturan sama dengan master produk. Baca akun aktif, kelola hanya admin (SQL `jasa-kategori-satuan.sql`). |
| `services` | Jasa: name, price, description, warranty, category, unit, sort_order, `created_by`. |
| `work_records` | Catatan pekerjaan: work_date, client_id, job_type, description, device, status, service_fee, parts_cost, total, payment_method, started_at, completed_at, `created_by`. |
| `schedules` | Jadwal kunjungan/pekerjaan, status terjadwal/selesai/batal, `created_by`. |
| `invoices` | Invoice: no, client_id, work_record_id, issue_date, due_date, discount, status, share_token, share_enabled, kolom tanda tangan + PIN, `created_by`. |
| `invoice_items` | Item invoice: description, detail, warranty, qty, unit (satuan, bawaan `unit`, SQL `invoice-item-satuan.sql`), unit_price, subtotal, product_id. Nama+harga+satuan tersimpan sebagai teks agar hapus produk/jasa tidak merusak invoice lama. |
| `payments` | Pembayaran invoice (DP/pelunasan), proof_path/proof_name bukti di Storage. |
| `rabs` / `rab_items` | RAB dan itemnya (kelompok perangkat/jasa/lain, garansi per item, kolom tanda tangan + PIN). |
| `receipts` | Tanda terima: barang, accessories, condition, complaint, purpose, estimated_done, photo_data, status, status_history (jsonb), estimate_history (jsonb), kolom tanda tangan + PIN. |
| `app_settings` | Pengaturan key-value teks: profil usaha, kop surat, cap, `logo_image`, pembayaran (`bank_name`, `bank_account`, `bank_holder`, cadangan lama `bank_info`), saklar pendaftaran, konfigurasi bot (`bot_config`). |
| `registration_allowances` | Izin pendaftaran terkait saklar. |
| `bot_conversations`, `bot_messages`, `bot_bookings` | Bot chat website: percakapan, pesan, booking masuk. |
| `telegram_bot_sessions`, `telegram_bot_pending` | Sesi terverifikasi + PIN pending bot Telegram. |
| `traffic_events` | Dashboard traffic — **live 20 Desember 2026** (Bab 10.14): event, hash visitor/session, path tanpa query, referrer host, device, browser, OS, IP admin-only, negara/kota kasar, ukuran layar, waktu; retensi 90 hari. |

Storage: bucket bukti pembayaran (`payment-proofs` di `lib/store.tsx`),
foto/PDF maks 5 MB, hanya pengguna login; foto dikompres di browser
sebelum upload. Foto barang tanda terima disimpan terkompres.

### 8.2 RLS (Row Level Security) — pola yang wajib dipertahankan

- Semua tabel usaha RLS aktif. Anon tidak bisa membaca tabel langsung
  (terbukti: query anon ke `clients` ditolak 401 permission denied).
- Fungsi bantu: `is_approved()` (akun aktif disetujui), `is_admin()`,
  `own_data(created_by)` (admin semua; teknisi hanya buatannya).
- Policy pelanggan terpisah baca/tambah/ubah/hapus karena aturan berbagi:
  teknisi membaca buatannya + yang `shared_with_technicians`, tidak bisa
  mengubah pelanggan admin; nama pelanggan pada dokumen buatan teknisi
  tetap terbaca (`client_on_own_document`).
- Bukti pembayaran: policy select/insert/update/delete mengikuti
  kepemilikan invoice (`can_access_payment_proof`).
- `app_settings`: baca untuk pengguna disetujui, ubah hanya admin
  (kecuali nama user sendiri lewat RPC `update_own_profile_name`).
- Tabel bot dan traffic: RLS aktif tanpa policy publik; hanya server
  (service role) yang membaca/menulis.
- `client_secret_notes`, `client_general_notes`, dan
  `document_email_sends`: RLS aktif **tanpa policy** dan akses browser
  langsung dicabut; hanya API server sesudah verifikasi sesi, peran,
  dan hak atas pelanggan/dokumen.
- Master kategori/satuan: akun aktif boleh membaca untuk form;
  tambah/edit/hapus/urutan/aktif-nonaktif hanya admin.
- Logo Pengaturan disimpan di `app_settings.logo_image`; baca mengikuti
  pengaturan, ubah hanya admin.

### 8.3 RPC penting

| RPC | Guna |
|---|---|
| `get_public_invoice(token)` | Isi invoice publik + pengaturan kop; PIN tidak ikut. |
| `get_public_rab(token)` | Sama untuk RAB. |
| `get_public_receipt(token)` | Sama untuk tanda terima. |
| `verify_sign_pin(...)` | Cek PIN sebelum tanda tangan; 5 salah = kunci 15 menit. |
| `sign_document(...)` | Simpan tanda tangan; membekukan nama + perusahaan/tempat penandatangan. |
| `_sign_attempt(...)` | Penghitung percobaan PIN internal. |
| `is_admin()`, `is_approved()`, `own_data(...)` | Penjaga RLS. |
| `update_own_profile_name(...)` | Teknisi mengganti nama user sendiri. |
| `enforce_registration_open()` | Menolak pendaftaran saat saklar ditutup. |
| `handle_new_user()` (trigger) | Profil baru otomatis berstatus menunggu. |
| Trigger stok produk | Stok berkurang saat invoice terbit, kembali saat batal/hapus. |
| `set_updated_at()` (trigger) | `updated_at` otomatis. |
| `traffic_dashboard()` | Ringkasan traffic + daftar per pengunjung/sesi untuk admin. |
| `traffic_range(p_days)` | Ringkasan rentang 7/30/90/365 hari atau sepanjang masa (null) dari agregat harian tanpa IP/hash. |
| `traffic_rollup_recent()` / `traffic_backfill_daily()` | Menyegarkan agregat harian traffic (3 hari terakhir / backfill hari lama). |
| `traffic_cleanup_old()` | Menghapus event traffic lebih tua dari 90 hari. |

Peringatan RPC publik: beberapa file SQL lama sama-sama
`create or replace` RPC `get_public_*` dan `sign_document`. Versi
terbaru yang benar ada di `supabase/pelanggan-perusahaan-tempat.sql`
(sudah dijalankan Diyan 19 Des 2026). **Menjalankan ulang SQL dokumen
lama sesudahnya akan menimpa RPC ke versi lama dan merusak fitur
perusahaan/tempat.** Lihat Bab 19.

---

### 8.4 Keamanan data dan secret

1. **Secret hanya di server/Vercel.** Service role key, token Telegram,
   API key AI, password/App Password SMTP, dan
   `CLIENT_SECRET_NOTES_KEY` tidak boleh masuk browser, repo, chat,
   log, screenshot, atau dokumen ini.
2. **Catatan pelanggan terenkripsi.** Database hanya menyimpan
   ciphertext AES-256-GCM, IV acak, dan auth tag. AAD mengikat
   ciphertext ke pelanggan/jenis catatan. Plaintext hanya muncul
   sesudah API server memverifikasi sesi dan hak akses.
3. **Catatan Rahasia lebih ketat.** Hanya admin; edit/hapus catatan
   tersimpan wajib reauth password admin. Hapus juga wajib ketik
   `HAPUS`. Salah reauth berulang diberi jeda. Sesudah simpan, kartu
   terkunci dan plaintext dibersihkan dari layar.
4. **PIN dokumen bukan password akun.** PIN hanya untuk tanda tangan
   dan rincian bot Telegram. PIN tidak tampil di halaman publik,
   tidak masuk cache, dan hanya dikirim ke WhatsApp/email tujuan yang
   dipilih pengguna berhak.
5. **Email disusun server.** Browser hanya mengirim jenis/id dokumen
   dan alamat tujuan; server membaca dokumen dari database, memeriksa
   hak akses dan tautan aktif, menyusun isi, lalu mengirim SMTP.
6. **Traffic minim data.** Tanpa nama, nomor WhatsApp, query string,
   User-Agent mentah, atau cookie pihak ketiga. IP hanya ringkasan
   admin dan retensi 90 hari.
7. **Logo unggahan divalidasi.** Ukuran/tipe dibatasi, SVG berbahaya
   ditolak, hasil disimpan raster PNG; email memvalidasi ulang data
   URL dan magic bytes sebelum melampirkan logo inline.
8. **Rate limit bukan jaminan mutlak.** Pembatas email/reauth di memori
   proses serverless adalah rem penyalahgunaan; tiap instance dapat
   menghitung sendiri. Jangan menggambarkannya sebagai kunci absolut.

## 9. Auth dan Peran (Admin / Teknisi / Pelanggan)

### 9.1 Pendaftaran dan persetujuan

1. Orang mendaftar di `/daftar` (email + password) bila saklar
   pendaftaran di Pengaturan terbuka. Saklar ditutup: halaman
   "Pendaftaran Ditutup", server menolak akun baru, login lama tidak
   terpengaruh, admin tetap bisa menambah pengguna dari menu Pengguna.
2. Akun baru berstatus **menunggu**: hanya layar Selamat Datang
   ("SELAMAT DATANG DI GTG COMPUTER", teks "Sistem internal Team GTG
   COMPUTER untuk catatan pekerjaan, RAB, tanda terima, dan invoice
   digital"), tanpa menu, tanpa data. RLS menegakkan ini di database.
3. Admin membuka menu **Pengguna** (menunggu tampil paling atas +
   badge), lalu Aktifkan dengan peran Admin/Teknisi, atau
   Nonaktifkan/Hapus. Hapus pengguna wajib ketik `DELETE`; admin tidak
   bisa menghapus akun sendiri; data usaha lama tetap utuh.
4. Akun yang dibuat admin dari menu Pengguna langsung aktif.
5. Reset kata sandi pengguna oleh admin; teknisi mengganti kata sandi
   sendiri wajib kata sandi lama.

Pengaturan Supabase terkait: Authentication → URL Configuration Site
URL `https://it.gtg.my.id`, Redirect URLs `https://it.gtg.my.id/**`
(status pemasangan terakhir belum terkonfirmasi ulang); template email
konfirmasi berbahasa GTG COMPUTER.

### 9.2 Batas peran

| Kemampuan | Admin | Teknisi |
|---|---|---|
| Pekerjaan, jadwal | Semua | Hanya buatannya (`created_by` = dirinya) |
| Invoice, RAB, tanda terima (+item, pembayaran, bukti) | Semua | Buat bisa; hanya lihat/edit buatannya |
| Produk, jasa | Semua | Hanya buatannya |
| Master kategori & satuan produk | Tambah/edit/hapus/urutan/aktif-nonaktif | Hanya baca untuk form produk |
| Master kategori & satuan jasa | Tambah/edit/hapus/urutan/aktif-nonaktif | Hanya baca untuk form jasa |
| Pelanggan | Semua | Buatannya + yang dibagikan admin |
| Laporan, Beranda | Penuh | Hanya dari data buatannya |
| Menu Pengguna, Bot AI, Traffic | Ya | Tidak tampil |
| Catatan Rahasia pelanggan | Ya, dengan reauth untuk edit/hapus | Tidak tampil; API menolak |
| Catatan Umum pelanggan | Baca/edit semua | Baca pelanggan berhak; edit hanya pelanggan buatannya |
| Kirim dokumen via email | Semua dokumen | Hanya dokumen buatannya |
| Logo Usaha | Unggah/simpan/hapus | Tidak tampil |
| Pengaturan usaha/kop/cap/logo/pembayaran/saklar | Ya | Tidak tampil |
| Pengaturan nama user + kata sandi sendiri | Ya | Ya (versi terbatas) |
| Hapus pelanggan | Ya, bila tanpa riwayat | Hanya buatannya tanpa riwayat |

- Data lama tanpa `created_by` hanya terlihat admin.
- Belum ada kolom penugasan (`assigned_to`): pekerjaan/jadwal buatan
  admin tidak terlihat teknisi. Itu fitur tambahan bila diminta.
- Berbagi pelanggan: tiap pelanggan **Dibagikan ke Semua Teknisi**
  (bawaan, termasuk pelanggan lama) atau **Hanya Admin**, dengan
  lencana status; pelanggan baru ada pilihan + konfirmasi saat simpan;
  admin bisa ubah massal (centang banyak). Teknisi tidak bisa mengubah
  status berbagi pelanggan admin; pelanggan buatannya bisa ia atur.

### 9.3 Pelanggan (tanpa akun)

Pelanggan tidak login. Aksesnya hanya: tautan publik dokumen bertoken
(lihat tanpa PIN, tanda tangan wajib PIN), pesan WhatsApp dari
aplikasi, bot Telegram (rincian wajib PIN), dan bot chat di gtg.my.id.

---

## 10. Modul Satu per Satu

### 10.1 Beranda (`app/page.tsx`)
Tampilan tahap 1 mirip Prototype 02 (live 22 Desember 2026): judul
Beranda + tanggal WITA, pemilih periode Hari ini/Minggu ini/Bulan
ini/Tahun ini (admin), empat kartu dua kolom di HP, Agenda hari ini,
Perlu tindak lanjut, dan Aktivitas terbaru (admin). Kartu Admin
berlabel jujur terhadap sumber data existing: **Nilai Invoice**
(total invoice terbit periode itu, batal dikecualikan),
**Pembayaran Masuk** (pembayaran periode itu), **Piutang** (sisa
invoice belum lunas/DP saat ini), **Pekerjaan Aktif**
(menunggu/proses saat ini). Di bawah kartu KPI ada kartu
**Keuntungan Nyata bulan ini** (admin saja, sejak 30 Desember 2026):
uang masuk bulan ini, keuntungan produk, keuntungan jasa, total
keuntungan nyata (hitungan sama panel Laporan, diskon dikurangi),
peringatan item produk modal belum diisi atau SQL modal belum jalan,
dan tautan Lihat Laporan. Label Penjualan bersih/Kas diterima
bersih prototype TIDAK dipakai sebelum definisi retur/refund/diskon/
pajak/kelebihan disepakati. Perlu tindak lanjut hanya kategori
berdata nyata: invoice lewat jatuh tempo, RAB menunggu persetujuan
(status terkirim), jadwal terlewat, stok rendah. Teknisi tidak
melihat KPI keuangan, periode, maupun Aktivitas terbaru; kartunya
Pekerjaan Aktif, Agenda Hari Ini, Pekerjaan Hari Ini, Jadwal 7 Hari,
dan tindak lanjutnya operasional saja. Angka mengikuti batas peran
dan data tersaring `scopeOwnData`.

### 10.2 Pekerjaan (`app/pekerjaan`)
Catatan pekerjaan harian: tanggal, pelanggan, jenis pekerjaan
(Instal Ulang, Servis Laptop/PC, Servis Printer, CCTV, Jaringan, Home
Service, Lainnya), deskripsi, perangkat, status
**Menunggu → Proses → Selesai** (plus **Batal**, bisa dipulihkan dari
Edit). Harga tidak dimasukkan di kartu: harga berasal dari katalog
Produk & Jasa lewat RAB/Invoice terhubung (Bab 27.12); biaya manual
lama hanya riwayat. Papan proses kolom Menunggu (kuning) / Proses (biru) /
Selesai (hijau) dengan hitungan + total rupiah per kolom, drag
antar-kolom di desktop, tab per status di HP. Model tampilan bisa
diganti Papan/Daftar ringkas/Tabel/Kartu besar, tersimpan per menu;
Papan juga punya pilihan Kartu/Ringkas per kolom. `started_at`/
`completed_at` tercatat otomatis. Dari pekerjaan selesai bisa langsung
Buat Invoice. Form HP full-screen, input 16px, tombol Simpan sticky,
kolom terakhir aman dari bar Simpan.

### 10.3 Jadwal (`app/jadwal`)
Jadwal kunjungan mendatang (besok/7 hari + kalender + widget).
Menyelesaikan jadwal mencatat pekerjaan berstatus Selesai, lalu bisa
lanjut Buat Invoice.

### 10.4 Invoice (`app/invoice`)
- Nomor otomatis format `INV/#####`, melanjutkan **INV/00091**; nomor
  berikutnya bisa diatur di Pengaturan.
- Item dari katalog Produk/Jasa ("Tambah dari Produk") atau ketik
  bebas; detail + garansi per item (kosong = tidak ada garansi
  tertulis); diskon; total; terbilang; jatuh tempo; catatan kaki.
- **Tambah Produk/Jasa Baru dari editor Invoice dan RAB** (live
  29 Desember 2026): tombol di bawah pilihan katalog membuka form
  katalog yang sama (nama, kategori, satuan, harga, stok untuk
  produk) tanpa pindah halaman; sesudah tersimpan, produk/jasa
  langsung masuk sebagai item dokumen dan notice berhasil tampil di
  samping tombol. Item dokumen yang sudah diisi tidak hilang. Hak
  akses mengikuti aturan katalog existing.
- **Jatuh tempo bawaan sama untuk semua invoice baru**: tanggal
  terbit + 7 hari, baik invoice manual maupun hasil konversi
  RAB → Invoice; tetap bisa diubah manual di editor. Jatuh tempo
  tampil di pratinjau, tautan publik, Print/Unduh, dan template
  WhatsApp. Invoice lama tanpa jatuh tempo tidak diubah diam-diam;
  kolomnya kosong di editor dan bisa diisi manual.
- **Satuan per item** (kolom Satuan di dokumen, sama seperti RAB):
  memilih Produk/Jasa dari katalog otomatis mengisi satuan item dari
  satuan katalog itu; tetap bisa diubah manual lewat dropdown
  gabungan master satuan Produk + Jasa yang aktif (nilai lama yang
  sudah nonaktif tampil bertanda "(lama/nonaktif)"); item manual
  bawaan `unit`; item lama tetap `unit`. Konversi RAB → Invoice ikut
  membawa satuan item RAB. Fitur live 22 Desember 2026 dan SQL
  `supabase/invoice-item-satuan.sql` sudah dijalankan Diyan dalam
  gabungan satuan invoice + catatan pelanggan. Invoice yang sempat
  disimpan sebelum SQL dengan satuan selain `unit` tetap perlu
  diedit dan disimpan ulang agar satuan itu tercatat permanen.
- **Urutan item** (live 22 Desember 2026; SQL
  `supabase/urutan-item-dokumen.sql` belum dijalankan): editor item
  punya nomor otomatis, pegangan seret untuk drag and drop desktop,
  dan panah naik/turun untuk HP. Urutan disimpan sebagai
  `invoice_items.sort_order` 10,20,30,… saat invoice disimpan dan
  tampil sama di pratinjau, detail, tautan publik, Print, dan Unduh.
  Item lama tanpa `sort_order` tampil stabil mengikuti `created_at`
  lalu urutan asal; SQL mengisi urutan lama per dokumen tanpa
  mengubah tampilan dokumen lama. Sebelum SQL dijalankan simpan
  tetap jalan dengan peringatan urutan belum tersimpan permanen;
  sesudah SQL, edit dan simpan ulang dokumen agar urutannya tercatat.
- Status dihitung dari pembayaran: Belum Lunas / DP / Lunas / Batal.
  Lunas: stempel **LUNAS** hijau diagonal di blok total (layar, publik,
  Print/PDF). Belum lunas: **tanpa** label "Belum Lunas" di dokumen.
- Edit invoice: nomor dan tautan tidak berubah, pembayaran utuh, stok
  menyesuaikan.
- Pembayaran: catat DP/pelunasan + lampiran bukti foto/PDF maks 5 MB
  (login saja, foto dikompres otomatis; foto sumber sampai 20 MB
  diterima lalu dikompres).
- Ketentuan pembayaran 3 poin persis: (1) pembayaran setelah
  pekerjaan selesai dan diuji bersama, kecuali disepakati lain secara
  tertulis; (2) pembayaran melalui transfer ke rekening dari
  Pengaturan > Pembayaran (bank/nomor/atas nama, cadangan `bank_info`
  lama dibersihkan dari label "Transfer :" dan pemisah "·" agar tidak
  dobel), mohon konfirmasi bukti transfer melalui WhatsApp;
  (3) garansi sesuai ketentuan masing-masing barang dan jasa, barang
  mengikuti garansi distributor/resmi, jasa mengikuti ketentuan yang
  disepakati sebelum pengerjaan. Format sama di pratinjau, tautan
  publik, Print/Unduh, dan info pembayaran bot Telegram.
- Invoice dari RAB dan invoice manual sama-sama memakai tanggal
  terbit hari pembuatan dan jatuh tempo +7 hari; tidak ada label
  lewat jatuh tempo/pengingat otomatis saat ini (mockup saja).
- Kirim WhatsApp: tautan publik + PIN + baris tautan Telegram;
  **pesan WA invoice tanpa status pembayaran** (keputusan Diyan).
- Stok produk terlacak berkurang saat invoice disimpan/terbit,
  kembali saat batal/hapus (trigger database).

### 10.5 RAB (`app/rab`)
Penawaran Rencana Anggaran Biaya: nomor otomatis, item berkelompok
**Perangkat / Jasa / Lain-lain** + subtotal kelompok, diskon, PPN
opsional, total, terbilang, DP dan sisa, ketentuan 5 poin, garansi per
item. Status Draft/Terkirim/Disetujui/Batal (badge status **tidak**
tampil di lembar dokumen). Pelanggan menyetujui lewat tanda tangan +
PIN di tautan publik → status **Disetujui**. Tombol **Jadikan
Invoice**: item + garansi + satuan tersalin menjadi invoice baru
bertanggal terbit hari konversi dan jatuh tempo +7 hari, sama seperti
invoice manual. RAB disetujui tidak otomatis membuat invoice; Diyan
tetap menekan tombol konversi sesudah pekerjaan selesai/siap ditagih.
**Urutan item RAB** (live 22 Desember 2026; SQL yang
sama `supabase/urutan-item-dokumen.sql` belum dijalankan): nomor
editor mengikuti nomor dokumen berkelompok Perangkat → Jasa →
Lain-lain, pegangan seret dan panah naik/turun menggeser item di
dalam kelompok yang sama, urutan disimpan sebagai
`rab_items.sort_order` 10,20,30,… dan tampil sama di pratinjau,
detail, tautan publik, Print, dan Unduh. Konversi RAB → Invoice
membawa urutan tampil RAB (kelompok Perangkat → Jasa → Lain-lain,
lalu urutan di dalam kelompok).

### 10.6 Tanda Terima (`app/tanda-terima`)
Barang pelanggan ditinggal/diambil: pelanggan, barang, kelengkapan,
kondisi, keluhan, keperluan, tanggal terima, estimasi selesai, foto
barang terkompres, catatan. Alur status:
**Diterima → Proses → Siap Diambil → Sudah Diambil** dengan tombol
tahap cepat dan riwayat perjalanan barang di dokumen.
- Satu tautan + PIN yang sama dari awal sampai akhir; isinya selalu
  status terbaru. **Setiap perubahan status, tautan yang sama dikirim
  ulang via WA** sebagai info/bukti — termasuk bila Diyan sendiri yang
  mengambil/mengantar barang; pelanggan tidak wajib datang/menunjukkan
  apa pun.
- **Update Estimasi & Berita**: alasan **wajib**, riwayat lama → baru +
  alasan + waktu tercatat; estimasi tidak bisa diubah diam-diam lewat
  edit biasa.
- Pelanggan tanda tangan penyerah dengan PIN di tautan publik.

### 10.7 Produk & Jasa satu tab (`app/produk-jasa`, `components/CatalogPage.tsx`)
Satu halaman katalog dengan tab **Semua / Produk / Jasa** dan label
jenis **PRODUK** (biru) / **JASA** (teal) di kartu, daftar, dan
tabel. Pencarian nama/kode/kategori/satuan, filter kategori
(mengikuti tab), status Aktif/Nonaktif, dan stok ada/rendah/habis
(hanya Produk; tab Jasa filter stok nonaktif dan kolom stok jasa
tampil "—", bukan nol). Tombol **Tambah Produk** dan **Tambah Jasa**
terpisah; satu tombol admin **Kelola Kategori & Satuan** membuka
modal lebar (maks. 880px) dengan pemilih **Produk/Jasa** dan tab
**Kategori/Satuan** berhitung item, pencarian, filter status
Semua/Aktif/Nonaktif, ringkasan aktif/nonaktif, tambah ringkas
(Enter), daftar baris kompak dengan pegangan seret untuk drag
urutan, panah naik/turun sebagai cadangan HP, edit nama di tempat
(Enter simpan, Esc batal), dan ikon aksi edit/aktif-nonaktif/hapus.
Master Produk dan Jasa tetap terpisah di database. Mockup panel
profesional ini disetujui Diyan 22 Desember 2026; status panel baru:
**lokal, belum deploy**. Database Produk (`products`) dan
Jasa (`services`) **tidak digabung**; halaman membaca dua sumber
existing. Rute lama `/produk` redirect ke `/produk-jasa?tab=produk`
dan `/jasa` ke `/produk-jasa?tab=jasa`; detail produk tetap
`/produk/[id]`. Sidebar satu menu **Produk & Jasa**; Buat Baru dan
pencarian Ctrl K membuka tab terkait. Editor RAB/Invoice tetap
memilih dari katalog yang sama. Status: **lokal, belum deploy**
(22 Desember 2026).

Produk: SKU, kategori, harga jual, harga modal (margin),
satuan, saklar lacak stok, stok + peringatan menipis, spesifikasi,
garansi, riwayat stok, aktif/nonaktif. Kategori & satuan adalah
**master yang dikelola admin** lewat tombol **Kelola Kategori &
Satuan** (pemilih Produk) di halaman Produk & Jasa (tambah, edit nama,
drag urutan/panah naik/turun,
aktif/nonaktif, hapus; tabel `product_categories`/`product_units`,
SQL `supabase/produk-kategori-satuan.sql`). Seed kategori: Komputer,
Laptop, Sparepart, Aksesori, Printer, CCTV, Jaringan, Penyimpanan,
Monitor, Keyboard & Mouse, Kabel & Adaptor, Tinta & Toner, Software,
Lainnya. Seed satuan: pcs, unit, set, paket, box, roll, meter,
liter, botol, lembar, pasang, titik, lot. Kategori/satuan yang sudah
dipakai produk lama ikut masuk master saat SQL dijalankan. Ganti nama
master ikut memperbarui produk pemakai nama lama; hapus ditolak bila
masih dipakai produk (pesan menyebut jumlah produk, sarankan
nonaktifkan). Form produk memakai dropdown master aktif; nilai lama
produk yang master-nya nonaktif/terhapus tetap tampil bertanda
(lama/nonaktif) agar data lama tidak rusak. Sebelum SQL master
dijalankan, form memakai daftar bawaan lama dan menu kelola
menampilkan pesan SQL belum dijalankan; simpan produk tetap jalan.
Di produksi SQL Produk sudah dijalankan Diyan 22 Desember 2026.
Teknisi hanya membaca master, tidak bisa mengelolanya. Jasa: nama, harga, deskripsi,
garansi, kategori, satuan, urutan tampil. Kategori & satuan jasa
juga **master yang dikelola admin** lewat tombol **Kelola Kategori &
Satuan** (pemilih Jasa) di halaman Produk & Jasa (tambah, edit nama,
drag urutan/panah naik/turun,
aktif/nonaktif, hapus; tabel `service_categories`/`service_units`,
SQL `supabase/jasa-kategori-satuan.sql`). Seed kategori jasa:
Instalasi, Service, Perbaikan, CCTV, Jaringan, Komputer, Laptop,
Printer, Software, Konsultasi, Lainnya. Seed satuan jasa: paket,
kunjungan, unit, titik, jam, hari, perangkat, lokasi, lot.
Kategori/satuan yang sudah dipakai jasa lama ikut masuk master saat
SQL dijalankan. Ganti nama master ikut memperbarui jasa pemakai
nama lama; hapus ditolak bila masih dipakai jasa (pesan menyebut
jumlah jasa, sarankan nonaktifkan). Form jasa memakai dropdown
master aktif; nilai lama jasa yang master-nya nonaktif/terhapus
tetap tampil bertanda (lama/nonaktif). Sebelum SQL master jasa
dijalankan, form jasa memakai daftar bawaan lama
(Instalasi/Service/CCTV/Jaringan/Lainnya dan
paket/kunjungan/unit/titik/jam) dan menu kelola menampilkan pesan
SQL belum dijalankan; simpan jasa tetap jalan. Di produksi SQL Jasa
sudah dijalankan Diyan 22 Desember 2026. Panel kelola produk
dan jasa memakai komponen bersama `components/CatalogMasterManager.tsx`
(`ProductMasterManager`/`ServiceMasterManager` sebagai pembungkus scope
awal), inti simpan/hapus/geser/urut-ulang (drag) bersama di
`lib/store.tsx`; drag menulis ulang `sort_order` 10,20,30,… sekali
jalan, tanpa SQL baru. Modal memakai opsi `wide` di `components/ui.tsx`. Rename master dan pembaruan pemakai adalah dua langkah berurutan dari
aplikasi, bukan satu transaksi database; bila langkah pemakai gagal,
pesan error harus dibaca dan data pemakai diperiksa manual. Edit/hapus
jasa tersedia di semua model tampilan. Produk nonaktif tidak muncul di pemilih invoice;
invoice lama tetap utuh.

### 10.8 Pelanggan (`app/pelanggan`)
- Dua kolom nama, label persis: **Nama pelanggan** (nama orang yang
  menandatangani, wajib) dan **Nama perusahaan / tempat (opsional)**
  (mis. Villa K Berawa). Berlaku di form Pelanggan dan tambah cepat
  `ClientPicker` di form dokumen.
- Tampilan: nama orang besar/tebal, perusahaan/tempat kecil di
  bawahnya; dropdown gabungan `Nama — Tempat`; pencarian mencakup
  keduanya; peringatan duplikat gabungan nama+tempat atau WhatsApp sama.
- Sapaan memakai **sapaan tersimpan + nama pelanggan** di WhatsApp,
  email, dan bagian penerima RAB/Invoice/Tanda Terima
  (**Kepada Yth.** / **Ditagihkan Kepada** / **Diterima dari:**),
  baris berikutnya **nama perusahaan/tempat** bila ada. Admin
  mengelola daftar lewat tombol **Kelola Sapaan** di halaman
  Pelanggan: tambah, edit nama, urutan naik/turun, aktif/nonaktif,
  hapus, jumlah pemakai. Seed **Bapak, Ibu, Kak, Bapak/Ibu**;
  contoh tambahan Mr., Mrs., Ms., Pak, Bu, Mas, Mbak, Om.
  Rename memperbarui pelanggan pemakai; hapus ditolak bila masih
  dipakai. Dropdown **Sapaan** form Pelanggan, edit/detail, dan
  tambah cepat `ClientPicker` memakai master aktif; nilai
  lama/nonaktif tetap tampil bertanda lama/nonaktif. Teks sapaan
  disimpan di `clients.salutation` (maks 60 karakter), bukan FK.
  SQL master `supabase/pelanggan-sapaan-master.sql` **belum
  dijalankan Diyan** (fitur live 22 Desember 2026); sebelum SQL dropdown memakai seed empat nilai
  dan sapaan custom ditolak dengan pesan SQL agar tidak hilang
  diam-diam. SQL sapaan lama sudah dijalankan 22 Desember 2026.
  Daftar/detail menampilkan lencana `Sapaan: ...`.
  **Tanda tangan dokumen tetap nama bersih tanpa gelar.**
- Dokumen belum ditandatangani mengikuti data pelanggan terbaru;
  saat tanda tangan disimpan, nama + perusahaan/tempat **dibekukan**
  (`signed_name`, `signed_company_name`) agar dokumen bertanda tangan
  tidak berubah mengejutkan. Dokumen lama tidak ditebak/diisi mundur.
- Data lama yang namanya masih nama villa harus diedit manual oleh
  Diyan: nama orang ke Nama pelanggan, nama villa ke Nama
  perusahaan/tempat. Tidak ada migrasi otomatis.
- Pelanggan berriwayat dokumen tidak bisa dihapus → diarahkan
  **Nonaktifkan** agar nama di dokumen lama utuh.
- Detail pelanggan: kartu **Catatan Umum** (di bawah), riwayat
  pekerjaan/invoice, total transaksi, sisa tagihan. Tambah pelanggan baru juga bisa dari form dokumen
  ("+ Pelanggan Baru", nama wajib, peringatan duplikat).

- **Email pelanggan (opsional)** di form Pelanggan, edit/detail
  pelanggan, dan tambah cepat `ClientPicker` (kolom
  `clients.email`, SQL `supabase/pelanggan-email.sql`). Dipakai
  sebagai tujuan awal tombol Kirim via Email dokumen. SQL email
  sudah dijalankan Diyan 22 Desember 2026 dalam gabungan email +
  logo. Perilaku fail-safe sebelum SQL tetap dipertahankan untuk
  database baru/restore lama.

#### Kirim dokumen via email (`lib/email-template.ts`)

Detail RAB, Invoice, dan Tanda Terima punya tombol **Kirim via
Email** di kartu Bagikan (`components/SendDocumentEmail.tsx`):
modal email tujuan terisi email pelanggan (bisa diubah), sukses/
error jelas, riwayat kirim sederhana (3 terbaru) di bawah tombol.
RAB draft yang terkirim via email statusnya menjadi Terkirim,
sama seperti kirim WhatsApp.

Pengiriman di server `POST /api/admin/send-document-email`
(`GET` untuk riwayat): hanya pengguna login aktif yang berhak
dokumen (admin semua, teknisi hanya buatannya), isi email disusun
server dari database (salam waktu WITA, sapaan + nama + tempat,
nomor dokumen, total/jatuh tempo/masa berlaku/status, tautan
publik, PIN terpisah baris sendiri, penutup GTG COMPUTER),
subjek `Invoice INV/… dari GTG COMPUTER` dan setara untuk RAB/
Tanda Terima. Tahap awal **tanpa lampiran PDF**, tautan saja.

Desain HTML email (mockup disetujui Diyan 22 Des 2026,
`~/workspace/proactivity/desain-email-dokumen-gtg/`): kop
navy-teal, logo usaha dari Pengaturan
(`app_settings.logo_image`) atau logo GTG bawaan yang sama dengan
`components/Brand.tsx` (simbol G geometris putih + palang teal
di kotak navy gradasi biru), kartu ringkasan (nomor, pekerjaan/
barang, tanggal, jatuh tempo/masa berlaku oranye atau lencana
status tanda terima, total besar teal), tombol pill teal
**Buka Dokumen**, kotak PIN berisi baris polos
`PIN tanda tangan dokumen: 123456` (digit utuh tanpa spasi agar
Gmail mengenali kode seperti kode keamanan; baris yang sama ada
di versi teks) lalu PIN monospace besar terpisah, ketentuan/
catatan ringkas, footer kontak `WA: 08561630990 · it@gtg.my.id ·
gtg.my.id`. Struktur tabel + inline style email-safe, lebar maks
600px responsif. Logo SVG tidak aman di email (Gmail membuang,
Outlook tidak mendukung), jadi logo dikirim sebagai lampiran
inline CID `cid:gtg-logo`: logo unggahan admin dibaca server dari
`app_settings.logo_image`, divalidasi data URL raster
PNG/JPEG/WebP maks 1 MB + magic bytes (`lib/logo.ts`); kosong,
rusak, atau gagal dibaca jatuh ke PNG bawaan 192x192 dari
`lib/email-logo.ts` (hanya diimpor route server, base64 tidak
masuk bundle browser), tanpa gambar eksternal/hosting. Versi teks polos tetap dikirim
bersamaan dengan isi yang sama.
Rate limit 20 email/10 menit per pengguna + jeda 20 detik per
dokumen+tujuan. Riwayat dicatat di `document_email_sends`; SQL
riwayat sudah dijalankan Diyan 22 Desember 2026.

Status: tombol, API, desain, logo, dan riwayat **live**; env SMTP
**belum terkonfirmasi lengkap**, jadi aktivasi pengiriman produksi
belum boleh diklaim terbukti. Aktivasi SMTP (sekali, oleh Diyan
sendiri di Vercel lalu redeploy): isi `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD`, `EMAIL_FROM=it@gtg.my.id`. Jalur Gmail: aktifkan
verifikasi 2 langkah, buat **App Password** (Google Account →
Security → App passwords), `SMTP_HOST=smtp.gmail.com`,
`SMTP_PORT=465`, `SMTP_USER` akun Gmail pemilik,
`SMTP_PASSWORD` App Password itu, dan pastikan alias
it@gtg.my.id aktif di Gmail Settings → Accounts → **Send mail
as** agar pengirim tampil it@gtg.my.id (uji kirim ke email
sendiri dulu, cek pengirim + folder spam). Jalur SMTP penyedia
email domain juga didukung dengan host/port/user/password dari
penyedia. Nilai rahasia tidak pernah lewat chat/log.

Catatan Gmail: baris polos PIN membantu Gmail mengenali kode, tetapi
tombol **Copy code** adalah fitur otomatis Gmail dan **tidak dijamin**
muncul. Pada uji Diyan 22 Desember 2026 PIN email belum terdeteksi
Gmail. Jangan mengubah subjek menjadi subjek kode keamanan atau
menaruh PIN di subjek tanpa keputusan Diyan, karena subjek formal
dokumen lebih profesional dan PIN tidak terlihat dari daftar email.
Logo bulat pengirim di daftar Gmail juga berbeda dari logo isi email:
itu avatar/BIMI pengirim, bukan lampiran CID di badan email.

#### Template WhatsApp ke pelanggan (`lib/whatsapp-template.ts`)

Semua pesan kirim WhatsApp (invoice, RAB, tanda terima, update
estimasi/berita, pengingat jadwal) disusun satu helper bersama
`lib/whatsapp-template.ts` agar formatnya konsisten. Jangan menulis
template baru langsung di halaman; tambah/ubah di helper itu.

Format tetap:

```text
Selamat pagi/siang/sore/malam, <Sapaan> <Nama Pelanggan>,
<Nama Perusahaan/Tempat>

<isi berparagraf: nomor dokumen, judul/pekerjaan/barang,
total/jatuh tempo atau status/estimasi, tautan, PIN bila ada>

Terima kasih.
GTG COMPUTER
```

Aturan:

- Salam waktu mengikuti jam kirim Asia/Makassar (WITA):
  04.00-10.59 pagi, 11.00-14.59 siang, 15.00-18.59 sore,
  19.00-03.59 malam. Sapaan mengikuti data pelanggan
  (`clients.salutation`: teks master sapaan admin, seed
  Bapak/Ibu/Kak/Bapak/Ibu, bawaan Bapak/Ibu), contoh
  `Selamat siang, Bapak Budi,` / `Ibu Sari,` / `Mr. Gilbert,`.
  Nama pelanggan kosong cukup `Selamat ..., Bapak/Ibu,` tanpa dobel;
  perusahaan/tempat kosong **tidak ditampilkan** dan tidak
  meninggalkan baris kosong. Dokumen memakai perusahaan/tempat
  sesuai `documentClientCompanyName` (dibekukan sesudah tanda tangan).
- **Pesan WA invoice tanpa status pembayaran** — tidak ada varian
  lunas/belum lunas, hanya nomor, pekerjaan bila ada, total,
  jatuh tempo bila ada, tautan, PIN tanda tangan bila belum
  ditandatangani, dan baris Telegram bila bot diatur.
- RAB: nomor, judul pekerjaan, total penawaran, berlaku sampai
  bila ada, tautan, PIN persetujuan bila belum ditandatangani.
- Tanda terima: nomor, barang, kalimat status tahap sekarang,
  **tautan + PIN yang sama di setiap status**; update
  estimasi/berita memakai tautan yang sama.
- Jadwal: judul, tanggal panjang, waktu/durasi, lokasi dan
  keterangan bila ada, permintaan konfirmasi.
- Nomor tujuan, tautan, dan PIN diteruskan apa adanya; helper
  hanya menyusun teks dan tautan `wa.me`.
- PIN tanda tangan tampil terpisah baris sendiri dalam format
  monospace WhatsApp (tiga backtick) sesudah label
  `PIN tanda tangan:` agar pelanggan mudah menekan lama dan
  menyalin PIN-nya saja; kalimat instruksi tanda tangan tetap
  di atasnya. PIN tidak pernah ditampilkan di halaman publik.
- **Live 31 Desember 2026 (Tahap D, Bab 27.23):** kartu **Bagikan ke
  Pelanggan** detail Invoice/RAB/Tanda Terima punya tombol
  **Salin Pesan WhatsApp** dan **Salin PIN**
  (`components/WaCopyButtons.tsx`) dengan notice berhasil/gagal di
  dekat tombol. Pesan yang disalin sama persis dengan tombol
  Kirim via WhatsApp, termasuk PIN monospace tiga backtick.

Contoh final (nama dan tempat fiktif):

````text
Selamat siang, Bapak Budi Contoh,
Villa Contoh Canggu

Berikut invoice dari GTG COMPUTER.

Nomor invoice: INV/00101
Pekerjaan: Instal Ulang
Total: Rp150.000
Jatuh tempo: 25 Desember 2026

Lihat invoice:
https://it.gtg.my.id/invoice/<token>

Untuk tanda tangan penerimaan, buka tautan di atas lalu masukkan PIN berikut.
PIN tanda tangan:
```
123456
```

Terima kasih.
GTG COMPUTER
````


- **Catatan Umum per pelanggan** (22 Des 2026): kartu terpisah di
  detail Pelanggan, di atas Catatan Rahasia. Boleh terlihat di
  aplikasi oleh admin dan teknisi yang berhak melihat pelanggan
  itu (buatan sendiri, dibagikan admin, atau terikat dokumen
  sendiri), tetapi di database hanya ciphertext AES-256-GCM
  (`client_general_notes`, IV acak, AAD `client-general-note:<id>`,
  kunci env server yang sama `CLIENT_SECRET_NOTES_KEY`). RLS aktif
  tanpa policy; hanya `GET/POST /api/client-general-note`
  (service_role) sesudah verifikasi sesi aktif + hak akses
  pelanggan. Edit/simpan hanya admin/pembuat pelanggan mengikuti
  aturan ubah pelanggan; teknisi penerima berbagi hanya membaca.
  Tidak tampil ke pelanggan, dokumen publik, Print/Unduh, atau
  WhatsApp. Catatan lama plaintext `clients.notes` ditampilkan
  sebagai Catatan Umum agar tidak hilang, lalu dimigrasikan
  otomatis (bila yang membuka berhak edit) ke penyimpanan
  terenkripsi dan kolom lama dikosongkan server-side; form
  Pelanggan/tambah cepat tidak lagi menulis `clients.notes`.
  Aktivasi produksi: SQL Catatan Umum sudah dijalankan Diyan
  22 Desember 2026 dalam gabungan satuan invoice + catatan, dan
  `CLIENT_SECRET_NOTES_KEY` sudah dibuat. Redeploy sesudah env serta
  uji simpan/baca nyata belum terkonfirmasi. Jangan tulis
  password di Catatan Umum — itu tempatnya Catatan Rahasia.
- **Catatan Rahasia per pelanggan** (22 Des 2026, khusus admin): kartu di
  detail Pelanggan, berbeda tiap pelanggan, terstruktur sebagai daftar
  akses {judul, username, password, catatan} plus **Catatan Lain** umum.
  Tiap akses ada **Salin Username** dan **Salin Password** terpisah serta
  Lihat/Sembunyikan password per akses; **Tambah Akses** untuk akses baru.
  Sesudah tersimpan mode **terkunci** secara bawaan: **Edit** wajib
  konfirmasi password akun admin yang sedang login (reauth server-side,
  password tidak disimpan, maks 5 percobaan salah lalu tunggu 15 menit),
  **Hapus** wajib password admin + ketik `HAPUS`; API menolak edit/hapus
  tanpa reauth valid. Sesudah **Simpan** otomatis terkunci lagi.
  Lihat/Salin tetap khusus admin login. Database (`client_secret_notes`)
  hanya menyimpan ciphertext AES-256-GCM (IV acak, AAD client_id) berisi
  JSON terstruktur; catatan lama teks bebas dibaca sebagai Catatan Lain.
  RLS aktif tanpa policy sehingga anon/authenticated tidak bisa membaca
  langsung, hanya `POST/GET /api/admin/client-secret` (service_role
  sesudah verifikasi admin aktif) — teknisi tidak melihat kartu dan API
  menolaknya. Kunci enkripsi dari env server `CLIENT_SECRET_NOTES_KEY`
  yang diisi Diyan sendiri di Vercel (kunci acak, mis.
  `openssl rand -base64 32`); bila kunci diganti catatan lama tidak bisa
  dibuka lagi, simpan salinan kunci di password manager. Plaintext tidak
  pernah ke log/dokumen/WA; backup database hanya membawa ciphertext.
  Aktivasi produksi: SQL Catatan Rahasia sudah dijalankan Diyan
  22 Desember 2026 dalam gabungan yang sama, dan
  `CLIENT_SECRET_NOTES_KEY` sudah dibuat. Redeploy sesudah env serta
  uji simpan/salin username/password/edit reauth nyata belum
  terkonfirmasi. Jangan tulis password di catatan biasa.

### 10.9 Pengguna (`app/pengguna`, admin)
Daftar akun (menunggu paling atas + badge), Aktifkan/Nonaktifkan, edit
peran/status, reset kata sandi, hapus wajib ketik `DELETE`. API server
`app/api/admin/users` memakai service role; jangan pindahkan logika ini
ke browser.

### 10.10 Jadwal, Laporan, Pengaturan
- **Laporan** (`app/laporan`): pendapatan/piutang Harian–Tahunan +
  grafik (`components/charts.tsx`), mengikuti batas peran. Menu
  "Cek Pemasukan" termasuk di sini.
- **Keuntungan nyata (30 Desember 2026)**: GTG tidak stok, jadi modal
  dicatat per item invoice (`invoice_items.cost_price` per unit +
  `item_kind` produk/jasa, SQL `supabase/modal-item-invoice.sql`
  idempoten, helper `lib/profit.ts`). Di editor invoice admin mengisi
  Jenis item + Modal per unit (produk dari katalog ter-prefill modal
  katalog, tetap bisa diubah per transaksi; jasa modal opsional,
  kosong = Rp0). Keuntungan item = (jual − modal) × qty, tampil di
  editor, detail invoice (kartu Keuntungan Nyata internal admin), dan
  panel Laporan per bulan dan kartu Keuntungan Nyata bulan ini di
  Beranda (admin saja): uang masuk dibedakan dari keuntungan,
  keuntungan produk/jasa terpisah, 12 bulan terakhir, peringatan item
  produk modal belum diisi. Modal TIDAK tampil ke pelanggan: pratinjau/
  Print, tautan publik (RPC memilih field eksplisit), WhatsApp, dan
  email tidak membawa cost_price. Sebelum SQL jalan, simpan invoice
  tanpa modal tetap jalan; simpan dengan modal terisi ditolak dengan
  pesan SQL agar modal tidak hilang diam-diam.
- **Persediaan (30 Desember 2026)**: menu `/persediaan` khusus admin,
  dibangun siap pakai walau GTG belum stok real. Daftar produk aktif
  dengan stok/minimum/modal terakhir, filter Ada/Menipis/Habis/Belum
  dilacak, peringatan stok menipis/habis, nilai stok dari modal
  terakhir. **Sesuaikan Stok**: masuk/keluar manual + alasan wajib +
  catatan + modal terakhir opsional (memperbarui `products.cost_price`
  sebagai prefill, keuntungan tetap modal per item invoice). RPC
  atomik `adjust_stock_manual` + tabel `stock_movements` (SQL
  `supabase/persediaan-stok.sql` idempoten, RLS admin); produk belum
  dilacak mulai dilacak pada penyesuaian pertama, stok tidak boleh
  minus. Pergerakan invoice produk terlacak (aturan lama) ikut
  tercatat di riwayat. Invoice tidak dipaksa memakai stok. Sebelum
  SQL jalan daftar stok tetap terbaca dan penyesuaian ditolak dengan
  pesan SQL.
- **Pengaturan** (`app/pengaturan`): Profil Usaha (nama, tagline kop,
  alamat, WhatsApp, telepon, email, nomor invoice berikutnya, catatan
  kaki); perbaikan Pengaturan dasar live 22 Desember 2026 membuat
  kolom pembayaran lama yang hanya ada di `bank_info` ter-prefill dan
  bisa diedit, bukan placeholder kosong; Kop Surat desain A (berlogo) / B (aksen teal) / C (logo besar)
  / **D (tanpa logo, tagline simetris — bawaan dan yang dipakai)** +
  switch Logo/Tagline/Alamat/WhatsApp/Telepon/Email; **Logo Usaha**
  (admin saja): unggah PNG/JPG/WebP/SVG maks 1 MB, pratinjau dulu,
  lalu **Simpan Logo** atau Batal; semua format dirasterkan menjadi
  PNG maks 512px transparansi dipertahankan dan disimpan sebagai
  data URL di `app_settings.logo_image` (SVG berisi script/event
  handler/foreignObject/referensi eksternal ditolak, markup SVG
  tidak pernah disimpan). Logo tersimpan dipakai sidebar/header
  aplikasi, layar masuk/sambutan bila pengaturan termuat, kop
  Invoice/RAB/Tanda Terima desain A & C termasuk tautan publik dan
  Print/Unduh, serta kop email sebagai lampiran inline CID.
  **Hapus, kembali ke bawaan** mengosongkan `logo_image` sesudah
  konfirmasi. SQL `supabase/logo-pengaturan.sql` sudah dijalankan
  Diyan 22 Desember 2026 dalam gabungan email + logo; file itu
  idempoten, hanya memastikan kunci ada, dan tidak menimpa RPC
  publik. Aplikasi tetap memakai logo bawaan sebelum nilai logo ada.
  Uji unggah logo nyata oleh Diyan belum terkonfirmasi. Cap stempel upload
  PNG + gaya/warna/posisi/ukuran/opacity/layer; Pembayaran (bank,
  nomor rekening, atas nama — kolom baru yang kosong di-prefill
  otomatis dari `bank_info` lama lewat `parseLegacyBankInfo` agar
  langsung bisa diedit, simpan pembayaran menulis tiga kolom baru
  dan mengosongkan `bank_info`; form Pengaturan tidak menimpa
  ketikan yang belum tersimpan saat data dimuat ulang, umpan balik
  sukses/error tampil di kartu Profil dan Pembayaran); judul dokumen (NOTA/INVOICE/KWITANSI,
  bawaan INVOICE) dan template invoice (klasik/modern/minimalis/
  premium, bawaan klasik); saklar pendaftaran; tombol Bersihkan Cache
  (sesi login tidak disentuh). Teknisi hanya melihat nama user + ganti
  kata sandi sendiri. **Profil akun + Preferensi tampilan**
  (`components/ThemePreference.tsx`, `lib/theme.ts`): tampil untuk
  Admin dan Teknisi di Pengaturan (`/pengaturan#profil`); font
  **Inter** (bawaan/rekomendasi) / **Plus Jakarta Sans** /
  **IBM Plex Sans** dengan contoh angka tabular, mode **Light /
  Dark / Ikuti Sistem**, dan palet **Navy & Royal Blue** (bawaan
  usaha) / **Slate & Teal** / **Indigo & Violet** /
  **Graphite & Orange**, tombol **Gunakan bawaan usaha**
  (mengembalikan font Inter + palet Navy & Royal Blue), pratinjau
  langsung lalu **Batal** mengembalikan tema tersimpan atau
  **Simpan Preferensi** menyimpan per akun di localStorage browser
  (`gtg-theme-pref:<user-id>` berisi mode/palet/font, belum sinkron
  antarperangkat; kunci umum `gtg-theme`/`gtg-palette`/`gtg-font`
  untuk skrip awal anti-kedip di `app/layout.tsx`). Font dimuat
  `next/font/google` (Inter, Plus Jakarta Sans, IBM Plex Sans)
  sebagai CSS variables `--font-inter`/`--font-jakarta`/
  `--font-plex`, disajikan dari domain sendiri dengan fallback
  sistem. Font/palet menggerakkan CSS variables `--gtg-*` (font,
  sidebar/aksen, latar/permukaan/teks/garis, radius, bayangan,
  warna status chrome aplikasi); kop dokumen tetap Inter resmi
  Navy/Royal Blue/Teal, tautan publik, email, logo, dan izin
  tidak berubah. Tombol gelap/terang header menyinkronkan mode
  preferensi akun yang sedang masuk tanpa menghapus font/palet.

### 10.11 Dokumen A4 bersama (Invoice/RAB/Tanda Terima)
Satu kop surat seragam: nama GTG COMPUTER navy, tagline bawaan
**"IT Support Canggu, Bali"**, judul + nomor + tanggal kanan atas,
kontak teks saja format `WA: nomor` **tanpa ikon dan tanpa tulisan
WhatsApp**, tabel item + detail kecil + garansi italic, tanda tangan
dua kolom (pelanggan kiri: nama tebal bergaris bawah, perusahaan/
tempat di bawahnya; kanan **Diyan Santoso** bergaris bawah,
**GTG COMPUTER** di bawahnya) + cap, tanpa footer bawah. Kop hanya
halaman 1. Tombol dokumen persis **Print** dan **Unduh** (Bab 13).

### 10.12 Bot AI (`app/bot-ai`, admin) — ringkas, detail Bab 15
Pengaturan persona, sapaan/FAQ Indonesia-Inggris, sampai 30 tanya-jawab
custom, uji model. Widget chat live di gtg.my.id.

### 10.13 Bot Telegram pelanggan — ringkas, detail Bab 15
Cek tanda terima/invoice/RAB dengan kode acak + PIN, notifikasi status.
Satu bot `@gtgcomputer_bot` untuk semua kebutuhan gtg.my.id +
it.gtg.my.id; **jangan dihapus/diganti** tanpa keputusan Diyan.

### 10.14 Traffic (`app/traffic`) — LIVE, khusus Admin
Dashboard traffic real-time gtg.my.id, mockup disetujui Diyan
20 Desember 2026, live di it.gtg.my.id menu **Traffic** (admin saja;
teknisi tidak melihat menu dan API menolak non-admin). Kartu: Online
sekarang (sesi aktif 60 detik terakhir), Pengunjung hari ini, Halaman
dibuka, Klik WhatsApp; halaman aktif, sumber trafik, perangkat,
lokasi kasar; ringkasan global per perangkat hari ini: **Browser, OS,
Negara, Ukuran layar, dan IP pengunjung** (20 IP terakhir terlihat
beserta pageviews dan jam terakhir WITA); daftar **Pengunjung Hari
Ini** per perangkat/sesi (maks 100 sesi terakhir aktif hari ini WITA,
kode pendek 6 karakter dari hash sesi — hash penuh tidak ditampilkan,
badge Online/Offline 60 detik, perangkat+OS, browser, layar, halaman
terakhir, sumber, negara/kota, IP admin-only, pertama/terakhir,
lama kunjungan + pageviews, status klik WhatsApp) dengan filter
client-side (pencarian kode/IP/halaman/kota; status, negara,
perangkat, browser, OS, sumber, klik WhatsApp; pilihan dari data
nyata; hitungan hasil; Reset filter) dan sortir (terakhir aktif,
pertama terlihat, lama kunjungan, halaman dibuka, negara, perangkat,
browser; dua arah). Refresh otomatis 12 detik
dengan cache-buster; respons API `no-store` (pernah membeku karena
cache, jangan dihilangkan).
Cara kerja: tracker menumpang `public/gtg-bot-widget.js` yang sudah
dimuat gtg.my.id (tidak perlu Push Live tema), mengirim `pageview`,
`heartbeat` ±25 detik, `whatsapp_click`, dan ukuran layar ke
`POST /api/traffic/collect` (CORS hanya gtg.my.id/www/localhost,
payload maks 2 KB). Server memparse browser/OS dari User-Agent
(UA mentah tidak disimpan), membaca negara/kota dan IP dari header
platform (`x-forwarded-for` pertama / `x-real-ip`), meng-hash
id pengunjung/sesi, lalu menulis tabel `traffic_events` via
service_role (RLS aktif tanpa policy publik). Dashboard membaca RPC
`traffic_dashboard()` lewat `GET /api/traffic` wajib admin aktif.
Privasi: tanpa nama/nomor WA/query string/cookie pihak ketiga; IP
disimpan atas permintaan Diyan 20 Desember 2026 hanya untuk
ringkasan admin, tidak tampil ke publik/teknisi, tidak di-log, dan
ikut terhapus `traffic_cleanup_old()` (retensi 90 hari, jalankan
berkala). Data lama sebelum kolom browser/os/ip/layar ada tampil
"Tidak diketahui". Bila SQL versi baru belum dijalankan ulang, API
tetap menyimpan event dasar dan ringkasan baru kosong. Per
22 Desember 2026 Diyan belum menyatakan rerun SQL versi daftar per
pengunjung dan belum mengirim screenshot daftar sesi terisi dari HP,
jadi keberadaan UI live terverifikasi, tetapi pengisian per sesi di
produksi belum terkonfirmasi.
Pilihan rentang (28 Desember 2026): kartu **Ringkasan rentang**
7 hari / 30 hari / 90 hari / 1 tahun / Sepanjang masa — total
pengunjung (unik per hari dijumlah), halaman dibuka, sesi, klik
WhatsApp, tren per hari/minggu/bulan, halaman teratas, sumber,
situs perujuk, perangkat, browser, negara. Dihitung RPC
`traffic_range(p_days)` dari agregat harian `traffic_daily_agg` +
`traffic_daily_dim_agg` yang hanya berisi angka (tanpa IP/hash),
disegarkan `traffic_rollup_recent()` dari event masuk dan saat
dashboard dibuka; backfill `traffic_backfill_daily()` mengisi hari
lama tanpa menimpa agregat yang ada. Sepanjang masa = sejak
tracker mulai mencatat, tanggal data pertama ditampilkan apa
adanya. Fail-safe: sebelum SQL versi rentang dijalankan Diyan,
dashboard hari ini tetap tampil dan kartu rentang menampilkan
pemberitahuan (API `range_unavailable: true`). Detail:
`docs/traffic.md`.
File: `app/traffic/page.tsx`, `app/api/traffic/route.ts`,
`app/api/traffic/collect/route.ts`, `lib/traffic/server.ts`,
`supabase/traffic-gtg.sql`, `docs/traffic.md`, env opsional
`TRAFFIC_HASH_SALT`.

---

## 11. Alur Data Penting

1. **Pekerjaan → Invoice:** catat pekerjaan selesai → Buat Invoice
   (pelanggan + biaya terisi) → simpan (nomor INV otomatis, stok
   berkurang) → kirim WA tautan + PIN → pelanggan lihat/tanda tangan →
   catat pembayaran → Lunas + stempel.
2. **RAB → Invoice:** buat RAB → WA tautan + PIN → pelanggan tanda
   tangan (Disetujui) → Jadikan Invoice → pembayaran seperti di atas.
3. **Tanda terima:** barang diterima → WA tautan + PIN → status naik
   tahap demi tahap, tiap tahap WA tautan sama → estimasi berubah hanya
   lewat Update Estimasi & Berita beralasan → Sudah Diambil, WA bukti.
4. **Pendaftaran:** daftar → menunggu (terkunci) → admin aktifkan →
   masuk sesuai peran. Saklar ditutup menolak sejak server.
5. **Bot chat:** pengunjung gtg.my.id chat → aturan/menu menjawab
   (Layanan/Harga/Booking/Cek Status kode+PIN/FAQ/WA, Menu Utama selalu
   ada) → pertanyaan tak dikenal diteruskan model AI → booking tersimpan
   + notifikasi Telegram ke Diyan.
6. **Bot Telegram:** pelanggan ketuk tautan `t.me/...?start=KODE` dari
   WA → masukkan PIN dokumen → ringkasan status saja → perubahan status
   di aplikasi mengirim notifikasi (sesi 90 hari, `/stop` berhenti).
7. **Email dokumen:** isi email pelanggan → detail dokumen →
   **Kirim via Email** → periksa tujuan → server memeriksa hak,
   menyusun desain + tautan + PIN, mengirim SMTP, mencatat riwayat.
   Env SMTP harus lengkap dan redeploy sebelum alur ini terbukti.
8. **Catatan pelanggan:** buka detail pelanggan → Catatan Umum untuk
   keterangan non-rahasia; Catatan Rahasia khusus admin untuk akses.
   Keduanya disimpan ciphertext; edit/hapus Catatan Rahasia memakai
   reauth password admin.
9. **Logo Usaha:** Pengaturan → Logo Usaha → unggah → pratinjau →
   Simpan Logo. Logo yang sama dipakai aplikasi, kop A/C, publik,
   Print/Unduh, dan email; kop D tetap tanpa logo sesuai desain.
10. **Anti-pause Supabase:** project gratis bisa pause ±7 hari tidak
   aktif. Ping terjadwal tiap 48 jam dari mesin Muse untuk project
   gtg + English Mastery sekaligus, satu report gabungan (terakhir
   tercatat sukses 21 Des 2026, HTTP 200 keduanya). Ping tidak
   bergantung HP/PC Diyan dibuka.

---

## 12. Aturan Bisnis, Warna, dan Label Persis

### 12.1 Label yang tidak boleh diubah sembarangan
- Tombol dokumen: **Print** dan **Unduh** (bukan Cetak/Download/
  Print PDF/Unduh A4).
- Kontak di dokumen: teks `WA: nomor`, tanpa ikon, tanpa kata WhatsApp.
- **Nama pelanggan** dan **Nama perusahaan / tempat (opsional)**.
- Tanda tangan kanan: **Diyan Santoso** / **GTG COMPUTER**; tagline kop
  **IT Support Canggu, Bali**.
- Pesan WA invoice: tanpa status pembayaran.
- Bahasa pelanggan bersih dari label internal/teknis (jangan tampilkan
  nama tabel, token, istilah A4 pada judul tautan, dsb).
- **Sapaan**, **Kelola Sapaan**, **Kelola Kategori & Satuan**, **Catatan Umum**,
  **Catatan Rahasia**, **Salin Username**, **Salin Password**,
  **Kirim via Email**, **Buka Dokumen**, **Logo Usaha**,
  **Simpan Logo**, **Hapus, kembali ke bawaan**.
- Salam WhatsApp/email: `Selamat pagi/siang/sore/malam, <Sapaan>
  <Nama Pelanggan>,` lalu perusahaan/tempat pada baris berikutnya.
- Tanda tangan tidak memakai sapaan; sapaan tampil di penerima
  dokumen dan komunikasi WhatsApp/email.
- PIN email memakai baris polos persis
  `PIN tanda tangan dokumen: <6 digit>`; PIN WhatsApp terpisah dalam
  blok monospace. Jangan menaruh PIN di subjek email.

### 12.2 Warna dan tampilan
- Rekomendasi final font/style/warna (mockup disetujui Diyan
  22 Desember 2026): **Inter + Navy `#0A1829`, Royal Blue
  `#2563EB`, Teal `#14B8A6`**; latar terang `#F6F8FB`, kartu putih,
  garis `#E2E8F0`, teks `#0F172A`, pendukung `#64748B`; dark navy
  gelap (bukan hitam pekat) latar `#0B1220`, permukaan `#111C2E`.
  Font alternatif personal: Plus Jakarta Sans (ramah/marketing),
  IBM Plex Sans (teknis/engineering). Navy utama dokumen/kop
  desain D tetap `#0B2A4A`; kop dokumen selalu Inter resmi.
- Style: kartu radius 14px, input/tombol radius 11px tinggi
  44–48px, badge pill min 26px, bayangan sangat tipis di Light
  (`0 8px 24px rgba(15,23,42,.06)`) dan tanpa bayangan berat di
  Dark, garis 1px lebih penting daripada shadow, judul semibold,
  label form 13px semibold, angka tabular (`tnum`) untuk uang,
  tanggal, jam, dan nomor dokumen, tabel header navy angka kanan,
  fokus ring aksen. Token di `app/globals.css` (`--gtg-*`),
  komponen bersama di `components/ui.tsx`.
- Status: hijau = lunas/selesai, kuning = DP/menunggu, biru = proses,
  merah = belum lunas/terlambat/batal. Papan pekerjaan: Menunggu
  kuning, Proses biru, Selesai hijau.
- Mobile: target sentuh ≥48px, input 16px (anti zoom iOS), safe-area,
  form full-screen, tombol simpan sticky, hamburger + drawer.
- Tema personal Profil akun (font + mode + palet) hanya chrome aplikasi;
  warna dokumen/kop/email di atas tidak ikut berubah. Menu konsep
  Pembayaran/Audit & Backup wajib berlabel KONSEP dan
  tidak boleh tampak seperti fitur aktif.
- Mockup yang disetujui Diyan harus sampai live persis layout-nya;
  bandingkan visual sebelum dinyatakan selesai. Screenshot Diyan adalah
  bukti visual utama; perbaiki akar struktural di semua halaman, bukan
  gejala yang terlihat saja.

### 12.3 Aturan bisnis
- Nomor invoice melanjutkan INV/00091; jangan reset penomoran.
- Garansi jasa bawaan usaha 7 hari (catatan kaki bisa diatur); garansi
  per item hanya tampil bila kolomnya diisi.
- Harga katalog bisa disesuaikan per transaksi tanpa mengubah katalog.
- Pelanggan berriwayat tidak dihapus, dinonaktifkan.
- Hapus pengguna wajib ketik `DELETE`.
- Dokumen bertanda tangan terkunci: nama/perusahaan beku, tanda tangan
  kedua tidak bisa menimpa.
- Satu bot Telegram `@gtgcomputer_bot` untuk semua; tidak dihapus.
- Jatuh tempo invoice baru selalu +7 hari dari tanggal terbit, manual
  maupun dari RAB, kecuali Diyan mengubahnya di editor.
- Satuan item mengikuti katalog saat dipilih, tetapi boleh diubah
  manual per invoice; mengubah katalog sesudahnya tidak mengubah
  invoice lama.
- Kategori/satuan master yang masih dipakai tidak boleh dihapus;
  nonaktifkan. Rename memperbarui pemakai.
- Username/password hanya di Catatan Rahasia, tidak di Catatan Umum,
  catatan dokumen, WhatsApp, atau email.
- Email dokumen tahap ini berisi tautan, bukan lampiran PDF.
- Jangan mengarang harga, testimoni, statistik, promo, jam, rating,
  atau data pelanggan. Konten contoh/demo wajib berlabel fiktif.
- Jasa ke pelanggan ditulis dari manfaat, bukan nama alat
  (n8n/Vercel/9router tidak disebut ke pelanggan).

---

## 13. Print dan Unduh Dokumen

Berlaku Invoice, RAB, Tanda Terima (layar pratinjau, tautan publik,
Print browser, Unduh = simpan PDF lewat dialog yang sama). CSS-nya di
`app/globals.css` (`.print-area`, `.doc-sheet`, `.doc-fit-1..3`) —
**jangan utak-atik tanpa uji print**, riwayatnya panjang:

- Perbaikan live 18 Des 2026: dokumen panjang mengalir 2+ halaman,
  kepala tabel berulang, blok total/ketentuan/penutup/tanda tangan
  tidak terpotong; dokumen sedikit lebih penuh dirapatkan otomatis
  3 tingkat agar pas 1 halaman A4 (huruf isi minimum 12,5px,
  keterangan minimum 10,5px); jauh lebih penuh kembali ukuran normal
  dan mengalir multi-halaman.
- Lembar pas tengah: margin dalam kiri-kanan 13mm; penyebab lama
  tidak tengah adalah padding leluhur `.print-area`, kini dinolkan saat
  print dan `@page { margin: 0 }` di tingkat atas. Hasil uji Chromium:
  RAB 2 item tepat 1 A4 (kiri 13,0mm kanan 12,9mm), RAB 24 item
  multi-halaman tanda tangan utuh, invoice A5 tepat A5.
- Invoice mendukung A4 dan A5; RAB/Tanda Terima A4.
- Setting print Diyan: reload halaman dulu; kertas A4 (A5 untuk
  invoice A5), Portrait, Scale 100% (**bukan** Fit to page), Margins
  Default/None (bukan Minimum/Custom), Background graphics menyala,
  Headers and footers mati.
- Layar ≠ print: selalu verifikasi Print Preview/Unduh untuk tiap jenis
  dokumen sesudah mengubah template/CSS dokumen.
- Pratinjau sticky (**Live**, 22 Desember 2026):
  editor dan detail Invoice/RAB/Tanda Terima memakai
  `components/DocumentPreviewPane.tsx`. Di desktop layar lebar
  (`xl` ke atas, dua kolom) kolom pratinjau lengket di bawah header
  aplikasi dan lembar yang lebih tinggi dari layar di-scroll di
  dalam kolomnya sendiri (batas tinggi layar, kepala pratinjau/
  tombol Print-Unduh tetap terlihat), jadi dokumen tetap terlihat
  saat formulir/panel di sebelahnya di-scroll. Di HP pratinjau
  mengalir normal di bawah formulir, tidak lengket, tanpa scroll
  sendiri. Skala pratinjau hanya urusan layar: lembar diskalakan
  mengikuti lebar kolom oleh `SheetStack`. Print/Unduh tidak
  berubah — tetap A4 persis dari CSS print (ukuran mm); pembungkus
  sticky direset statis tanpa batas tinggi saat cetak, termasuk
  reset `max-height` leluhur `.print-area` di `globals.css`.
  Tautan publik pelanggan tidak memakai pembungkus ini.

---

## 14. Tanda Tangan Elektronik + PIN

- Tiap dokumen (invoice/RAB/tanda terima) punya PIN 6 angka otomatis.
  PIN hanya untuk tanda tangan (dan rincian bot Telegram); **melihat
  dokumen dari tautan tidak perlu PIN**.
- Alur: buka tautan → Tanda Tangan → masukkan PIN → gambar tanda tangan
  + nama terang + centang persetujuan → terkunci permanen; gambar,
  nama, perusahaan/tempat beku, dan waktu tampil di dokumen, publik,
  Print/PDF. RAB berubah status **Disetujui**.
- PIN salah 5 kali → terkunci 15 menit (penghitung sama dengan bot
  Telegram). Admin bisa Ganti PIN untuk membuka.
- PIN dikirim ke pelanggan lewat pesan WhatsApp bersama tautan.
- PIN dan gambar tanda tangan tidak pernah masuk cache browser data
  terakhir, dan tidak ikut RPC publik sebelum ditandatangani.

---

## 15. Bot Chat AI dan Bot Telegram

### 15.1 Bot chat website (GTG AI)
- Widget `public/gtg-bot-widget.js` dipasang di gtg.my.id; API
  `POST /api/bot/chat` (CORS dibatasi `BOT_ALLOWED_ORIGINS`).
- Mesin aturan/menu di `lib/bot/engine.ts`: Layanan / Harga / Booking /
  Cek Status (kode + PIN) / FAQ / WA; **Menu Utama selalu ada**.
  Bahasa Indonesia + Inggris.
- Pertanyaan bebas yang tidak dikenali aturan dijawab model AI lewat
  `lib/bot/ai.ts` (OpenAI-compatible; terbukti model `openrouter/free`
  persis, env diisi Diyan di Vercel). Tanpa env AI, diarahkan ke WA.
- Booking tersimpan di `bot_bookings` + notifikasi Telegram ke Diyan
  (`TELEGRAM_OWNER_CHAT_ID`).
- Pengaturan di `/bot-ai` (admin): persona, sapaan, FAQ ID/EN, sampai
  30 tanya-jawab custom, tersimpan di `app_settings` kunci `bot_config`;
  ada tombol uji model (`/api/bot/ai-test`). Paket persona 12 pertanyaan
  pernah disiapkan, pilihan Diyan belum tercatat.
- Nomor WA bisnis di bot: `6285738127969` (website/script). Nomor WA
  usaha lain 08561630990 dipakai di konteks berbeda; jangan tertukar.

### 15.2 Bot Telegram pelanggan
- Panduan pasang lengkap: `docs/telegram-bot.md`. Ringkas: buat bot di
  @BotFather → jalankan `supabase/telegram-bot.sql` → isi env Telegram
  di Vercel → Redeploy → POST `/api/telegram/setup` dengan header
  rahasia → tes. Kesehatan: buka `/api/telegram/webhook`, harus
  `bot_configured: true` dan `service_key_configured: true`.
- Pelanggan membuka kode acak dokumen + PIN yang sama dengan tanda
  tangan; hanya ringkasan status (tanpa alamat/nomor HP/data sensitif);
  tombol Cek Lagi / Riwayat / Info Pembayaran / Setujui / Lihat
  Dokumen / Hubungi via WhatsApp; notifikasi otomatis saat
  status/estimasi/pembayaran berubah; sesi 90 hari; `/stop` berhenti.
- Bot hanya membaca database; perubahan tetap dari aplikasi.
- Status: aktif dan teruji Diyan 14 Des 2026. Webhook secret pernah
  tampil di chat → **ganti di Vercel + pasang ulang webhook** (belum
  terkonfirmasi). Tautan cek dinilai sangat panjang; usulan tombol/QR/
  kode pendek belum diputuskan.

---

## 16. Backup dan Restore

- Backup Supabase terenkripsi lewat **PC Diyan**
  (`C:\Users\DS\gtg-vibe-coding\backup-supabase\`, Task Scheduler Senin
  03.00 + saat login bila terlewat): `pg_dump` skema public/auth/storage
  (metadata; **isi file Storage tidak ikut**) → enkripsi OpenSSL
  AES-256-CBC + PBKDF2 → upload ke repo **private** `gtgcomputer/backup`
  (file `backups/gtg-YYYY-MM-DD.sql.enc` + English Mastery), retensi
  8 file, notifikasi Telegram. Terbukti jalan 14 Des 2026 (backup lokal
  sukses + dua file `.sql.enc` terupload ukuran cocok). Satu arah
  PC → GitHub, bukan sinkron dua arah.
- Keputusan Diyan: **PC saja**. Jangan menghidupkan lagi GitHub Actions
  backup database, dan jangan backup data usaha ke repo publik.
- Passphrase dan kredensial diisi Diyan sendiri di PC; token GitHub
  fine-grained tersimpan di file PC (lokasi saja yang dicatat, nilai
  tidak pernah dicetak).
- Restore: unduh `.sql.enc` → dekripsi OpenSSL (passphrase diminta saat
  perintah jalan, jangan ditulis di perintah/chat) → `psql` URI Session
  pooler project tujuan → cek login admin, dokumen, tautan publik, bot.
  File Storage (bukti pembayaran/foto) tidak kembali dari backup
  database; pindah project Supabase perlu salin file terpisah. Bila
  backup dari sebelum SQL perusahaan/tempat, jalankan ulang file itu
  sesudah restore. Hapus `.sql` polos sesudah selesai. Uji restore ke
  project kosong terpisah dulu, jangan langsung produksi.
- Verifikasi backup: file `.sql.enc` Senin terakhir ada dan ukurannya
  wajar; sesekali uji dekripsi tanpa restore.

---

## 17. Menjalankan Lokal, Build, Typecheck

```bash
cd ~/workspace/gtg-kerja-app   # salinan lokal Muse; di PC Diyan sesuaikan folder clone
npm install
cp .env.example .env.local     # isi nama env Bab 7; kosong = mode demo
npm run dev                    # http://localhost:3000
npm run typecheck              # tsc --noEmit, wajib bersih
npm run build                  # next build, wajib lulus sebelum push
npm run start                  # menjalankan hasil build
```

Aturan: typecheck + build harus lulus sebelum menyatakan fitur selesai
atau meminta izin push. Mode demo (tanpa env Supabase) untuk uji UI;
fitur database/RLS/RPC hanya terbukti di Supabase asli + halaman live.

---

## 18. Deploy: GitHub dan Vercel

1. Ubah kode → `npm run typecheck` + `npm run build` lulus.
2. Minta persetujuan Diyan untuk push (tugas per tugas).
3. Push ke GitHub `diyansantoso/gtg` branch `main` (akun `gtgcomputer`
   terhubung; Diyan tidak perlu login ulang untuk jalur push ini).
4. Vercel build + deploy otomatis. Service worker versi baru mengikuti
   commit; cache lama di HP dibersihkan otomatis.
5. Verifikasi live: halaman terkait HTTP 200 **dan** isi/tampilan benar
   (bundle memuat label baru, screenshot bila perlu). HTTP 200 saja
   tidak cukup.
6. Bila fitur butuh SQL: Diyan menjalankan SQL di Supabase (Bab 19)
   dengan langkah bernomor dari kita; fitur dirancang aman sebelum SQL
   jalan, tetapi penyimpanan permanen baru terbukti sesudah SQL +
   uji simpan.
7. Bila env var berubah: Diyan isi di Vercel → Redeploy → verifikasi.

Install domain baru (data tidak pindah): import repo ke Vercel → isi
env → tambah domain + DNS CNAME ke Vercel (DNS only di Cloudflare) →
Supabase Site URL/Redirect domain baru → pasang ulang webhook Telegram
ke domain baru → tautan publik lama tetap domain lama, kirim ulang WA
bila perlu; APK TWA perlu APK baru keystore sama + assetlinks.
Detail langkah di `docs/DOKUMENTASI-SISTEM-GTG-COMPUTER.md` Bab 7.

---

## 19. Urutan SQL

Semua file di `supabase/` idempoten (aman dijalankan ulang) **kecuali
peringatan urutan di bawah**. Cara menjalankan: Supabase project **gtg**
→ SQL Editor → New query → tempel **seluruh** isi file → Run. Bila
muncul peringatan "Potential issues", pilih **Run and enable RLS**.

### 19.1 Install baru (database kosong)
Jalankan `supabase/schema.sql` sekali — per 22 Desember 2026 isinya
sudah memuat gabungan aditif fitur aplikasi termasuk sapaan, master
katalog, satuan invoice, catatan terenkripsi, email pelanggan/riwayat,
dan Logo Usaha — lalu `traffic-gtg.sql` terpisah untuk dashboard
traffic, file fitur yang lebih baru dari schema bila ada, dan
**terakhir di antara SQL dokumen**
`pelanggan-perusahaan-tempat.sql` bila versi RPC publik perlu
memastikan perilaku perusahaan/tempat. Jangan menjalankan SQL dokumen
lama sesudahnya.
Daftar akun pemilik lalu jadikan admin:

```sql
update public.profiles set role = 'admin', approval_status = 'aktif', is_active = true
where email = 'email-anda@contoh.com';
```

### 19.2 Urutan dependensi file fitur (database yang sudah jalan)
Urutan logis bila harus menjalankan dari awal per fitur:

1. `schema.sql` — skema dasar gabungan (tabel inti, RLS awal, RPC publik).
2. `rab.sql` — tabel RAB + RPC publik RAB.
3. `tanda-tangan-pin.sql` — PIN + tanda tangan invoice/RAB.
4. `garansi-per-item.sql` — garansi per item produk/jasa/invoice/RAB.
5. `proses-kerja.sql` — status proses/batal + waktu mulai/selesai.
6. `pengaturan-cap-pembayaran.sql`, `kop-custom.sql` — kunci
   pengaturan (opsional; aplikasi membuat kunci sendiri).
7. `logo-upload.sql` — logo kop di tautan publik (memperbarui RPC publik).
8. `tanda-terima.sql` — tabel tanda terima + RPC + tanda tangan.
9. `tanda-terima-alur.sql` — riwayat status.
10. `tanda-terima-estimasi.sql` — riwayat estimasi & berita.
11. `telegram-bot.sql` — sesi bot Telegram.
12. `bot-chat.sql` — tabel bot chat website.
13. `keamanan-pendaftaran-sekali-jalan.sql` — gabungan persetujuan
    admin + saklar pendaftaran + pembersihan policy lama
    (menggantikan `pendaftaran-approval.sql` + `pendaftaran-saklar.sql`;
    jangan jalankan versi lama sesudahnya).
14. `teknisi-dokumen-sendiri.sql` — batas data teknisi (versi terkoreksi).
15. `teknisi-pelanggan-profil.sql` — pelanggan sendiri + profil teknisi.
16. `pelanggan-berbagi-teknisi.sql` — berbagi pelanggan ke teknisi.
17. **`pelanggan-perusahaan-tempat.sql` — PALING TERAKHIR di antara SQL
    fitur dokumen.** Sudah dijalankan Diyan 19 Desember 2026.
    **Jangan suruh menjalankan lagi, dan jangan menjalankan ulang SQL
    dokumen lama (logo-upload, tanda-tangan-pin, tanda-terima,
    garansi-per-item, rab) sesudahnya** karena file lama menimpa RPC
    `get_public_*`/`sign_document` ke versi tanpa perusahaan/tempat.
18. `traffic-gtg.sql` — dashboard traffic (live 20 Desember 2026).
    Idempoten dan tidak menyentuh RPC dokumen, jadi aman dijalankan
    ulang kapan pun; versi 20 Desember 2026 (kolom browser/os/
    ip_address/screen_*) wajib dijalankan ulang sekali agar
    ringkasan per perangkat terisi; versi daftar per pengunjung
    20 Desember 2026 malam (`visitors_today_list` di RPC) juga
    wajib dijalankan ulang sekali agar daftar per sesi terisi.
19. `produk-kategori-satuan.sql` — master kategori & satuan produk
    yang dikelola admin (tambah/edit/hapus/urutan/aktif-nonaktif).
    Idempoten, tidak menyentuh RPC dokumen, aman dijalankan sesudah
    `pelanggan-perusahaan-tempat.sql`. **Sudah dijalankan Diyan 22 Desember 2026** (file gabungan
    sapaan + produk + jasa, sukses).
20. `jasa-kategori-satuan.sql` — master kategori & satuan jasa
    yang dikelola admin (tambah/edit/hapus/urutan/aktif-nonaktif).
    Idempoten, tidak menyentuh RPC dokumen, aman dijalankan sesudah
    `pelanggan-perusahaan-tempat.sql`, boleh sebelum/sesudah
    `produk-kategori-satuan.sql`. **Sudah dijalankan Diyan 22 Desember 2026** (file gabungan
    sapaan + produk + jasa, sukses).
21. `pelanggan-sapaan.sql` — kolom `clients.salutation`
    (Bapak/Ibu/Kak/Bapak/Ibu, bawaan Bapak/Ibu) untuk sapaan
    WhatsApp. Idempoten, tidak menyentuh RPC dokumen, aman
    dijalankan sesudah `pelanggan-perusahaan-tempat.sql`.
    **Sudah dijalankan Diyan 22 Desember 2026** (file gabungan
    sapaan + produk + jasa, sukses).
22. `invoice-item-satuan.sql` — kolom `invoice_items.unit`
    (satuan per item invoice mengikuti katalog Produk/Jasa) +
    RPC `get_public_invoice` ikut membawa `unit` (perilaku
    perusahaan/tempat + tanda tangan dipertahankan). Idempoten,
    wajib sesudah `pelanggan-perusahaan-tempat.sql`; jangan
    menjalankan ulang SQL dokumen lama sesudahnya. **Sudah
    dijalankan Diyan 22 Desember 2026** dalam gabungan satuan item
    invoice + Catatan Rahasia + Catatan Umum. Invoice lama yang
    disimpan sebelum SQL dengan satuan selain `unit` perlu edit +
    simpan ulang.
23. `pelanggan-catatan-rahasia.sql` — tabel `client_secret_notes`
    Catatan Rahasia khusus admin (ciphertext saja, RLS tanpa
    policy). Idempoten, tidak menyentuh RPC dokumen. **Sudah
    dijalankan Diyan 22 Desember 2026** dalam gabungan satuan
    invoice + catatan; `CLIENT_SECRET_NOTES_KEY` juga sudah dibuat.
    Redeploy/uji nyata sesudah env belum terkonfirmasi.
24. `pelanggan-catatan-umum.sql` — tabel `client_general_notes`
    Catatan Umum terenkripsi (ciphertext saja, RLS tanpa policy,
    API server cek hak akses pelanggan). Idempoten, tidak
    menyentuh RPC dokumen, kunci env yang sama dengan nomor 23.
    **Sudah dijalankan Diyan 22 Desember 2026** dalam gabungan yang
    sama.
25. `pelanggan-email.sql` — kolom `clients.email` (opsional,
    tujuan kirim dokumen) + tabel `document_email_sends`
    riwayat kirim email (RLS tanpa policy, hanya API server).
    Idempoten, tidak menyentuh RPC dokumen. Aktivasi kirim email
    juga wajib isi env `SMTP_*` + `EMAIL_FROM` di Vercel +
    redeploy (Bab 10.8). **Sudah dijalankan Diyan 22 Desember
    2026** dalam gabungan email + logo. Env SMTP belum
    terkonfirmasi lengkap.
26. `logo-pengaturan.sql` — memastikan kunci
    `app_settings.logo_image` untuk Logo Usaha di Pengaturan.
    Idempoten, tidak menimpa RPC publik. **Sudah dijalankan Diyan
    22 Desember 2026** dalam gabungan email + logo. Aplikasi memakai
    logo bawaan sebelum nilai logo ada; jangan jalankan ulang
    `logo-upload.sql` lama sesudah SQL dokumen terbaru.
27. `pelanggan-sapaan-master.sql` — master sapaan pelanggan
    `client_salutations` yang dikelola admin, melepas batas empat
    nilai lama menjadi batas panjang 60 karakter, seed
    Bapak/Ibu/Kak/Bapak/Ibu + nilai pelanggan existing, RLS baca
    akun aktif/kelola admin, dan RPC publik RAB/Invoice/Tanda
    Terima ikut membawa `client_salutation` dengan perilaku
    perusahaan/tempat, tanda tangan, satuan invoice, dan riwayat
    tanda terima dipertahankan. Idempoten; wajib sesudah
    `pelanggan-perusahaan-tempat.sql`; jangan menjalankan ulang
    SQL dokumen lama sesudahnya. **Lokal 22 Desember 2026, belum
    dijalankan Diyan dan belum push/deploy.**
28. `pelanggan-umum-jadwal.sql` — kolom resmi
    `schedules.guest_name` + `schedules.guest_whatsapp` untuk
    Pelanggan Umum Jadwal, migrasi label lama dari catatan ke
    kolom itu, catatan dibersihkan. Idempoten, mandiri (tidak
    bergantung SQL fitur lain, cukup tabel `schedules` ada).
    Aplikasi aman sebelum SQL ini: data berlabel di catatan +
    notice di form. Detail Bab 27.20.

### 19.3 Aturan SQL baru
- SQL fitur baru wajib: idempoten, aditif (tidak menghapus/mengubah
  tabel sistem lain, termasuk tabel `laporan_*` dan panel admin lama),
  komentar kepala file Bahasa Indonesia berisi cara jalan + urutan,
  dan bila memperbarui RPC publik/tanda tangan wajib **mempertahankan**
  perilaku perusahaan/tempat dari file terakhir.
- Aplikasi harus tetap jalan sebelum SQL baru dijalankan (kolom
  opsional, pesan jelas), karena Diyan yang menjalankan SQL manual.

---

## 20. Cara Menambah Fitur dengan Aman

1. **Baca dulu:** dokumen ini, `lib/types.ts`, bagian `lib/store.tsx`
   terkait, halaman/komponen modul terkait, SQL terkait. Jangan
   menulis ulang yang sudah ada.
2. **Rencana/mockup dulu** untuk perubahan tampilan/alur: Diyan cek →
   setuju → kerjakan. Label persis dari Diyan; jangan rename lain.
3. **Data:** tambah kolom/tabel lewat SQL idempoten baru (Bab 19.3);
   tipe TypeScript kolom baru dibuat opsional agar aplikasi aman
   sebelum SQL jalan; RLS mengikuti pola Bab 8.2 (admin semua, teknisi
   buatannya, publik hanya RPC token).
4. **Mutasi** lewat `lib/store.tsx` agar penjaga peran dan cache
   konsisten; jangan query Supabase acak dari komponen.
5. **Secret** hanya di API route server + env var baru dicatat namanya
   di `.env.example` dan Bab 7 dokumen ini (tanpa nilai).
6. **UI:** ikuti pola menu/model tampilan/form HP yang ada; target
   sentuh ≥48px, input 16px, hamburger+drawer; sweep semua permukaan
   yang terkena (daftar, detail, editor, publik, Print/Unduh, WA, bot)
   bukan satu tempat saja.
7. **Verifikasi:** `npm run typecheck`, `npm run build`, uji manual
   Bab 21, bandingkan mockup vs hasil. Laporkan jujur bagian yang
   belum teruji.
8. **Push/deploy** hanya sesudah Diyan setuju; sesudah live verifikasi
   halaman + isi, lalu perbarui dokumen ini dan catatan status.

---

## 21. Checklist Uji Manual (HP / Desktop / Print)

Jalankan sesudah update besar, restore, atau pindah domain. Tandai
yang benar-benar diuji; jangan mengklaim yang belum.

**Auth & peran**
- [ ] Login admin; Beranda angka wajar.
- [ ] Daftar akun uji → layar Selamat Datang menunggu, tanpa menu/data.
- [ ] Admin aktifkan sebagai Teknisi → aplikasi terbuka.
- [ ] Teknisi: data admin tidak terlihat; buat invoice/produk/pelanggan
      sendiri terlihat; Pengaturan hanya nama + kata sandi.
- [ ] Pelanggan dibagikan tampil untuk teknisi; Hanya Admin tidak.
- [ ] Saklar pendaftaran ditutup → /daftar tertutup; admin tetap bisa
      tambah pengguna. Hapus pengguna wajib ketik DELETE.

**Dokumen**
- [ ] Pelanggan: simpan nama orang + perusahaan/tempat, buka lagi
      tersimpan, tampil nama besar + tempat kecil di daftar/dropdown.
- [ ] RAB: buat → WA ke diri sendiri → publik tanpa PIN → tanda tangan
      PIN → Disetujui → Jadikan Invoice; ubah perusahaan pelanggan,
      dokumen bertanda tangan tidak berubah.
- [ ] Invoice: pembayaran DP → lunas, bukti upload, stempel LUNAS,
      pesan WA tanpa status pembayaran.
- [ ] Tanda terima: naikkan tiap status, WA tautan sama tiap tahap,
      Update Estimasi beralasan tercatat, riwayat tampil di publik.
- [ ] PIN salah 5x terkunci 15 menit; Ganti PIN membuka.

**Print/Unduh** (setting Bab 13)
- [ ] RAB/Invoice/Tanda Terima item sedikit: tepat 1 A4, pas tengah,
      tanda tangan utuh, kop benar, `WA: nomor` tanpa ikon.
- [ ] Dokumen item banyak: multi-halaman rapi, kepala tabel berulang,
      penutup utuh di lembar terakhir.
- [ ] Invoice A5 tepat A5. Unduh PDF sama dengan Print Preview.

**HP & desktop**
- [ ] HP: hamburger+drawer, menu bawah, form full-screen, kolom
      terakhir tidak tertutup bar Simpan, tidak ada overflow.
- [ ] Desktop: papan pekerjaan drag antar-kolom, tabel tidak pecah.
- [ ] Buka aplikasi dua kali di HP: kedua lebih instan, data segar.

**Fitur 22 Desember 2026**
- [ ] Pelanggan: admin tambah sapaan custom, rename, urutan,
      aktif/nonaktif; hapus yang masih dipakai ditolak; pilih sapaan
      custom, simpan, buka lagi; WA/email dan penerima
      RAB/Invoice/Tanda Terima memakai sapaan + nama + tempat;
      tanda tangan tetap nama bersih.
- [ ] Produk/Jasa: tambah kategori/satuan, rename, urutan,
      aktif/nonaktif; hapus yang masih dipakai ditolak; teknisi
      hanya membaca master.
- [ ] Invoice: pilih produk/jasa, satuan mengikuti katalog; ubah
      manual; simpan/buka lagi; tampil editor/publik/Print/Unduh.
- [ ] Invoice manual dan dari RAB: tanggal terbit hari ini, jatuh
      tempo +7 hari, dapat diubah manual.
- [ ] Ketentuan pembayaran dan Pengaturan dasar: bank/nomor/atas
      nama terisi, dapat diedit, tersimpan sesudah refresh.
- [ ] Catatan Umum: simpan/buka lagi; teknisi berhak membaca,
      teknisi penerima berbagi tidak dapat mengedit.
- [ ] Catatan Rahasia: tambah akses, Salin Username/Password
      terpisah, Lihat/Sembunyikan, terkunci sesudah simpan, Edit
      meminta password admin, Hapus meminta password + `HAPUS`.
- [ ] Email: env SMTP lengkap + redeploy; kirim RAB/Invoice/Tanda
      Terima ke email sendiri; pengirim it@gtg.my.id, tidak spam,
      logo/desain/PIN/tautan benar, riwayat tercatat.
- [ ] Logo Usaha: unggah, pratinjau, simpan, refresh; cek aplikasi,
      kop A/C, publik, Print/Unduh, email; hapus kembali bawaan.
- [ ] Traffic: kunjungan HP gtg.my.id muncul online, ringkasan
      browser/OS/IP/negara/layar dan daftar per sesi terisi, filter/
      sortir bekerja, timestamp terus bergerak.

**Bot**
- [ ] Bot chat gtg.my.id: menu, harga, booking, cek status, pertanyaan
      bebas AI, Menu Utama selalu ada.
- [ ] Bot Telegram: tautan dari WA → PIN → ringkasan; ubah status →
      notifikasi masuk; `/stop` berhenti.

**Lainnya**
- [ ] Backup `.sql.enc` terakhir terverifikasi sebelum perubahan besar.
- [ ] Ping anti-pause terakhir sukses.

---

## 22. Troubleshooting Umum

| Gejala | Penyebab & langkah |
|---|---|
| Aplikasi menampilkan data contoh | Env Supabase kosong → mode demo. Isi `NEXT_PUBLIC_SUPABASE_URL` + anon key, Redeploy. |
| Akun baru bisa lihat data | SQL keamanan pendaftaran belum aktif. Jalankan `keamanan-pendaftaran-sekali-jalan.sql` (Run and enable RLS), uji ulang akun menunggu. |
| Kolom perusahaan/tempat tidak tersimpan | SQL `pelanggan-perusahaan-tempat.sql` belum jalan di database itu, atau RPC tertimpa SQL lama. Di produksi SQL sudah dijalankan Diyan 19 Des 2026 — **jangan suruh rerun**; minta screenshot hasil simpan/error dulu. Data lama memang tidak berubah otomatis. |
| Perusahaan/tempat hilang di tautan publik | RPC publik tertimpa versi lama. Perbaiki dengan SQL baru yang mempertahankan perilaku file terakhir, bukan rerun membabi buta. |
| Bot chat diam untuk pertanyaan bebas | Cek env `BOT_AI_*`; model harus persis `openrouter/free` (titik dua salah pernah membuat diam); base URL harus HTTPS publik; uji lewat `/bot-ai`. |
| Bot Telegram tidak membalas | Buka `/api/telegram/webhook`: `bot_configured`/`service_key_configured` harus true. Env berubah → Redeploy → pasang ulang webhook `/api/telegram/setup`. |
| Print terpotong/tidak tengah/2 halaman | Reload dulu; setting Bab 13 (Scale 100%, bukan Fit; Margins Default/None; Background graphics on; Headers/footers off). Minta screenshot Print Preview sebelum mengubah CSS. |
| Tampilan lama sesudah deploy | Service worker/cache: tutup-buka aplikasi, atau Pengaturan → Bersihkan Cache. |
| Email konfirmasi mengarah domain salah | Supabase Authentication → URL Configuration Site URL + Redirect `https://it.gtg.my.id/**`. |
| Supabase project pause | Buka dashboard Supabase → Resume; ping anti-pause 48 jam menjaga sesudahnya. Data tidak hilang saat pause. |
| Stok tidak berkurang | Produk `track_stock` mati, atau trigger stok belum ada (schema belum lengkap). Cek saklar produk dulu. |
| Sapaan/kategori/satuan tidak tersimpan | Di produksi SQL gabungan sapaan+produk+jasa sudah sukses 22 Des 2026; jangan rerun membabi buta. Periksa screenshot error, peran admin, dan apakah data lama memang belum diedit. |
| Satuan invoice kembali `unit` | Invoice mungkin disimpan sebelum SQL satuan; edit + simpan ulang. Periksa item dipilih dari katalog dan dropdown Satuan sebelum simpan. |
| Catatan Rahasia/Umum tidak bisa dibuka | SQL sudah jalan dan kunci sudah dibuat; periksa redeploy sesudah env, jangan ganti `CLIENT_SECRET_NOTES_KEY`. Kunci berubah membuat ciphertext lama tidak terbaca. |
| Email tidak terkirim/pengirim salah | Env SMTP belum terkonfirmasi lengkap. Periksa nama env Bab 7, App Password, Send mail as it@gtg.my.id, redeploy, riwayat error, folder spam. Jangan kirim password ke chat. |
| PIN email tidak ada tombol Copy code | Normal; deteksi Gmail otomatis dan tidak dijamin. PIN tetap besar terpisah untuk salin manual. |
| Logo email/avatar Gmail berbeda | Logo isi email adalah CID dari Pengaturan/bawaan. Logo bulat daftar Gmail adalah avatar/BIMI pengirim dan tidak berubah hanya dengan Logo Usaha. |
| Traffic kosong/membeku | Periksa tracker widget, respons API `no-store`, cache-buster, SQL traffic versi terbaru, dan event uji benar-benar tampil serta timestamp bergerak. HTTP 200 saja tidak cukup. |
| Teknisi melihat data admin | RLS batas teknisi belum aktif: urutan SQL Bab 19 langkah 13–16; uji dengan akun teknisi asli, bukan hanya menu tersembunyi. |

---

## 23. Batasan: Jangan Dilakukan

1. Jangan menulis/mengirim secret apa pun ke chat, dokumen, repo, atau
   log. Jangan meminta Diyan mengirim token/API key/password ke chat.
2. Jangan membuat data pelanggan/keuangan publik; jangan backup ke
   repo publik; jangan matikan RLS untuk "memudahkan".
3. Jangan menjalankan ulang SQL dokumen lama sesudah
   `pelanggan-perusahaan-tempat.sql`, dan jangan menyuruh Diyan
   menjalankan ulang file itu (sudah jalan 19 Des 2026).
4. Jangan menghapus/mengganti bot `@gtgcomputer_bot`; satu bot untuk
   semua kebutuhan GTG.
5. Jangan commit/push/deploy/SQL produksi tanpa persetujuan Diyan pada
   tugas itu. Jangan restore backup langsung ke produksi untuk uji.
6. Jangan rename label di luar yang disebut Diyan; jangan memendekkan
   label deskriptif. Tombol tetap **Print**/**Unduh**, kontak tetap
   `WA: nomor`.
7. Jangan mengarang harga/testimoni/statistik/data pelanggan; konten
   contoh berlabel fiktif.
8. Jangan mengubah tanda tangan/kop/print CSS tanpa uji Print Preview
   semua jenis dokumen (Bab 13).
9. Jangan menghidupkan GitHub Actions backup database (keputusan PC
   saja) dan jangan menjalankan script setup VPS di VM Muse.
10. Jangan mengklaim fitur live/teruji hanya dari build lulus atau
    HTTP 200; sebut persis yang sudah dan belum diverifikasi.
11. Salin Pesan WhatsApp/Salin PIN sudah live 31 Desember 2026
    (Bab 27.23). Jangan membangun label jatuh tempo dari mockup
    tanpa keputusan baru Diyan.
12. Jangan mengganti `CLIENT_SECRET_NOTES_KEY` untuk "mencoba"; kunci
    lama wajib dipertahankan selama catatan lama masih dibutuhkan.
13. Jangan menjanjikan tombol Copy code Gmail, avatar/BIMI, atau
    pengiriman email produksi sebelum uji nyata membuktikannya.

---

## 24. Status Terverifikasi vs Belum Terkonfirmasi

Per **22 Desember 2026**. "Terverifikasi" berarti ada bukti live,
build, bundle, SQL/env yang dinyatakan Diyan, atau uji tercatat.
"Belum terkonfirmasi" berarti belum ada bukti uji nyata yang cukup;
jangan mengklaim selesai penuh.

### 24.1 Matriks status fitur terbaru

| Fitur | Kode live | SQL produksi | Env/aktivasi | Uji nyata |
|---|---|---|---|---|
| Nama pelanggan + perusahaan/tempat | Live 19 Des 2026, commit `0c04d515` | Sudah dijalankan Diyan 19 Des 2026 | Tidak ada env baru | Simpan ber-perusahaan, screenshot, tanda tangan/publik/print belum terkonfirmasi |
| Traffic real-time + ringkasan browser/OS/IP/negara/layar | Live 20 Des 2026 | SQL awal/ringkasan pernah disiapkan; rerun versi per pengunjung belum dinyatakan | `TRAFFIC_HASH_SALT` opsional | Diyan berkata tampilan "sudah sip"; daftar per sesi terisi dari HP belum terkonfirmasi |
| Template WhatsApp salam waktu + sapaan | Live 22 Des 2026, commit `02ea53b` | SQL sapaan sukses dalam gabungan sapaan+produk+jasa | Tidak ada env baru | Simpan sapaan dan kirim WA nyata belum dinyatakan |
| Kelola Kategori & Satuan Produk | Live 22 Des 2026, commit `68b7935`; panel modal profesional live 22 Des 2026 | SQL produk sukses dalam gabungan yang sama; panel baru tanpa SQL baru | Tidak ada env baru | Uji kelola nyata dan visual panel baru belum dinyatakan |
| Kelola Kategori & Satuan Jasa | Live 22 Des 2026, commit `df65129`; panel modal profesional live 22 Des 2026 | SQL jasa sukses dalam gabungan yang sama; panel baru tanpa SQL baru | Tidak ada env baru | Uji kelola nyata dan visual panel baru belum dinyatakan |
| Satuan item Invoice | Live 22 Des 2026, commit `90d3c48` | SQL sukses dalam gabungan satuan invoice+catatan | Tidak ada env baru | Invoice lama satuan non-`unit` perlu edit+simpan ulang; uji nyata belum dinyatakan |
| Catatan Rahasia + Catatan Umum | Live 22 Des 2026, commit `e1e618e` | Kedua SQL sukses dalam gabungan satuan invoice+catatan | `CLIENT_SECRET_NOTES_KEY` sudah dibuat | Redeploy sesudah env dan uji simpan/salin/edit reauth belum terkonfirmasi |
| Ketentuan pembayaran invoice/RAB | Live 22 Des 2026, commit `273283f` | Tidak ada SQL baru | Rekening dari Pengaturan | Tampil pada screenshot invoice Diyan; uji print menyeluruh belum dinyatakan |
| Pengaturan dasar/pembayaran dapat diedit | Live 22 Des 2026, commit `cab1bf7` | Tidak ada SQL baru | Tidak ada env baru | Refresh/edit/simpan oleh Diyan belum dinyatakan |
| Jatuh tempo invoice dari RAB = manual +7 hari | Live 22 Des 2026, commit `a51c637` | Tidak ada SQL baru | Tidak ada env baru | Invoice berikutnya dari RAB perlu dicek Diyan |
| Kirim dokumen via email | Live 22 Des 2026, commit `05aa4b0` | SQL email+riwayat sukses dalam gabungan email+logo | Env SMTP belum terkonfirmasi lengkap | Pengiriman produksi, pengirim, spam, riwayat belum terkonfirmasi |
| Desain email + logo CID + PIN polos | Live 22 Des 2026, commit `a451aca` | Tidak ada SQL baru | Mengikuti SMTP | PIN belum terdeteksi Gmail pada uji Diyan; desain/logo email nyata mengikuti uji SMTP |
| Logo Usaha di Pengaturan | Live 22 Des 2026, commit `6e9a8ed` | SQL logo sukses dalam gabungan email+logo | Tidak ada env baru | Unggah/simpan/cek semua permukaan belum terkonfirmasi |
| Urutan item Invoice/RAB (seret desktop, panah HP, nomor otomatis) | **Live** | SQL `urutan-item-dokumen.sql` belum dijalankan; sebelum SQL simpan memberi peringatan urutan belum permanen | Tidak ada env baru | Typecheck/build lokal; uji drag/panah/simpan/publik/Print sesudah deploy + SQL |
| Pratinjau dokumen sticky desktop (editor + detail Invoice/RAB/Tanda Terima) | **Live** | Tidak ada SQL | Tidak ada env baru | Typecheck/build lokal; cek visual desktop/HP + Print/Unduh A4 sesudah deploy |
| Salin Pesan WhatsApp + Salin PIN | Live 31 Des 2026, Tahap D (Bab 27.23) | Tidak ada SQL | Tidak ada env | Cek visual HP/desktop + klik salin nyata oleh Diyan |
| Panel Perlu Perhatian + status pelanggan kode+PIN | Live 31 Des 2026, Tahap E (Bab 27.24) | Tidak ada SQL baru; memakai PIN dokumen terhubung | Memakai `SUPABASE_SERVICE_ROLE_KEY` yang sudah ada | Uji kode+PIN nyata + cek visual HP/desktop oleh Diyan; notifikasi Telegram pengingat tertunda beralasan |
| Tampilan tahap 1 Prototype 02 (Shell/Beranda/tema Profil/HP) | Live 22 Des 2026, commit `04657a8` | Tidak ada SQL | Tidak ada env; tema localStorage per akun | Diyan mengecek Pengaturan live; lebar konten dinilai terlalu sempit |
| Lebar konten desktop maksimal 1600px | Live 22 Des 2026, commit `23aeca8` | Tidak ada SQL | Tidak ada env | Typecheck/build; cek visual Diyan sesudah deploy |
| Font/style/warna rekomendasi GTG + ganti font di Pengaturan | **Lokal, belum deploy** | Tidak ada SQL | Tidak ada env; font/mode/palet localStorage per akun | Typecheck/build lokal; cek visual Diyan sesudah deploy |
| Master Sapaan Pelanggan + sapaan penerima dokumen | Live 22 Des 2026 (commit sapaan+grup menu) | SQL `pelanggan-sapaan-master.sql` belum dijalankan | Tidak ada env baru | Typecheck/build; uji kelola, simpan custom, WA/email, publik/Print sesudah SQL+deploy |
| Produk & Jasa satu tab (Semua/Produk/Jasa, label jenis, filter stok) | **Lokal, belum deploy** | Tidak ada SQL; tabel Produk/Jasa tetap terpisah | Tidak ada env baru | Typecheck/build lokal; cek visual desktop/HP sesudah deploy |
| Label lewat jatuh tempo/RAB masa berlaku habis | **Mockup saja, belum dibangun** | Tidak perlu SQL menurut mockup | Tidak ada env | Diyan memilih cukup penjelasan dulu |

### 24.2 Riwayat perubahan penting 19–22 Desember 2026

- **19 Desember 2026:** nama pelanggan dan perusahaan/tempat live;
  SQL dijalankan Diyan. Data lama tidak berubah otomatis.
- **20 Desember 2026:** dashboard Traffic live, lalu ringkasan
  browser/OS/IP/negara/layar dan daftar per pengunjung/sesi dengan
  filter/sortir. Perbaikan cache/no-store membuat data real-time
  bergerak. Diyan berkata "ok sudah sip".
- **22 Desember 2026:** template WhatsApp dirapikan dengan salam
  waktu WITA, sapaan tersimpan, nama + perusahaan/tempat, invoice
  tanpa status pembayaran, tanda tangan tanpa gelar.
- **22 Desember 2026:** master kategori/satuan Produk dan Jasa live;
  SQL gabungan sapaan+produk+jasa dijalankan sukses.
- **22 Desember 2026:** satuan item Invoice mengikuti katalog dan
  dapat diubah manual; SQL gabungan satuan invoice+catatan sukses.
- **22 Desember 2026:** Catatan Rahasia dan Catatan Umum live;
  `CLIENT_SECRET_NOTES_KEY` sudah dibuat Diyan.
- **22 Desember 2026:** ketentuan pembayaran dirapikan dan
  Pengaturan pembayaran lama dibuat ter-prefill/dapat diedit.
- **22 Desember 2026:** jatuh tempo invoice dari RAB disamakan
  dengan invoice manual, tanggal terbit hari konversi +7 hari.
- **22 Desember 2026:** kirim dokumen via email, desain email
  navy-teal, logo inline CID, PIN polos untuk deteksi Gmail, dan
  Logo Usaha di Pengaturan live; SQL gabungan email+logo sukses.
  Env SMTP dan uji kirim produksi belum terkonfirmasi.
- **Belum deploy/dibangun:** Salin Pesan WhatsApp/Salin PIN lokal;
  label jatuh tempo masih mockup atas pilihan Diyan.

### 24.3 Terverifikasi / terbukti

- it.gtg.my.id aktif; invoice mulai INV/00091; push GitHub akun
  `gtgcomputer` bekerja; deploy Vercel otomatis.
- Halaman/bundle fitur live pada matriks 24.1 sudah diverifikasi
  sesudah deploy masing-masing; HTTP 200 tidak dipakai sendirian
  untuk mengklaim uji pengguna.
- Print dokumen diperbaiki live 18 Des 2026 dan teruji Chromium
  (1 A4 pas tengah, multi-halaman utuh, A5 tepat).
- Bot Telegram pelanggan aktif teruji Diyan 14 Des 2026; bot chat
  aturan/menu + AI `openrouter/free` live di gtg.my.id.
- Backup terenkripsi PC → repo private terbukti 14 Des 2026 dan
  file backup 21 Des 2026 tercatat masuk.
- Ping anti-pause gabungan sukses 19 dan 21 Des 2026
  (HTTP 200 GTG COMPUTER dan English Mastery).
- Kontak dokumen `WA: nomor` tanpa ikon terverifikasi di bundle live.
- Anon ditolak membaca tabel `clients` langsung (401).

### 24.4 Belum terkonfirmasi uji manual

- Simpan pelanggan ber-perusahaan + sapaan, screenshot HP/desktop,
  edit data lama villa, RAB tanda tangan PIN lalu publik/Print/Unduh,
  dokumen bertanda tangan tidak berubah saat perusahaan diubah.
- Kirim WhatsApp template baru dan kelola kategori/satuan nyata.
- Edit+simpan ulang invoice lama bersatuan non-`unit`.
- Catatan Umum/Rahasia: redeploy sesudah env, simpan/baca, salin
  username/password terpisah, edit reauth, hapus `HAPUS`.
- Pengaturan dasar sesudah live: refresh, edit pembayaran, simpan,
  refresh lagi.
- Email: env SMTP lengkap, redeploy, kirim tiga jenis dokumen ke
  email sendiri, pengirim it@gtg.my.id, spam, logo/desain/PIN,
  riwayat kirim.
- Logo Usaha: unggah/simpan/hapus dan cek aplikasi, kop A/C,
  publik, Print/Unduh, email.
- Traffic: rerun SQL per pengunjung dan screenshot daftar sesi
  terisi dari kunjungan HP.
- Print RAB asli oleh Diyan sesudah perbaikan tengah halaman.
- Uji klik/visual papan pekerjaan, upload bukti pembayaran, token
  lama `/nota`, cache/APK versi baru, form HP.
- SQL/uji berbagi pelanggan + akun teknisi asli, logo tautan publik,
  riwayat status tanda terima, aktivasi PIN + WA end-to-end.
- Ganti webhook secret Telegram yang pernah tampil di chat + webhook
  ulang; Supabase Site URL/Redirect pemasangan terakhir.
- Paket persona Bot AI 12 pertanyaan menunggu pilihan Diyan.


## 25. Glosarium

| Istilah | Arti |
|---|---|
| RAB | Rencana Anggaran Biaya — dokumen penawaran sebelum invoice. |
| Tanda Terima | Dokumen serah-terima barang pelanggan yang ditinggal/diambil. |
| Kop surat | Kepala dokumen: nama usaha, tagline, kontak. Desain D = tanpa logo, tagline simetris. |
| Token publik | Kode acak panjang di tautan dokumen pelanggan; bukan nomor urut. |
| PIN | 6 angka per dokumen untuk tanda tangan dan rincian bot Telegram. |
| RLS | Row Level Security PostgreSQL/Supabase: aturan baris data per pengguna di database. |
| RPC | Fungsi database yang dipanggil aplikasi (`get_public_*`, `sign_document`, dll). |
| Service role key | Kunci server Supabase yang melewati RLS; rahasia. |
| Anon key | Kunci publik Supabase untuk browser; aman karena RLS. |
| Mode demo | Aplikasi tanpa database, data contoh di browser. |
| TWA | Trusted Web Activity: APK Android pembungkus situs. |
| Anti-pause | Ping berkala agar project Supabase gratis tidak tidur. |
| created_by | Kolom pemilik data; dasar batas teknisi. |
| Dibekukan | Nilai disalin saat tanda tangan dan tidak mengikuti perubahan data sesudahnya. |
| Sapaan | Gelar komunikasi pelanggan dari master admin (seed Bapak/Ibu/Kak/Bapak/Ibu, dapat ditambah); tampil di penerima dokumen, bukan bagian tanda tangan. |
| Master katalog | Daftar kategori/satuan Produk atau Jasa yang dikelola admin. |
| Ciphertext | Hasil enkripsi yang disimpan database; tidak dapat dibaca tanpa kunci server. |
| AAD | Data tambahan yang diautentikasi dalam AES-GCM untuk mengikat ciphertext ke konteksnya. |
| SMTP | Protokol pengiriman email dari server aplikasi ke penyedia email. |
| App Password | Kata sandi khusus aplikasi dari Google; bukan password utama Gmail. |
| CID | Content-ID lampiran inline, misalnya logo di badan email. |
| BIMI | Standar logo pengirim domain di daftar email; berbeda dari logo isi email dan dapat memerlukan sertifikat berbayar. |
| Fail-safe | Fitur tetap aman/jalan terbatas sebelum SQL/env aktivasi lengkap. |

---

## 26. Template Prompt untuk AI Murah / Junior

Salin, isi bagian dalam kurung, kirim ke AI/junior. Prompt ini memaksa
membaca dokumentasi dulu dan melaporkan jujur.

```text
Kamu mengerjakan it.gtg.my.id (GTG COMPUTER), aplikasi internal GTG
Computer milik Diyan Santoso. Bahasa: Indonesia.

WAJIB sebelum mengubah apa pun:
1. Baca docs/DOKUMENTASI-LENGKAP-IT-GTG-MY-ID.md sampai habis.
2. Baca file kode yang terkait tugas: [sebutkan modul/file].
3. Jangan menebak label, warna, alur, atau aturan. Bila tidak ada di
   dokumentasi/kode, berhenti dan tanyakan.

TUGAS: [tulis tugas persis, satu tugas saja]
PENGGUNA: [admin / teknisi / pelanggan]
FITUR WAJIB: [daftar]
TIDAK DIKERJAKAN: [daftar batas]
LABEL PERSIS yang tidak boleh diubah: Print, Unduh, WA: nomor,
Nama pelanggan, Nama perusahaan / tempat (opsional),
Diyan Santoso / GTG COMPUTER, IT Support Canggu, Bali.

ATURAN KERJA:
- Secret tidak ditulis di chat/kode/dokumen; env var hanya nama.
- Data pelanggan/keuangan tidak dibuat publik; RLS tidak dimatikan.
- SQL baru harus idempoten + aditif dan mempertahankan perilaku
  pelanggan-perusahaan-tempat.sql (sudah dijalankan 19 Des 2026;
  jangan suruh rerun, jangan jalankan SQL dokumen lama sesudahnya).
- Status 22 Des 2026: master sapaan live, SQL master belum
  dijalankan; grup menu sidebar buka-tutup live; SQL sapaan lama/produk/jasa, satuan invoice+catatan,
  dan email+logo sudah sukses; CLIENT_SECRET_NOTES_KEY sudah dibuat;
  env SMTP belum terkonfirmasi; Salin WA/PIN lokal belum deploy;
  label jatuh tempo mockup belum dibangun.
- Aplikasi harus tetap jalan sebelum SQL baru dijalankan Diyan.
- Kode terstruktur terbaca manusia, komentar Bahasa Indonesia.
- Jangan commit/push/deploy tanpa persetujuan Diyan.
- Sesudah mengubah: jalankan npm run typecheck dan npm run build,
  keduanya wajib lulus. Uji manual sesuai checklist Bab 21 yang
  relevan, termasuk Print Preview bila menyentuh dokumen.

LAPORAN AKHIR wajib berisi:
1. Ringkasan perubahan dan file yang diubah.
2. Hasil typecheck/build (lulus/gagal + pesan error bila gagal).
3. SQL/env var yang harus dijalankan/diisi Diyan, langkah bernomor.
4. Yang sudah terverifikasi dan yang BELUM teruji (jujur, jangan
   klaim live hanya dari build/HTTP 200).
5. Risiko dan pertanyaan yang masih terbuka.
Berhenti dan tunggu persetujuan Diyan sebelum push/deploy.
```

---

*Dokumen ini hidup: setiap fitur selesai dan terverifikasi, perbarui
bab terkait + Bab 24 pada perubahan yang sama.*


## 27. Pembaruan 29–30 Desember 2026

Setiap fitur di bab ini dicatat atas penegasan Diyan 30 Desember 2026:
setiap yang dilakukan dicatat dalam dokumentasi. Status verifikasi
ditulis apa adanya; "live" berarti push + bundle live terverifikasi
pada hari itu, uji manual Diyan yang belum dinyatakan ditulis belum
terkonfirmasi.

### 27.1 Tanpa Sapaan pelanggan (29 Desember 2026)

- Pilihan **Tanpa Sapaan** di master sapaan/pelanggan untuk pelanggan
  unit/perusahaan, contoh nama `Unit 5 Subdit 3 Ditreskrimum`,
  perusahaan/tempat `Polda Bali`. Invoice/RAB/tanda terima/WhatsApp/
  email tampil nama saja tanpa Bapak/Ibu dan tanpa spasi ganda.
  Header invoice tetap **Ditagihkan Kepada**, RAB **Kepada Yth.**
- SQL: `supabase/pelanggan-tanpa-sapaan.sql`, idempoten, berdiri
  sendiri. Status SQL dijalankan Diyan belum dinyatakan eksplisit.
- Cara pakai: Pelanggan → tambah/edit → Sapaan pilih Tanpa Sapaan.

### 27.2 Tambah produk/jasa dari Invoice/RAB (29 Desember 2026)

- Tombol **Tambah Produk Baru** dan **Tambah Jasa Baru** di form
  buat/edit Invoice dan RAB. Form kecil nama/kategori/satuan/harga
  (produk: stok awal bila lacak stok), simpan ke katalog dan langsung
  masuk item dokumen, item lama tidak hilang, notice berhasil/gagal
  di samping tombol. Tanpa SQL baru. Live, commit `7890d37`.

### 27.3 Tampilan HP Produk & Jasa (29 Desember 2026)

- Tombol Tambah Produk terpotong di HP diperbaiki: tampilan HP dan
  desktop dibedakan. HP dua kolom penuh + Kelola Kategori & Satuan
  satu baris; desktop tetap sebaris. Perbaikan di komponen judul
  bersama, halaman Pelanggan/detail ikut aman. Live, commit `3fbd385`.
  Cek visual HP Diyan sesudah refresh belum dinyatakan.

### 27.4 Kotak Info Pembayaran invoice (29 Desember 2026)

- Kotak **Info Pembayaran** kecil tepat di bawah terbilang, sejajar
  Subtotal/Total, nomor rekening tebal dari Pengaturan. Tanpa tombol
  salin terlihat (dokumen bersih untuk print); nomor rekening bisa
  diketuk untuk menyalin di layar, notice tidak ikut tercetak.
- Ketentuan pembayaran no.2 (transfer/konfirmasi) dihapus atas
  pilihan Diyan; ketentuan tinggal pembayaran sesudah selesai dan
  garansi. Duplikat "Terima kasih atas kepercayaan Anda" dihapus,
  tampil sekali di penutup. Live, commit `6075e08` dan `20e2e43`.
  Refresh/Print Diyan belum dinyatakan.

### 27.5 Favicon it.gtg.my.id (29 Desember 2026)

- Favicon lama bertahan karena `/icon.svg` tanpa versi dan
  `/favicon.ico` 404. Diganti logo G GTG nama file berversi
  `favicon-gtg-20261229.svg`, ikon Apple/PWA 180×180, manifest
  diperbarui. Live, commit `9d1a13b`. Logo/favicon 2027 (survive,
  Jalur Naik + relasi) masih pilihan Diyan; varian A–D ditolak
  "Jelek semua", belum ada yang diterapkan.

### 27.6 Modal per item & Keuntungan Nyata (30 Desember 2026)

- Diyan tidak stok real, beli dulu tiap penjualan, modal bisa beda
  tiap transaksi. **Modal per unit** diisi per item invoice produk
  saat buat/edit; keuntungan item = (harga jual − modal) × qty.
  Jasa modal opsional kosong = Rp0. Modal internal admin, tidak
  tampil ke pelanggan/Print/WhatsApp/email.
- Detail invoice: kartu Keuntungan Nyata (Internal Admin). Menu
  Laporan: panel Keuntungan Nyata per Bulan (uang masuk dibedakan
  dari keuntungan, produk/jasa terpisah, modal tercatat, peringatan
  modal kosong, tabel 12 bulan). Beranda: kartu Keuntungan Nyata
  bulan ini khusus admin.
- SQL: `supabase/modal-item-invoice.sql` idempoten. Sebelum SQL,
  invoice tanpa modal tetap bisa disimpan; simpan dengan modal
  ditolak dengan pesan menjalankan SQL agar modal tidak hilang.
  Diyan menyatakan modal Desember sudah diisi 30 Desember 2026;
  screenshot panel untuk verifikasi angka belum dikirim.
- Build Vercel sempat gagal commit `47b620a` karena import komponen
  PIN-copy lokal yang belum disetujui deploy; diperbaiki commit
  `edb6eac`, PIN-copy tidak ikut ter-deploy. Beranda live commit
  `f66cc25`.

### 27.7 Persediaan (30 Desember 2026)

- Menu Inventaris → **Persediaan**, khusus admin, dibangun siap
  pakai walau Diyan belum stok real: daftar stok/minimum/modal
  terakhir, filter Ada/Menipis/Habis/Belum dilacak, peringatan,
  nilai stok, **Sesuaikan Stok** masuk/keluar manual alasan wajib,
  riwayat pergerakan termasuk keluar/kembali otomatis invoice
  produk terlacak. Invoice tidak dipaksa memakai stok.
- SQL: `supabase/persediaan-stok.sql` idempoten. Diyan berkata
  "ok sip sudah" sesudah SQL diserahkan; hasil penyesuaian stok
  pertama belum dinyatakan. Live, commit `1587f16`.

### 27.8 Traffic detail lama (29 Desember 2026, ringkas)

- Detail per pengunjung tanpa IP disimpan sepanjang masa; IP khusus
  admin dikosongkan sesudah 90 hari. Kartu Penyimpanan detail &
  peringatan penuh/melonjak, Detail Pengunjung Lama, Cek Hari
  Tertentu, grafik berlabel Bahasa Indonesia dengan penjelasan.
  SQL detail lama diserahkan; status dijalankan belum dinyatakan.

### 27.9 Pembayaran nyata Tahap 3 (30 Desember 2026)

- Pencatatan pembayaran per invoice di detail invoice: pembayaran
  sebagian (DP) dan lunas, jumlah, tanggal, metode
  Tunai/Transfer/QRIS/Lainnya, catatan, bukti pembayaran privat,
  riwayat pembayaran, sisa otomatis, status invoice mengikuti
  (Belum Lunas → DP → Lunas; Batal tetap). Jumlah melebihi sisa
  ditolak dengan pesan sisa saat ini. Notice berhasil di kartu
  Pembayaran.
- **Koreksi** pembayaran khusus admin: ubah jumlah/metode/tanggal/
  catatan, alasan wajib, tercatat `corrected_at/correction_reason/
  corrected_by`. **Batalkan** pembayaran khusus admin: alasan wajib,
  baris tetap ada untuk audit (`voided_at/void_reason/voided_by`),
  tampil coret DIBATALKAN, tidak dihitung uang masuk Beranda/Laporan,
  sisa/status dihitung ulang. Hapus permanen pembayaran tidak ada
  lagi dari UI.
- Uang masuk Beranda dan Laporan memakai pembayaran nyata yang tidak
  dibatalkan. WhatsApp invoice tetap tanpa status pembayaran.
- SQL: `supabase/pembayaran-nyata.sql` idempoten, menambah kolom
  audit + indeks, tidak menghapus data. Sebelum SQL, catat
  pembayaran biasa tetap jalan; koreksi/batalkan memberi pesan
  menjalankan SQL. Rollback: kolom boleh dibiarkan, aplikasi lama
  mengabaikannya. Backup terenkripsi mingguan tetap; pastikan
  backup terakhir sebelum perubahan database besar.
- Cara pakai: Invoice → detail → kartu Pembayaran → isi jumlah/
  tanggal/metode/catatan → Catat Pembayaran, atau Lunasi. Admin:
  Koreksi/Batalkan di baris pembayaran, isi alasan.

### 27.10 Audit Log (31 Desember 2026)

- Menu Sistem → **Audit Log** (`/audit`), khusus admin, tidak tampil
  ke pelanggan/teknisi. Mencatat siapa (nama + peran), kapan, jenis,
  aksi, dan ringkasan perubahan untuk invoice (buat/ubah/status/
  hapus), pelanggan (buat/ubah/hapus), produk (buat/ubah/hapus),
  stok (sesuaikan manual), dan pembayaran (buat/koreksi/batalkan
  beserta alasan). Filter jenis, aksi, rentang tanggal, dan cari
  nama/isi. Maksimal 500 catatan terakhir dimuat.
- Pencatatan fire-and-forget: gagal audit tidak menggagalkan simpan
  utama. SQL: `supabase/audit-log.sql` idempoten, tabel
  `audit_logs`, RLS admin membaca, pengguna aktif mencatat aksinya
  sendiri, tanpa policy update/delete. Sebelum SQL, menu menampilkan
  notice belum aktif dan perubahan tetap bisa disimpan tetapi belum
  tercatat.
- Backup sebelum perubahan:
  `~/workspace/proactivity/audit-log-31-des-2026/backup-sebelum-audit-log-2026-12-31.tar.gz`
  (tanpa node_modules/.next). Restore: ekstrak menimpa folder
  `gtg-kerja-app`, build ulang, deploy ulang.
- Pembayaran nyata: deployment commit `a88b51d` dan SQL
  pembayaran-nyata belum dinyatakan Diyan sudah dijalankan/terbukti
  live pada saat Bab ini ditulis; audit pembayaran tetap tercatat
  untuk catat/koreksi/batalkan yang berhasil.
- Cara pakai: login admin → menu Sistem → Audit Log → saring jenis/
  aksi/tanggal atau cari nama.

### 27.11 Workflow Jadwal dan Pekerjaan (31 Desember 2026)

- Satu kartu pekerjaan (`/pekerjaan`) dari booking sampai invoice.
  Status alur: Booking Masuk, Survey, RAB Dibuat, Menunggu
  Persetujuan RAB, RAB Disetujui, Terjadwal Keluar, Berangkat,
  Dikerjakan di Lokasi, Barang di Workshop, Siap Diantar,
  Kunjungan Lagi, Ditunda, Selesai, Invoice Dibuat. Status papan
  Menunggu/Proses/Selesai diturunkan dari status alur.
- Aturan RAB: selama RAB terhubung belum berstatus disetujui,
  kartu tidak bisa dijadwalkan keluar (ditolak dengan pesan).
  RAB dibuat dari kartu lewat tombol **RAB dari Kartu Ini**
  (`/rab/baru?work=<id>`, pelanggan dan judul terisi), atau
  dihubungkan di form Edit Pekerjaan (RAB terhubung).
- Jadwal (`/jadwal`) punya jenis: Jadwal Keluar, Antar Kembali,
  Survey, Kunjungan Lagi, dan bisa dihubungkan ke kartu pekerjaan.
  Barang dibawa workshop: ubah alur ke Barang di Workshop, lalu
  Siap Diantar, buat jadwal Antar Kembali terhubung kartu yang
  sama, sesudah serah terima tandai Selesai, lalu Buat Invoice.
- Setiap tombol tahap memberi notice Memproses/Berhasil/gagal
  beserta penyebab di halaman Pekerjaan. Perubahan status alur
  tercatat Audit Log (jenis pekerjaan, aksi status-alur).
- SQL: `supabase/workflow-jadwal-pekerjaan.sql` idempoten, kolom
  `work_records.flow_status`, `work_records.rab_id`,
  `rabs.work_record_id`, `schedules.kind`, tidak menghapus data.
  Sebelum SQL, aplikasi tetap jalan; menyimpan status alur selain
  Booking, RAB terhubung, atau jenis jadwal selain Keluar ditolak
  dengan pesan menjalankan SQL (tidak hilang diam-diam).
- Backup sebelum perubahan:
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/backup-sebelum-penerapan-2026-12-31/gtg-kerja-app-sebelum-workflow.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.
  Rollback database: kolom baru boleh dibiarkan, aplikasi lama
  mengabaikannya.
- Task proyek: `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`
  dan `NOTE.md`, mockup
  `MOCKUP-PENERAPAN-WORKFLOW-IT-GTG.html` (contoh fiktif).


### 27.12 Harga Pekerjaan/Jadwal Terhubung Katalog (31 Desember 2026)

- Disetujui Diyan 31 Desember 2026, dicatat dulu sebagai Tahap 9 di
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`.
- Form Pekerjaan tidak lagi memasukkan biaya jasa, biaya sparepart,
  dan metode pembayaran. Form Jadwal juga tidak memasukkan harga.
  Harga diambil dari katalog Produk & Jasa lewat RAB/Invoice;
  pembayaran dicatat di Invoice/Pembayaran.
- Kartu pekerjaan menampilkan nilai Invoice terhubung, atau RAB
  terhubung bila invoice belum ada. Bila belum ada keduanya tampil
  tanda strip dan keterangan Harga via RAB / Invoice.
- Buat Invoice dari kartu: item diisi dari RAB terhubung bila ada
  (produk katalog dan modal katalog ikut), atau jasa katalog yang
  namanya cocok dengan deskripsi, atau kosong untuk dipilih dari
  katalog Produk & Jasa di editor invoice. Biaya manual kartu tidak
  lagi dijadikan item invoice.
- Data lama tidak dihapus dan tidak diubah: biaya jasa/sparepart/
  metode pembayaran lama tetap tersimpan, tampil sebagai Riwayat
  biaya lama di kartu dan form edit (hanya baca). Kartu baru selalu
  mulai biaya manual nol. Tidak ada SQL baru.
- Backup sebelum perubahan:
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/backup-sebelum-harga-katalog-2026-12-31/gtg-kerja-app-sebelum-harga-katalog.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.

### 27.13 Update Status Jadwal Satu Tombol (31 Desember 2026)

- Mockup disetujui Diyan 31 Desember 2026 ("nah itu jelas
  kerjakan"), dicatat sebagai Tahap 10 di
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`
  dan di Catatan Kerja Muse sebelum dikerjakan.
- Kartu Jadwal menampilkan Status sekarang besar dan garis progres
  Terjadwal -> Berangkat -> Dikerjakan -> Selesai. Satu tombol
  biru besar selalu tahap berikutnya: Berangkat Sekarang ->
  Sampai & Mulai Dikerjakan -> Selesai di Lokasi -> Buat Invoice.
  Cabang Barang Dibawa ke Workshop hanya tampil saat Dikerjakan,
  lalu Siap Diantar -> Jadwal Antar Kembali -> Berangkat Antar
  Kembali -> Sampai & Serahkan Barang -> Buat Invoice.
- Edit, WhatsApp, Tunda / Jadwalkan Ulang, dan Batalkan pindah ke
  menu titik tiga supaya kartu tidak membingungkan.
- Setiap tombol memberi notice di kartu: Memproses, Berhasil
  beserta tahap berikutnya, atau Gagal beserta penyebabnya.
- Status mengikuti status alur kartu Pekerjaan terhubung; jadwal
  yang belum punya kartu dibuatkan kartunya otomatis saat
  Berangkat dan langsung dihubungkan. Aturan RAB belum disetujui
  tetap menolak dijadwalkan keluar/berangkat.
- Waktu mulai dikerjakan dan selesai tercatat otomatis dan tampil
  di kartu. Perubahan status alur dan status jadwal tercatat di
  Audit Log dengan label yang terbaca manusia.
- Tidak ada SQL baru; memakai kolom workflow Bab 27.11. Sebelum
  SQL workflow dijalankan, perubahan status alur ditolak dengan
  pesan menjalankan SQL itu, tidak hilang diam-diam.
- Backup sebelum perubahan:
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/backup-sebelum-update-status-jadwal-2026-12-31/gtg-kerja-app-sebelum-update-status-jadwal.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.

### 27.14 Frontend Jadwal User Friendly, Dua Opsi Sejajar (31 Desember 2026)

- Diminta Diyan 31 Desember 2026 sesudah melihat kartu Jadwal:
  saat pekerjaan dikerjakan harus ada dua opsi, karena bisa selesai
  di lokasi atau barang dibawa ke workshop. Dicatat sebagai
  Tahap 11 di
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`
  dan di Catatan Kerja Muse sebelum dikerjakan.
- Saat status Dikerjakan di Lokasi, kartu menampilkan judul
  **Pilih hasil pekerjaan** dan dua tombol sejajar sama besar
  (minimal 64px, berdampingan di layar lebar, bertumpuk rapi di
  HP): **Selesai di Lokasi** (pekerjaan beres, lanjut Buat
  Invoice) dan **Barang Dibawa ke Workshop** (dikerjakan di
  workshop, nanti antar kembali). Tidak ada lagi tombol utama
  besar dan tombol cabang kecil.
- Hierarki kartu dirapikan: judul, tanggal/pelanggan/lokasi,
  panel Status sekarang dengan progres Terjadwal-Berangkat-
  Dikerjakan-Selesai yang labelnya tidak terpotong, lalu bagian
  Langkah berikutnya dengan petunjuk singkat di bawah tombol.
  Badge status ganda dihilangkan; chip jenis jadwal tetap.
- Target sentuh minimal 48px (tombol langkah 52px, dua opsi
  64px, menu titik tiga 48px, tanggal kalender 48px), cincin
  fokus keyboard, kontras teks sekunder diperkuat, kartu ringkasan
  lebih padat, warna solid navy/teal menggantikan gradien pada
  kartu Jadwal, menu titik tiga membuka ke bawah. Notice
  Memproses/Berhasil/Gagal tetap di kartu di samping tombol.
- Tidak ada SQL baru dan tidak ada perubahan data/alur; hanya
  tampilan halaman Jadwal. Backup sebelum perubahan:
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/backup-sebelum-frontend-jadwal-2026-12-31/gtg-kerja-app-sebelum-frontend-jadwal.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.

### 27.15 Frontend Pekerjaan Seperti Jadwal (31 Desember 2026)

- Disetujui Diyan 31 Desember 2026: halaman Pekerjaan dibuat
  sejelas Jadwal, button yang tidak perlu tidak ditampilkan.
  Dicatat sebagai Tahap 12 di
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`
  dan di Catatan Kerja Muse sebelum dikerjakan, backup dulu.
- Setiap kartu (papan Kartu/Ringkas, kartu besar, daftar, tabel,
  Batal) menampilkan panel **Status sekarang** dengan progres
  Booking/RAB-Terjadwal-Dikerjakan-Selesai, lalu satu
  **Langkah berikutnya** yang jelas dengan petunjuk singkat:
  Jadwalkan Keluar, Kirim RAB ke Pelanggan, RAB Disetujui,
  Berangkat Sekarang, Sampai & Mulai Dikerjakan, Siap Diantar,
  Jadwal Antar Kembali, Buat/Lihat Invoice, Pulihkan ke Menunggu.
- Saat Dikerjakan di Lokasi tampil **Pilih hasil pekerjaan**,
  dua tombol sejajar sama besar minimal 64px: **Selesai di
  Lokasi** dan **Barang Dibawa ke Workshop**.
- Tombol ikon kecil tanpa label (pindah kolom, invoice, edit,
  hapus) dihilangkan dari kartu. Edit Pekerjaan, RAB dari
  Kartu Ini/Lihat RAB, Buat/Lihat Invoice, Ditunda, Kunjungan
  Lagi, Sudah Diantar, Batalkan, dan Hapus masuk menu titik
  tiga. Seret kartu antar kolom papan tetap bisa.
- Harga kartu hanya dari RAB/Invoice terhubung (katalog Produk
  & Jasa); belum ada keduanya tampil "Harga via RAB / Invoice".
  Biaya manual lama tidak lagi tampil di kartu, tetap tersimpan
  dan tampil sebagai riwayat di form Edit, tidak dihapus.
- Notice Memproses/Berhasil/Gagal tampil di kartu di samping
  tombol langkah. Target sentuh minimal 48px, fokus keyboard,
  HP dan desktop tanpa scroll menyamping.
- Tidak ada SQL baru dan tidak ada perubahan data/alur; hanya
  tampilan halaman Pekerjaan. Backup sebelum perubahan:
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/backup-sebelum-frontend-pekerjaan-2026-12-31/gtg-kerja-app-sebelum-frontend-pekerjaan.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.

### 27.16 Alur Komplain Garansi (31 Desember 2026)

- Diminta Diyan 31 Desember 2026. Dicatat Tahap 13 di
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`
  dan Catatan Kerja Muse sebelum dikerjakan, backup dulu.
- Cara pakai: pada kartu pekerjaan yang sudah Selesai, buka menu
  titik tiga lalu **Komplain Garansi**. Terbentuk kartu BARU
  terhubung kartu asal (pelanggan, perangkat, jenis terisi);
  riwayat kartu asal tidak diubah sama sekali.
- Form komplain: keluhan pelanggan (wajib), status garansi
  **Garansi Berlaku (Rp0)** / **Luar Garansi (Ada Tambahan)** /
  **Perlu Cek Dulu**, dan tanggal garansi sampai bila diketahui.
  Kartu menampilkan kotak Komplain Garansi berisi status,
  keluhan, dan asal pekerjaan beserta tanggalnya.
- Alur kartu komplain sama seperti pekerjaan biasa: Langkah
  berikutnya **Jadwalkan Kunjungan Lagi**, Berangkat, Sampai &
  Mulai Dikerjakan, lalu dua opsi sejajar **Selesai di Lokasi**
  atau **Barang Dibawa ke Workshop**, Siap Diantar, antar kembali.
- Invoice: garansi berlaku menghasilkan **Buat Invoice Garansi
  Rp0** terisi item Layanan Garansi Rp0 beserta keluhan; luar
  garansi/perlu cek menghasilkan **Buat Invoice Tambahan**,
  item tambahan dipilih dari katalog Produk & Jasa.
- SQL baru idempoten `supabase/komplain-garansi.sql` menambah
  `origin_work_id`, `complaint`, `warranty_status`,
  `warranty_until` pada `work_records`. Sebelum SQL dijalankan
  kartu biasa tetap jalan; menyimpan kartu komplain ditolak
  dengan pesan menjalankan SQL itu, tidak hilang diam-diam.
- Backup sebelum perubahan:
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/backup-sebelum-komplain-garansi-2026-12-31/gtg-kerja-app-sebelum-komplain-garansi.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.

### 27.17 Rekomendasi Alur Detail: Sparepart, Tanda Terima Terhubung, Detail Kartu, Pengingat (31 Desember 2026)

- Disetujui Diyan 31 Desember 2026 ("kerjakan dengan developer
  profesional"). Dicatat Tahap 16 di
  `~/workspace/proactivity/workflow-jadwal-pekerjaan-gtg/TASK.md`
  sebelum dikerjakan, backup dulu:
  `backup-sebelum-rekomendasi-alur-2026-12-31/gtg-kerja-app-sebelum-rekomendasi-alur.tar.gz`.
  Restore: ekstrak menimpa folder `gtg-kerja-app`, build, deploy.
- **1. Menunggu Sparepart resmi.** Saat Dikerjakan di Lokasi,
  hasil pekerjaan kini tiga opsi sejajar sama besar: Selesai di
  Lokasi, Barang Dibawa ke Workshop, **Menunggu Sparepart**
  (di kartu Pekerjaan dan kartu Jadwal). Form wajib: sparepart
  apa, status pesan (Belum Dipesan/Sudah Dipesan/Dalam
  Pengiriman), estimasi datang; estimasi selesai opsional.
  Kartu menampilkan kotak Menunggu Sparepart, Langkah
  berikutnya **Sparepart Datang** (lanjut di workshop bila ada
  tanda terima terhubung, selain itu di lokasi), dan menu
  **Ubah Sparepart / Estimasi**. Status tampil di papan Proses.
- **2. Tanda Terima terhubung kartu.** Form tanda terima punya
  pilihan **Kartu pekerjaan terhubung**; dari kartu berstatus
  Barang di Workshop/Menunggu Sparepart ada menu **Buat Tanda
  Terima Terhubung** (pelanggan, perangkat, keluhan terisi).
  Status mengikuti kartu dua arah: kartu Barang di
  Workshop/Menunggu Sparepart -> tanda terima Proses; Siap
  Diantar -> Siap Diambil/Diantar; Selesai -> Sudah Diambil.
  Mengubah status tanda terima juga menggerakkan kartu
  (kecuali kartu Menunggu Sparepart tetap, tanda terima Proses).
- **3. Menu Pembayaran konsep disembunyikan** dari sidebar
  sampai halaman kas aktif. Pembayaran tetap dicatat dari
  detail Invoice.
- **4. Detail kartu semua dokumen.** Menu titik tiga kartu
  Pekerjaan -> **Detail Kartu & Dokumen**: status sekarang,
  sparepart, RAB, Invoice, ringkasan pembayaran, Tanda Terima,
  Jadwal, kartu asal/komplain, catatan — semua menempel satu
  kartu, tautan langsung ke dokumennya.
- **5. Pengingat estimasi lewat.** Panel **Perlu Perhatian —
  estimasi lewat** di atas halaman Pekerjaan: sparepart lewat
  estimasi datang, RAB menunggu persetujuan lewat masa
  berlaku, Siap Diantar lewat estimasi selesai, tanda terima
  lewat estimasi. Tiap baris tautan ke dokumen/kartunya.
- SQL baru idempoten `supabase/alur-sparepart-tanda-terima.sql`
  (lampiran `SQL-ALUR-SPAREPART-TANDA-TERIMA-31-DESEMBER-2026.sql`):
  status `menunggu_sparepart`, kolom sparepart/estimasi pada
  `work_records`, `receipts.work_record_id`. Sebelum SQL,
  aplikasi tetap jalan; menyimpan Menunggu Sparepart atau
  tanda terima terhubung ditolak dengan pesan SQL, tidak
  hilang diam-diam.

### 27.18 Keterangan Invoice Instal Ulang Multi-Baris (31 Desember 2026)

- Detail item Invoice dan RAB kini textarea 6 baris; deskripsi
  katalog Produk/Jasa textarea 8 baris. Tampilan Invoice, RAB,
  tautan publik, Print, dan Unduh memakai `whitespace-pre-line`
  untuk detail dan garansi, jadi ruang lingkup pekerjaan tampil
  per baris bullet, tidak menyatu satu paragraf.
- Paginasi A4 Invoice/RAB menghitung tinggi item per baris teks
  detail/garansi (termasuk baris yang membungkus), bukan hanya
  panjang total karakter.
- Tiga paket katalog jasa diperbarui keterangannya menjadi
  profesional: **Jasa Instal Ulang Windows 10/11 — Paket
  Basic/Standar/Lengkap**, deskripsi berisi `Unit: [merek dan
  tipe unit]` + ruang lingkup pekerjaan per baris + pengecualian
  paket, garansi terpisah "Garansi jasa instalasi berlaku sesuai
  ketentuan GTG Computer.", satuan `paket`. Data demo disamakan.
- SQL idempoten `supabase/keterangan-instal-ulang.sql` hanya
  memperbarui tiga paket yang sudah ada (nama lama atau baru),
  **harga katalog tidak diubah** dan tidak membuat entri baru;
  diakhiri SELECT verifikasi 3 baris. Katalog live baru terisi
  sesudah Diyan menjalankan SQL ini di Supabase project gtg.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-keterangan-instal-ulang-20261231-1157/`
  (komponen + dokumen + demo, ada README-RESTORE.txt).

### 27.19 Lokasi Jadwal: Alamat Kosong, Pelanggan Umum, Workshop (31 Desember 2026)

- Form Jadwal: lokasi tetap otomatis mengikuti alamat pelanggan
  terpilih sampai diubah sendiri, dan lokasi jadwal adalah salinan
  saat itu (mengubahnya tidak mengubah alamat utama pelanggan).
- Bila pelanggan terpilih tetapi alamatnya kosong, tampil
  petunjuk jelas "Alamat pelanggan belum diisi. Ketik lokasi
  pekerjaan ini." dengan placeholder menyesuaikan.
- Bila lokasi ketikan berbeda dari alamat pelanggan tersimpan
  (termasuk masih kosong), tampil centang "Simpan juga sebagai
  alamat pelanggan". Alamat pelanggan hanya diperbarui bila
  centang dipilih; bila penyimpanan alamat gagal, jadwal tetap
  tersimpan dan notice berhasil/gagal tampil di dekat tombol
  simpan, form tidak ditutup diam-diam.
- Mode **Pelanggan Umum** di form Jadwal untuk pelanggan belum
  dikenal/sekali lewat: nama panggilan wajib, nomor WA opsional,
  tanpa dibuatkan data pelanggan. Data disimpan eksplisit
  berlabel di awal kolom catatan jadwal yang sudah ada
  (`Pelanggan umum: ...` dan `WA pelanggan umum: ...`, helper
  `lib/schedule-guest.ts`), jadi **tidak ada SQL baru** dan
  langsung bisa dipakai. Kartu Jadwal menampilkan
  "Nama (Pelanggan Umum)", catatan tampil bersih tanpa label,
  tombol WA memakai nomor pelanggan umum, dan jadwal Antar
  Kembali membawa data pelanggan umum yang sama.
- Pilihan cepat **Workshop GTG** satu klik mengisi lokasi
  "Workshop GTG".
- Lokasi wajib untuk jadwal kunjungan keluar (Keluar, Antar
  Kembali, Survey, Kunjungan Lagi): bila kosong, simpan ditolak
  dengan peringatan jelas dan fokus ke kolom lokasi. Pekerjaan
  workshop memakai lokasi Workshop GTG sehingga tidak
  dipersulit.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-lokasi-jadwal-20261231-1206/`
  (ScheduleForm, halaman Jadwal, dokumen ini, ada
  README-RESTORE.txt; restore dengan menyalin kembali struktur
  sama dan menghapus `lib/schedule-guest.ts`).

### 27.20 Pelanggan Umum Jadwal: Kolom Resmi (31 Desember 2026)

- Nama/WA Pelanggan Umum Jadwal pindah dari label di catatan ke
  kolom resmi `schedules.guest_name` dan
  `schedules.guest_whatsapp` (konvensi sama dengan
  `clients.whatsapp`). Kartu pekerjaan tidak punya kolom sendiri:
  nama/WA kartu dibaca dari jadwal terhubungnya, satu kebenaran.
- SQL satu file idempoten `supabase/pelanggan-umum-jadwal.sql`
  (tangan Diyan, sekali jalan di Supabase SQL Editor project
  gtg): tambah dua kolom, pindahkan label lama
  `Pelanggan umum: ...` / `WA pelanggan umum: ...` dari catatan
  ke kolom (kolom terisi tidak ditimpa), bersihkan label dari
  catatan, lalu tampilkan bukti hitungan
  (`label_tersisa_di_catatan` harus 0). Salinan file untuk Diyan:
  `~/workspace/your_files/workflow-diagram-it-gtg/pelanggan-umum-jadwal.sql`.
- UI aman sebelum SQL dijalankan: baca kolom resmi dulu, label
  lama fallback (`resolveScheduleGuest` di
  `lib/schedule-guest.ts`). Simpan Pelanggan Umum sebelum SQL
  tidak ditolak dan tidak hilang: store menyimpan ulang berlabel
  di catatan seperti cara lama dan form menampilkan notice jelas
  di dekat tombol simpan bahwa kolom resmi belum ada dan SQL
  mana yang harus dijalankan; form tidak tertutup diam-diam.
  Sesudah SQL, simpan langsung ke kolom resmi dan catatan bebas
  tampil bersih.
- Yang membaca kolom resmi (fallback label lama): kartu Jadwal
  "Nama (Pelanggan Umum)" + catatan bersih, tombol WhatsApp
  Pelanggan, jadwal Antar Kembali membawa nama/WA yang sama,
  pencarian global Ctrl K (jadwal dan kartu pekerjaan, termasuk
  nomor WA), agenda Beranda, papan Pekerjaan (nama + pencarian),
  dan ekspor CSV pekerjaan di Laporan. Kartu pekerjaan yang
  dibuat dari jadwal pelanggan umum mencatat nama/WA di catatan
  kartu.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-pelanggan-umum-kolom-resmi-20261231-1218/`
  (semua file yang diubah + README-RESTORE.txt; restore kode
  dengan menyalin kembali struktur sama dan menghapus
  `supabase/pelanggan-umum-jadwal.sql`; catatan database di
  README itu, termasuk query pengembalian label bila kode lama
  dipakai lagi sesudah SQL).
- Belum terbukti sampai SQL dijalankan Diyan: migrasi data lama
  berlabel di database sungguhan dan simpan kolom resmi di data
  sungguhan. Cek visual HP/desktop form + kartu Pelanggan Umum
  juga masih tersisa untuk Diyan.

### 27.21 Pergerakan Stok dari Invoice (31 Desember 2026, Tahap B)

- Audit dulu, tidak duplikasi: pergerakan otomatis sudah ada
  sejak Persediaan live 30 Desember 2026 (Bab 27.7) lewat
  trigger database `trg_invoice_item_stock` dan
  `trg_invoice_status_stock` ke `adjust_product_stock`, yang
  mencatat riwayat di `stock_movements`. Celah yang diisi
  tahap ini hanya yang nyata: riwayat belum berlabel nomor
  invoice, stok masih bisa minus, dan peringatan Beranda
  hanya hitungan "Stok rendah" tanpa nama/habis-menipis.
- Invoice produk terlacak mengurangi stok dan riwayatnya
  berlabel nomor invoice: "Keluar — invoice INV/00091".
  Edit invoice: "Kembali — invoice INV/00091 diubah" lalu
  "Keluar — invoice INV/00091" sebesar qty baru (item lama
  diganti utuh, stok akhir benar, tidak hilang diam-diam).
  Batal: "Kembali — invoice INV/00091 dibatalkan".
  Diaktifkan lagi: "Keluar — invoice INV/00091 diaktifkan
  lagi". Hapus invoice: stok kembali tercatat "Kembali —
  invoice dihapus" (nomor tidak terbaca lagi sesudah baris
  invoice terhapus cascade). Mode demo meniru perilaku yang
  sama termasuk riwayat bernomor invoice.
- Stok tidak bisa minus: editor invoice menampilkan
  peringatan merah di dekat tombol simpan (produk, qty
  dibutuhkan, stok tersedia) dan tombol simpan nonaktif
  selama stok tidak cukup; store menolak buat/edit/
  aktifkan-lagi invoice yang melebihi stok tersedia
  (edit: pemakaian item lama kembali dulu), dan sesudah
  SQL tahap ini database juga menolak dengan pesan yang
  sama. Jalan keluar disebut di peringatan: kurangi qty,
  tambah stok di Persediaan, atau matikan Lacak Stok bila
  memang beli per penjualan.
- Jasa (tanpa produk katalog) dan produk tidak terlacak
  (`track_stock` mati) tidak dipaksa stok di semua jalur:
  buat, edit, batal, aktifkan lagi, hapus, dan konversi
  RAB menjadi invoice (lewat jalur buat invoice yang sama).
- Peringatan stok: Beranda (admin) menampilkan panel
  "Stok habis: ..." dan "Stok menipis: ... sisa ..." berisi
  nama produk, ketuk membuka Persediaan; kartu tindak
  lanjut berbunyi "Stok habis N · menipis M". Persediaan
  tetap menampilkan panel habis/menipis, kartu hitungan,
  label per produk, filter, dan riwayat pergerakan.
- SQL satu file idempoten
  `supabase/pergerakan-stok-invoice.sql` (tangan Diyan,
  sekali jalan di Supabase SQL Editor project gtg): tanpa
  tabel/kolom baru, hanya mengganti fungsi trigger stok
  agar riwayat bernomor invoice dan pengurangan melebihi
  stok ditolak database. UI aman sebelum SQL: penolakan
  stok minus sudah jalan dari aplikasi, riwayat tetap
  tercatat dengan label lama "Keluar — invoice" /
  "Kembali — invoice diubah/dibatalkan" sampai SQL
  dijalankan. Definisi yang sama disinkronkan ke
  `supabase/persediaan-stok.sql` dan `supabase/schema.sql`.
  Salinan file untuk Diyan:
  `~/workspace/your_files/workflow-diagram-it-gtg/pergerakan-stok-invoice.sql`.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-pergerakan-stok-invoice-20261231-1225/`
  (semua file yang diubah + README-RESTORE.txt; restore kode
  dengan menyalin kembali struktur sama dan menghapus
  `supabase/pergerakan-stok-invoice.sql`; catatan database
  di README itu).
- Belum terbukti sampai SQL dijalankan Diyan dan satu
  invoice uji dibuat: label nomor invoice pada riwayat
  database sungguhan dan penolakan minus dari database.
  Cek visual HP/desktop editor invoice + panel Beranda
  juga masih tersisa untuk Diyan.

### 27.22 Halaman Kas Pembayaran (31 Desember 2026, Tahap C)

- Menu **Keuangan → Pembayaran** (`/pembayaran`) dibuka, khusus
  admin: teknisi tidak melihat menu dan halaman menolak peran
  teknisi (keuangan kas bukan untuk teknisi; pembayaran invoice
  buatannya tetap dicatat dari detail Invoice). Menu bawah HP
  tetap sama; Pembayaran ada di drawer hamburger dan sidebar.
- Isi halaman: kartu Kas Hari Ini, Kas Bulan Ini, DP Belum
  Teralokasi (posisi), Belum Diverifikasi; periode Hari ini /
  Bulan ini / Pilih bulan / Rentang tanggal; rincian per metode
  Tunai/Transfer/QRIS/Lainnya dan per petugas pencatat; daftar
  pembayaran terhubung invoice/pelanggan (refund tampil
  mengurangi, dibatalkan tampil coret untuk audit).
- Definisi kas: pembayaran invoice + DP belum teralokasi
  diterima − refund, yang dibatalkan tidak dihitung. Panel
  Rekonsiliasi menampilkan tiga angka itu plus dua pembanding
  (jumlah semua baris kas dan jumlah per metode); ketiganya
  harus sama dan halaman menyatakan Cocok/Tidak cocok. Bila DP
  belum teralokasi nol, kas persis pembayaran invoice dikurangi
  refund. Hitungan sama dipakai Beranda (Pembayaran Masuk =
  kas bersih, ketuk membuka halaman kas), Laporan, detail
  kartu Pekerjaan, bot Telegram, dan tautan invoice publik
  (terbayar bersih refund, tanpa yang dibatalkan).
- **DP belum teralokasi**: admin mencatat uang diterima tanpa
  invoice (jumlah, tanggal, metode, pelanggan atau nama
  pembayar wajib salah satu, catatan). Masuk kas tanggal
  diterima, belum mengurangi sisa invoice mana pun. **Tempel
  ke Invoice** kemudian: hanya invoice belum batal, pelanggan
  sama (bila DP berpelanggan), dan sisa bersih DP tidak
  melebihi sisa invoice; DP tidak ditempel sebagian agar kas
  tetap cocok (refund kelebihannya dulu bila perlu). Refund
  atas DP ikut menempel supaya sisa invoice membaca jumlah
  bersih. Penempelan tercatat `allocated_at/allocated_by` +
  Audit Log; kas tidak berubah saat menempel.
- **Verifikasi**: admin menandai pembayaran/DP/refund
  Terverifikasi (`verified_at/verified_by`, Audit Log);
  membatalkan verifikasi wajib alasan. Kas tetap menghitung
  yang belum diverifikasi (uang nyata), statusnya tampil jelas
  dan jumlah belum diverifikasi ada di kartu atas.
- **Refund**: admin mencatat pengembalian dari baris pembayaran
  (jumlah sebagian boleh, tidak melebihi sisa yang bisa
  dikembalikan; metode, tanggal, alasan wajib). Baris
  `kind='refund'` baru mengurangi kas dan membuka lagi sisa/
  status invoice; pembayaran asal tidak dihapus. Refund tidak
  bisa dikoreksi/di-refund lagi; refund yang salah dibatalkan
  dengan alasan (audit). Pembayaran yang sudah punya refund
  tidak bisa dibatalkan sebelum refund-nya dibatalkan, dan
  koreksi jumlah tidak boleh di bawah total refund tercatat.
  Koreksi/batal pembayaran lama (Bab 27.9, SQL pembayaran-nyata
  sudah dijalankan Diyan 31 Desember 2026) tetap berlaku,
  termasuk untuk DP belum teralokasi.
- Setiap aksi (catat DP, tempel, verifikasi, refund, koreksi,
  batalkan) memberi notice Memproses/Berhasil/Gagal beserta
  sebab di dekat tombolnya.
- SQL satu file idempoten `supabase/kas-pembayaran.sql`
  (tangan Diyan, sekali jalan di Supabase SQL Editor project
  gtg): `payments.invoice_id` boleh kosong; kolom baru
  `kind` (`pembayaran`/`refund`, bawaan pembayaran),
  `client_id`, `payer_name`, `refund_of`, `refund_reason`
  (wajib untuk refund, dijaga constraint), `verified_at/by`,
  `allocated_at/by`; indeks kas/DP; RLS payments diganti satu
  policy: admin semua, teknisi hanya pembayaran biasa pada
  invoice buatannya (tidak bisa DP/refund/verifikasi lewat API
  langsung); fungsi invoice publik yang sedang live dipertahankan
  persis, hanya hitungan terbayarnya diganti bersih refund.
  Hasil akhir SQL menampilkan hitungan DP/refund/terverifikasi
  dan total kas semua waktu sebagai bukti. Definisi sama
  disinkronkan ke `supabase/schema.sql`. Salinan file untuk
  Diyan: `~/workspace/your_files/workflow-diagram-it-gtg/kas-pembayaran.sql`.
- Menu dibuka sebelum SQL dijalankan dengan sengaja: halaman
  kas langsung membaca pembayaran invoice lama dan menampilkan
  notice aktivasi yang jelas; aksi DP/verifikasi/refund ditolak
  dengan pesan menjalankan SQL kas-pembayaran, tidak hilang
  diam-diam. Sesudah SQL, fitur aktif tanpa deploy lagi.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-kas-pembayaran-20261231-1248/`
  (semua file yang diubah + README-RESTORE.txt; versi remote
  detail invoice dipisah karena versi lokal berisi pekerjaan
  paralel Tahap D WaCopyButtons yang tidak ikut push).
- Belum terbukti sampai SQL dijalankan Diyan: catat DP,
  tempel ke invoice, verifikasi, dan refund pada data
  sungguhan, plus cek visual HP/desktop halaman kas. Uji
  logika kas/DP/refund/rekonsiliasi lulus di helper
  `lib/cash.ts` sebelum deploy.

### 27.23 Salin Pesan WhatsApp + Salin PIN + Notice Env Email (31 Desember 2026, Tahap D)

- Kartu **Bagikan ke Pelanggan** di detail Invoice, RAB, dan
  Tanda Terima (pengguna login saja) punya tombol **Salin Pesan
  WhatsApp** dan, bila PIN ada dan dokumen belum ditandatangani,
  **Salin PIN** (`components/WaCopyButtons.tsx`). Ini menyelesaikan
  pekerjaan lokal sejak 22 Desember 2026 yang sengaja ditahan dari
  push Tahap A–C; audit sebelum push membuktikan tiga halaman
  detail lokal = versi live Tahap C + tepat dua baris
  WaCopyButtons, tidak ada pekerjaan lain yang ikut tertimpa.
- Pesan yang disalin sama persis dengan isi tombol Kirim via
  WhatsApp (satu `waText` yang sama dari
  `lib/whatsapp-template.ts` / `lib/receipt-flow.ts`): sapaan +
  perusahaan/tempat, nomor dokumen, total/jatuh tempo atau status
  tanda terima, tautan publik, PIN monospace tiga backtick baris
  sendiri bila belum ditandatangani. **Pesan WA invoice tanpa
  status pembayaran** (tidak ada lunas/belum lunas/terbayar/sisa).
  Format PIN monospace ini ikut live pada tahap ini; sebelumnya
  pesan live menulis `PIN tanda tangan: <pin>` satu baris.
- Notice di dekat tombol: label berubah Menyalin… lalu Pesan
  Tersalin/PIN Tersalin, dan baris notice di bawah tombol
  menyatakan berhasil (beserta langkah tempel/kirim terpisah)
  atau gagal beserta sebab (browser menolak clipboard) dan
  jalan keluarnya (izinkan clipboard atau pakai Kirim via
  WhatsApp). Notice bertahan sampai klik berikutnya. Salin
  memakai Clipboard API dengan cadangan textarea cara lama.
  Bila tautan nonaktif, tombol mati dan notice meminta
  mengaktifkan tautan dulu. Menu bawah HP tidak berubah.
- PIN tetap tidak tampil di halaman publik (halaman publik hanya
  tahu PIN tersedia atau tidak) dan tidak masuk subjek email;
  subjek tetap `Invoice INV/… dari GTG COMPUTER` dan setara.
  Dokumen Print/Unduh tidak berubah: bersih, kontak kop
  `WA: nomor` tanpa ikon.
- **Email, notice kegagalan env:** server
  `app/api/admin/send-document-email` sekarang melaporkan status
  env SMTP pada muatan riwayat: lengkap atau nama env yang
  kurang (`SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASSWORD`),
  hanya nama, nilai rahasia tidak pernah keluar server. Di bawah
  tombol **Kirim via Email** tampil peringatan kuning bila env
  belum lengkap, sebelum kirim dicoba; error kirim (termasuk
  env belum lengkap, HTTP 503) juga bertahan di bawah tombol,
  bukan hanya di dalam modal. Isi email, subjek, PIN baris
  sendiri, rate limit, dan riwayat tidak berubah.
- Env SMTP tetap tangan Diyan di Vercel (`SMTP_HOST`,
  `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`,
  `EMAIL_FROM=it@gtg.my.id`, lalu redeploy; App Password Gmail +
  alias Send mail as bila jalur Gmail). Sampai env lengkap dan
  email uji diterima, pengiriman email produksi belum terbukti.
  Rotasi webhook secret Telegram yang pernah tampil di chat
  bukan bagian tahap ini dan tetap tertunda di paket langkah
  Diyan; nilai baru tidak lewat chat.
- Tidak ada SQL dan tidak ada perubahan data pada tahap ini.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-salin-wa-pin-email-env-20261231-1307/`
  (file lokal + versi live Tahap C di `remote-live-1f6c3af2/` +
  README-RESTORE.txt).
- Belum terbukti sampai Diyan mengecek: klik Salin Pesan
  WhatsApp/Salin PIN nyata di HP dan desktop (tempel hasilnya),
  tampilan kartu Bagikan di HP, dan email uji sesudah env SMTP
  lengkap.

### 27.24 Panel Perlu Perhatian Aktif + Status Pelanggan Kode+PIN (31 Desember 2026, Tahap E)

- **Audit sebelum membangun.** Panel estimasi lewat di Pekerjaan
  sudah ada sejak Bab 27.17 (sparepart lewat estimasi datang, RAB
  menunggu persetujuan lewat masa berlaku, siap diantar lewat
  estimasi, tanda terima lewat estimasi), tetapi belum ada jadwal
  hari ini belum berangkat dan invoice jatuh tempo, dan tautan
  sparepart/siap diantar hanya menuju halaman umum. Beranda
  "Perlu tindak lanjut" hanya hitungan kategori dan memakai label
  invoice lewat jatuh tempo yang belum disetujui. Kode+PIN dokumen
  sudah ada (share_token acak + sign_pin, dipakai bot Telegram dan
  bot chat, kunci 5x PIN salah = 15 menit bersama tanda tangan);
  kartu pekerjaan tidak punya kode/PIN sendiri.
- **Panel Perlu Perhatian satu logika** (`lib/perlu-perhatian.ts` +
  `components/PerluPerhatianPanel.tsx`) tampil di Beranda (selalu,
  kosong tampil bersih "Tidak ada yang perlu perhatian saat ini")
  dan di atas papan Pekerjaan (kosong disembunyikan agar papan
  tidak ramai). Isi berurutan: jadwal hari ini belum berangkat
  (jadwal hari ini berstatus terjadwal dan kartu terhubung belum
  berangkat/dikerjakan; pelanggan umum tampil namanya), sparepart
  lewat estimasi datang, invoice jatuh tempo, jadwal lama belum
  berangkat, RAB masa berlaku lewat, siap diantar lewat estimasi,
  tanda terima lewat estimasi, stok habis/menipis. Tiap baris
  ketuk menuju jadwal (`/jadwal?tanggal=…`), kartu pekerjaan
  (`/pekerjaan?kartu=<id>` membuka tab papannya, menggulir ke
  kartu, cincin sorot sesaat), atau detail dokumen/Persediaan.
  Baris awal 6, sisanya lewat tombol Lihat semua.
- **Invoice jatuh tempo netral.** Invoice belum lunas/DP yang
  tanggal jatuh temponya tiba atau terlewati tampil sebagai
  "Invoice jatuh tempo — perlu tindak lanjut" beserta nomor,
  pelanggan, tanggal jatuh tempo, dan sisa. Label lewat jatuh
  tempo yang belum disetujui tidak dibuat dan label lama di
  Beranda dihapus. Item invoice dan stok khusus admin; teknisi
  hanya melihat jadwal/pekerjaan/dokumen buatannya sendiri
  mengikuti batas data store. Menu bawah HP tidak berubah.
- **Halaman status pelanggan `/status`** (publik tanpa login,
  `app/status/page.tsx` + `app/api/status-pelanggan/route.ts` +
  `lib/server/status-pelanggan.ts`). Pelanggan memasukkan kode
  (`inv_`/`rab_`/`tt_` + share_token, token polos, atau tempelan
  tautan dokumen) dan PIN dokumen terhubung yang sama dengan PIN
  tanda tangan/bot; tidak ada SQL baru dan tidak ada PIN baru.
  Tampil: tahap pekerjaan (wording pelanggan + 4 tahap besar
  Booking/RAB → Terjadwal → Dikerjakan → Selesai), jenis/perangkat,
  estimasi selesai, sparepart + estimasi datang, jadwal berikutnya
  (tanggal/jam/jenis saja, tanpa lokasi), berita terakhir tanda
  terima, dan dokumen terkait satu kartu pekerjaan yang tautannya
  aktif (ringkasan total/sisa/jatuh tempo invoice, total/masa
  berlaku RAB, barang/estimasi tanda terima) dengan tautan
  dokumennya, plus tombol WhatsApp usaha. Tanpa modal, catatan
  rahasia/umum, audit, IP, nama/alamat/nomor HP pelanggan, dan
  harga internal.
- **Keamanan status.** PIN hanya di body POST, tidak pernah di URL
  atau subjek, dikosongkan di form sesudah terkirim, jawaban
  `Cache-Control: no-store`. Semua kegagalan (kode tidak ada,
  tautan nonaktif, PIN belum ada/salah, terkunci) dijawab satu
  pesan generik 401 yang sama sehingga tidak membocorkan
  ada/tidaknya kode; percobaan dibatasi per IP (8 per 15 menit)
  ditambah kunci PIN dokumen 5x salah = 15 menit. Notice
  memeriksa/berhasil/gagal tampil di dekat tombol Lihat Status.
  Memakai `SUPABASE_SERVICE_ROLE_KEY` yang sudah ada di Vercel
  (jalur bot yang sama); tanpa kunci itu halaman menjawab cek
  status belum aktif dan mengarahkan ke WhatsApp.
- **Cara membagikan ke pelanggan.** Di kartu Bagikan ke Pelanggan
  detail Invoice/RAB/Tanda Terima ada blok Status Pelanggan:
  kode tampil, tombol **Salin Kode + PIN Status** menyalin teks
  siap tempel (alamat /status, kode, PIN monospace baris sendiri)
  dengan notice sukses/gagal di dekat tombol. PIN status tetap
  berlaku sesudah dokumen ditandatangani, sama seperti bot.
  Tautan nonaktif atau PIN belum tersedia: tombol mati dan
  alasannya tampil di blok yang sama.
- **Notifikasi Telegram pengingat: tertunda beralasan, tidak
  dibangun diam-diam.** Jalur yang sudah ada adalah notifikasi
  pelanggan saat status dokumen berubah dan notifikasi booking
  baru ke owner; pengingat Perlu Perhatian ke Diyan butuh pemicu
  terjadwal + penanda sudah terkirim agar tidak spam/dobel, yang
  belum ada di aplikasi, dan rotasi webhook secret Telegram masih
  tertunda di paket Diyan. Webhook secret tidak disentuh tahap
  ini. Panel di Beranda/Pekerjaan adalah sumber pengingatnya
  sampai pemicu terjadwal disetujui.
- Tidak ada SQL dan tidak ada perubahan data pada tahap ini.
  Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-perlu-perhatian-status-pelanggan-20261231-1325/`
  (file lokal = remote Tahap D terverifikasi blob + README-RESTORE.txt).
- Belum terbukti sampai Diyan mengecek: satu kejadian uji nyata
  memunculkan baris panel yang benar (jadwal hari ini/sparepart/
  invoice jatuh tempo), ketuk baris menuju kartu yang benar di HP,
  salin Kode + PIN Status lalu buka /status dengan kode+PIN itu
  (tahap + dokumen terkait benar, PIN salah ditolak generik),
  dan tampilan panel/status di HP dan desktop.

### 27.25 Preferensi Per Akun Sinkron Server + Paket Langkah Diyan (31 Desember 2026, Tahap F)

- **Audit fondasi.** Preferensi tampilan per akun sudah ada
  sejak tahap visual (font Inter/Plus Jakarta Sans/IBM Plex Sans,
  mode Light/Dark/Ikuti Sistem, empat palet, pratinjau langsung
  + Batal/Simpan di Pengaturan > Profil akun untuk admin dan
  teknisi), tetapi hanya tersimpan di localStorage browser
  (`gtg-theme-pref:<user-id>` + kunci umum anti-kedip), belum
  sinkron antarperangkat. Baris `profiles` hanya boleh diubah
  admin (RLS), jadi teknisi tidak bisa menyimpan preferensi ke
  profilnya sendiri; fondasi server dibuat sebagai tabel
  terpisah agar tidak membuka jalan mengubah peran/status.
- **Tabel `user_preferences`** (`supabase/preferensi-per-akun.sql`,
  idempoten, dijalankan Diyan sekali): satu baris per akun
  (`user_id` ke `auth.users`, cascade bila akun dihapus),
  `theme_mode`/`palette`/`font` dibatasi check constraint ke
  nilai yang dikenal aplikasi, `updated_at` otomatis. RLS:
  akun hanya membaca/menambah/mengubah barisnya sendiri
  (`auth.uid() = user_id`), tanpa policy delete. Bukti hasil
  select `jumlah_preferensi_tersimpan` di akhir file.
- **Perilaku aplikasi** (`lib/theme.ts`,
  `components/ThemePreference.tsx`, `components/Shell.tsx`,
  `components/ThemeToggle.tsx`). Salinan perangkat tampil dulu
  tanpa kedip; salinan resmi server akun yang login menang bila
  ada dan memperbarui salinan perangkat. Simpan Preferensi
  menyimpan salinan perangkat dulu, lalu upsert ke server,
  dengan notice progres/sukses/gagal di dekat tombol: sukses
  menyebut sinkron antarperangkat; sebelum SQL dijalankan
  notice kuning menyebut tersimpan di perangkat ini dan sinkron
  aktif sesudah SQL `preferensi-per-akun` (UI aman sebelum SQL,
  pilihan tidak hilang); gagal jaringan notice merah + tombol
  tetap bisa ditekan untuk mencoba lagi. Tombol gelap/terang
  header ikut menyinkronkan mode ke server (usaha terbaik;
  notice resmi di Pengaturan). Nilai tidak dikenal dari data
  lama/rusak dinormalisasi ke bawaan GTG. Kop dokumen, tautan
  publik, email, logo, izin, dan menu bawah HP tidak berubah.
- **Checklist uji terpisah untuk Diyan** (belum dilakukan, bukan
  bukti selesai): uji restore backup terenkripsi ke project
  Supabase kosong terpisah (jangan produksi, passphrase tidak
  lewat chat, hapus `.sql` polos, isi Storage tidak ikut backup
  database) dan uji peran teknisi sungguhan (menu/data yang
  tidak boleh terlihat, yang boleh jalan, akun menunggu) di
  `CHECKLIST-UJI-RESTORE-DAN-PERAN-TEKNISI.md`.
- **Paket langkah Diyan satu file**
  `PAKET-LANGKAH-DIYAN-UPDATE-PRIORITAS.md`: SQL sekali jalan
  berurutan workflow → komplain garansi → alur sparepart →
  audit log → pelanggan umum → master sapaan (konfirmasi) →
  urutan item (konfirmasi, sesudah sapaan) → pergerakan stok →
  preferensi per akun → kas pembayaran terakhir (menambal
  fungsi publik sesudah sapaan/urutan agar hitungan refund
  tidak tertimpa), tanpa SQL pembayaran nyata dan persediaan
  yang sudah sukses, tanpa SQL keterangan Instal Ulang yang
  dilarang. Dilanjutkan uji alur utuh Booking sampai Lunas,
  DP/verifikasi/refund, invoice stok, status pelanggan PIN,
  email SMTP + uji, rotasi webhook secret, cek visual
  HP/desktop/Print gabungan, dan konfirmasi SQL
  urutan/sapaan/Tanpa Sapaan.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-preferensi-per-akun-20261231-1327/`
  (file lokal = remote Tahap E terverifikasi blob +
  README-RESTORE.txt).
- Belum terbukti sampai Diyan menjalankan SQL
  `preferensi-per-akun` lalu menyimpan preferensi dan membuka
  akun yang sama di perangkat/browser lain (tampilan mengikuti,
  akun lain tidak berubah), serta menjalankan paket langkah dan
  checklist uji restore/teknisi.

### 27.26 Lengkapi Riwayat dari Invoice (31 Desember 2026, Tahap G)

- **Keputusan Diyan.** Invoice tanpa jadwal/pekerjaan adalah sah
  dan tidak wajib dilengkapi. Di detail Invoice, kartu **Riwayat
  Pekerjaan** menampilkan label netral **Belum Terhubung** (abu,
  bukan merah, bukan label salah) dan invoice seperti itu tidak
  masuk panel Perlu Perhatian.
- **Satu tombol, satu konfirmasi.** Tombol opsional **Lengkapi
  Riwayat** membuka satu konfirmasi ringkas berisi isian bawaan
  dari invoice: pelanggan, tanggal terbit invoice (boleh dimundurkan
  ke tanggal pekerjaan sebenarnya, tidak boleh masa depan), uraian
  dari item invoice, dan lokasi dari alamat pelanggan. Mengubahnya
  hanya lewat bagian **Ubah** yang terlipat; tidak ada form panjang
  dan tidak ada isian yang wajib diisi ulang. Notice
  progres/sukses/gagal beserta sebabnya tampil di dekat tombol dan
  tombol terkunci selama proses.
- **Hasil dan pencegahan dobel.** Simpan membuat hanya bagian yang
  belum ada: satu kartu Pekerjaan berstatus Selesai / alur Invoice
  Dibuat yang terhubung ke invoice (`invoices.work_record_id`) dan
  satu Jadwal selesai yang terhubung ke kartu
  (`schedules.work_record_id`), tanggal sesuai konfirmasi. Sudah ada
  kartu belum jadwal: hanya jadwal yang dibuat. Sudah ada jadwal
  belum kartu (jadwal yatim berpenanda invoice ini): hanya kartu
  yang dibuat lalu jadwal ditautkan. Sudah lengkap: label menjadi
  Terhubung dan tombol menjadi tautan **Lihat Kartu Pekerjaan** /
  **Lihat Jadwal**. Kegagalan di tengah dilaporkan apa adanya;
  menekan lagi melanjutkan bagian yang belum ada karena kartu/jadwal
  yatim dikenali dari penanda berlabel nomor invoice, tidak dibuat
  dobel. Invoice batal ditolak dengan alasan jelas.
- **Ditandai dicatat belakangan.** Kartu/jadwal hasil tahap ini
  membawa penanda `[Dicatat belakangan dari Invoice INV/xxxxx]` di
  catatan/deskripsi dan kolom resmi `backfilled_at` sesudah Diyan
  menjalankan `supabase/lengkapi-riwayat-invoice.sql` sekali
  (idempoten; memindahkan label yang sudah ada ke kolom resmi tanpa
  menghapus labelnya). Sebelum SQL itu UI aman: penanda berlabel
  tetap tersimpan dan notice kuning di dekat tombol menyebut SQL
  belum aktif, tidak hilang diam-diam. Penanda ini yang dipakai
  Tahap I agar riwayat belakangan tidak ikut rata-rata durasi tahap
  secara bawaan. Urutan paket Diyan: nomor 10, sebelum kas
  pembayaran yang tetap terakhir; tidak ada SQL katalog dan tidak
  ada SQL sukses yang diulang.
- **Yang tidak berubah.** Dokumen pelanggan, Print/Unduh, tautan
  publik, dan pesan WhatsApp tidak berubah (judul pekerjaan kartu
  hasil Lengkapi Riwayat tidak disisipkan ke pesan WhatsApp);
  penanda dicatat belakangan hanya internal. Tercatat juga di Audit
  Log sebagai aksi lengkapi-riwayat pada invoice.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-lengkapi-riwayat-20261231-1352/`
  (file lokal = remote Tahap F terverifikasi blob +
  README-RESTORE.txt).
- Belum terbukti sampai Diyan mengecek: satu invoice Belum
  Terhubung dilengkapi nyata (kartu + jadwal selesai muncul,
  label menjadi Terhubung, menekan lagi tidak dobel), menjalankan
  SQL `lengkapi-riwayat-invoice`, dan tampilan kartu Riwayat
  Pekerjaan di HP dan desktop.

### 27.27 Terlewat Bisa Diproses Nyata (31 Desember 2026, Tahap H)

- **Keluhan dan keputusan Diyan.** Jadwal/pekerjaan yang terlewat
  sebelumnya terasa tidak bisa diproses dan tidak nyata. Sesuai
  penegasan kesederhanaan 13:53, tombol utama langsung terlihat di
  kartu tanpa masuk menu titik tiga, satu layar satu keputusan utama,
  bahasa sederhana, notice hasil jelas dekat tombol.
- **Kartu Jadwal terlewat** (masih terjadwal, tanggal rencana sudah
  lewat, belum berangkat): empat pilihan sejajar langsung di kartu —
  **Berangkat Sekarang**, **Sudah Dikerjakan**, **Jadwalkan Ulang**,
  **Batal** (grid 2x2 di HP, target sentuh minimal 56px). Keterangan
  netral "Terlambat N hari dari rencana" (amber, tidak menyalahkan);
  ringkasan Terlewat berbunyi "bisa diproses dari kartunya".
  - **Berangkat Sekarang** mencatat waktu berangkat nyata sekarang
    (`started_at` kartu pekerjaan; kartu dibuat+terhubung bila belum
    ada). Tanggal rencana lama tidak diubah.
  - **Sudah Dikerjakan** membuka satu konfirmasi ringkas di kartu:
    tanggal+jam selesai nyata bawaan sekarang, bisa dimundurkan
    lewat bagian **Ubah** terlipat (tidak boleh masa depan). Simpan
    menandai kartu pekerjaan selesai dengan `completed_at` waktu
    nyata itu dan jadwal selesai; tanggal rencana lama tetap apa
    adanya. Kegagalan di tengah dilaporkan apa adanya dan bisa
    ditekan lagi (kartu sudah selesai tetapi jadwal belum tertandai:
    kartu terlewat menampilkan **Tandai Jadwal Selesai**).
  - **Jadwalkan Ulang** membuka form tanggal baru berjudul
    Jadwalkan Ulang dengan keterangan rencana lama; rencana lama
    tidak berubah sampai Simpan ditekan.
  - **Batal** berkonfirmasi ringkas di kartu (Ya, Batalkan/Kembali);
    kartu pekerjaan terhubung tidak dihapus.
  - Kartu terlewat yang sudah bergerak (berangkat/dikerjakan/
    menunggu sparepart/dst.) mengikuti langkah berikutnya yang biasa
    agar status tidak mundur, dengan **Jadwalkan Ulang** dan **Batal**
    tetap terlihat sejajar. Notice progres/sukses/gagal beserta
    sebabnya tampil di dekat tombol dan tombol terkunci selama
    proses; hasil selesai/batal yang kartunya hilang dari daftar
    bertahan sebagai notice di atas agenda sampai ditutup.
- **Edit tidak memaksa besok.** Edit Jadwal menampilkan tanggal
  rencana lama apa adanya dengan keterangan boleh disimpan apa
  adanya atau diubah sendiri. Yang menyarankan besok hanya form
  Jadwalkan Ulang, sebagai saran yang tetap bisa diubah.
- **Pekerjaan/estimasi lewat tetap jalan.** Estimasi datang
  sparepart yang sudah lewat tampil netral di kartu Jadwal dan
  Pekerjaan dengan tombol **Ubah Sparepart / Estimasi** terlihat
  (bukan hanya menu) dan **Sparepart Datang** tetap bisa ditekan
  walau estimasi lewat. Estimasi selesai yang sudah lewat tampil
  dengan tombol **Perbarui Estimasi**, dan kolom Estimasi selesai di
  form Edit Pekerjaan kini bisa diubah di semua alur, bukan hanya
  Menunggu Sparepart. Tanggal mundur untuk riwayat boleh di semua
  form estimasi dan tanggal pekerjaan.
- **Perlu Perhatian hanya mengingatkan.** Wording netral ("Estimasi
  datang sparepart sudah lewat", "Siap diantar, estimasi sudah
  lewat", jadwal terlewat menyebut "Terlambat N hari dari rencana,
  bisa diproses dari kartu Jadwal") dan keterangan panel
  "Pengingat saja, tidak mengunci apa pun". Tidak ada aksi yang
  dikunci oleh panel ini.
- **Tanpa SQL baru.** Waktu nyata memakai kolom `started_at`/
  `completed_at` yang sudah ada; dokumen pelanggan, Print/Unduh,
  tautan publik, dan pesan WhatsApp tidak berubah. Logika murni di
  `lib/terlewat.ts` (uji 18 asersi lulus).
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-terlewat-diproses-nyata-20261231-1359/`
  (file lokal = remote Tahap G e2ecc092 terverifikasi blob +
  README-RESTORE.txt).
- Belum terbukti sampai Diyan mengecek: satu jadwal terlewat nyata
  diproses tiap pilihan (Berangkat/Sudah Dikerjakan dengan jam
  mundur/Jadwalkan Ulang/Batal) dan tampilan kartu terlewat +
  estimasi lewat di HP dan desktop.

### 27.28 Waktu Tiap Tahap + Analisa Durasi + Satu-Satu (31 Desember 2026, Tahap I)

- **Bukti paket SQL Diyan (31 Des 2026 14:00–14:04 WITA, screenshot).**
  Semua SQL paket SUDAH sukses berurutan dan **tidak boleh diminta
  ulang**: (1) workflow-jadwal-pekerjaan, (2) komplain-garansi,
  (3) alur-sparepart-tanda-terima, (4) audit-log,
  (5) pelanggan-umum-jadwal dengan `label_tersisa = 0`; sapaan/urutan
  item dicek semua true sehingga dilewati dan tidak diulang;
  (8) pergerakan-stok-invoice, (9) preferensi-per-akun hasil 0,
  (10) lengkapi-riwayat-invoice hasil 0/0, (11) kas-pembayaran
  DP 0, refund 0, terverifikasi 0, total kas 2.615.383.
  Sisa tangan Diyan sesudah paket: uji simpan alur utuh, cek visual,
  env SMTP + email uji, rotasi webhook secret, uji restore/peran.
- **Tujuan.** Diyan ingin tahu tiap pekerjaan rata-rata berapa lama
  prosesnya dari cek/booking sampai pembayaran, dan tiap proses bisa
  dicek serta dianalisa. Pencatatan waktu **otomatis penuh**: Diyan
  tidak mengisi apa pun untuk analisa.
- **Audit timestamp lama.** Yang sudah ada sebelum tahap ini: kartu
  `created_at`/`started_at`/`completed_at`/`work_date`, jadwal
  `created_at`/`scheduled_date`, RAB/invoice `created_at` +
  `issue_date`, pembayaran `paid_at`/`created_at`/`allocated_at`,
  dan Audit Log. Itu hanya titik awal/akhir, bukan riwayat tiap
  transisi, jadi tabel riwayat tahap memang diperlukan.
- **Tabel `work_stage_events`** (SQL idempoten
  `supabase/waktu-tahap-durasi.sql`, satu-satunya SQL tambahan
  sesudah paket di atas; jalankan sekali, urutannya sesudah paket,
  jangan mengulang SQL paket): satu baris per transisi — Booking
  Masuk, Survey, RAB Dibuat, Menunggu Persetujuan RAB, RAB
  Disetujui, Terjadwal Keluar, Berangkat, Dikerjakan di Lokasi,
  Selesai di Lokasi, Barang di Workshop, Menunggu Sparepart mulai,
  Sparepart Datang, Siap Diantar, Antar Kembali, Kunjungan Lagi,
  Ditunda, Selesai, Invoice Dibuat, Pembayaran Pertama, Kembali
  Belum Lunas, Lunas. RLS: baca kartu sendiri/admin, catat hanya
  pengguna aktif untuk kartu/dokumennya, tanpa update/delete.
  **Sebelum SQL dijalankan UI aman**: semua tombol/proses tetap
  jalan, pencatatan tahap dilewati, dan notice kecil "Analisa
  durasi belum aktif…" tampil di detail kartu + Laporan. Kegagalan
  mencatat tahap tidak pernah menggagalkan proses utama.
- **Pencatatan terpusat di store** (`recordStage` +
  `recordPaymentStages` di `lib/store.tsx`), jadi semua jalur tombol
  tercatat: kartu Pekerjaan, kartu Jadwal (termasuk Sudah Dikerjakan
  jam mundur dan jadwal baru terhubung), form edit, drag papan,
  tanda terima terhubung, RAB dibuat/terkirim/disetujui (termasuk
  konversi RAB menjadi invoice, yang kini menempelkan invoice ke
  kartu RAB), invoice dibuat, dan pembayaran pertama/lunas dari
  pembayaran invoice maupun DP kas yang ditempel, koreksi, refund,
  dan pembatalan pembayaran (refund yang membuka lunas dicatat
  "Kembali Belum Lunas"). Tahap sama dari dua jalur dalam 5 menit
  hanya dicatat sekali. Kartu Lengkapi Riwayat dicatat sebagai
  **dicatat belakangan** beserta pembayaran invoice lamanya.
- **Detail kartu Pekerjaan** (menu titik tiga → Detail Kartu &
  Dokumen): bagian **Waktu Tiap Tahap** — garis waktu sederhana,
  tanggal+jam tiap tahap, lama di tahap itu, tahap yang sedang
  berjalan, Total Booking sampai Lunas, dan Total Booking sampai
  Selesai. Data lama tanpa catatan tahap tampil "waktu tahap belum
  tercatat"; yang tampil hanya waktu nyata yang memang sudah ada
  dan ditandai "data lama", tidak dikarang.
- **Laporan → Analisa Durasi Pekerjaan**: Total Booking sampai
  Lunas dan sampai Selesai, lalu lama di tiap tahap; tiap baris
  **rata-rata, tercepat, terlama, jumlah data dihitung**. Ketuk
  baris untuk melihat kartu penyumbang angkanya (ketuk kartu membuka
  detailnya). Saringan **jenis pekerjaan** dan **bulan Booking
  Masuk**; pilihan **Ikutkan dicatat belakangan** (bawaan tidak
  ikut). Pekerjaan **Sedang Berjalan** tampil terpisah dengan lama
  di tahap sekarang + total berjalan, tidak masuk rata-rata dan
  tidak dihitung nol. Format durasi bahasa sederhana
  menit/jam/hari. Logika murni `lib/durasi-tahap.ts`; uji logika
  rata-rata/tercepat/terlama, belakangan dikecualikan lalu
  diikutkan, belum selesai terpisah, refund membuka lunas, data
  kosong, dan garis waktu data lama lulus.
- **Bug INV/00092 (screenshot Diyan 14:07) + aturan satu-satu
  (penegasan 14:10).** Jadwal selesai hasil Lengkapi Riwayat yang
  invoice-nya sudah ada kini tombol utamanya **Lihat Invoice
  INV/00092** (hint menyebut invoice sudah terhubung), bukan Buat
  Invoice. Aturan umumnya: **setiap Jadwal, Pekerjaan, RAB,
  Invoice, Tanda Terima hanya satu-satu** — satu kartu hanya satu
  RAB aktif, satu Invoice aktif, satu Tanda Terima aktif, dan satu
  Jadwal aktif **per jenis** (keluar/antar kembali/survey/kunjungan
  lagi boleh beda jenis). Dokumen batal/arsip (invoice/RAB batal,
  tanda terima Sudah Diambil, jadwal selesai/batal) tidak
  menghalangi pengganti. Komplain garansi tetap kartu baru.
  Lengkapi Riwayat idempoten: klik ulang tidak membuat kartu/jadwal
  kedua. Penjagaan tiga lapis:
  1. **Tombol berubah Lihat** bila sudah ada di kartu Jadwal,
     kartu/menu/detail Pekerjaan, dan halaman buat
     Invoice/RAB/Tanda Terima dari kartu (notice jelas + tautan
     dokumen yang ada + pilihan dokumen terpisah tanpa kartu);
     jadwal antar kembali yang sudah ada tombolnya Lihat Jadwal
     Antar Kembali; form Jadwal memberi notice dobel jenis sama di
     dekat tombol simpan.
  2. **Store menolak dobel** dengan pesan jelas (termasuk aktivasi
     ulang dokumen batal/arsip bila penggantinya sudah ada, dan
     konversi RAB), yang tampil di dekat tombol pemanggil.
  3. **SQL index unik parsial** di file yang sama
     (`invoices_satu_aktif_per_kartu`, `rabs_satu_aktif_per_kartu`,
     `work_records_satu_kartu_per_rab`,
     `receipts_satu_aktif_per_kartu`,
     `schedules_satu_aktif_per_kartu_jenis`,
     `rabs_satu_rab_per_invoice`): hanya dibuat bila data lama
     bersih. Bila data lama terlanjur dobel, SQL **tidak gagal**:
     dobel dilaporkan lewat NOTICE + kolom `dobel_*` pada select
     bukti terakhir, index tabel itu dilewati, dan sesudah dobel
     dirapikan dari aplikasi file yang sama dijalankan ulang sekali
     untuk memasang indexnya. Query cek dobel manual ada sebagai
     komentar di file SQL.
- Dokumen pelanggan, Print/Unduh, tautan publik, dan pesan WhatsApp
  tidak berubah.
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-waktu-tahap-durasi-20261231-1405/`
  (file lokal = remote Tahap H 7d97f226 terverifikasi blob +
  README-RESTORE.txt).
- Belum terbukti sampai Diyan mengecek: jalankan SQL
  waktu-tahap-durasi sekali (satu-satunya SQL tambahan; screenshot
  hasil select-nya), satu alur utuh Booking sampai Lunas sesudah SQL
  itu lalu garis waktu detail kartu + angka Analisa Durasi Laporan
  terbukti terisi, tombol Lihat Invoice pada jadwal INV/00092, dan
  tampilan HP/desktop detail kartu + panel analisa.
- **Hapus Jadwal/Pekerjaan aman (keluhan Diyan 14:12–14:14).** Menu
  titik tiga kartu Jadwal kini ada **Hapus Jadwal**; konfirmasi
  menyebut judul + tanggal, notice sukses/gagal dekat kartu (hasil
  akhir bertahan di atas agenda bila kartunya hilang). Jadwal
  tes/tanpa dokumen terhubung boleh dihapus. Jadwal riwayat nyata
  (kartu sudah berjalan/selesai atau punya RAB/Invoice/Tanda Terima
  aktif) **tidak dihapus diam-diam**: ditolak dengan sebabnya dan
  pilihan Batalkan Jadwal. Pola sama di Pekerjaan: kartu tes tanpa
  dokumen boleh dihapus beserta jadwal tesnya; kartu riwayat nyata
  ditolak beralasan, pilihannya Batalkan Pekerjaan. Penghapusan
  tercatat di Audit Log; tidak ada soft-delete di skema jadwal,
  jadi penjagaannya di store sebelum baris benar-benar dihapus.
  **Kasus INV/00092:** jadwal + kartu hasil Lengkapi Riwayat
  (dicatat belakangan) boleh dihapus lewat Hapus Jadwal, Hapus
  Pekerjaan, atau tombol resmi **Hapus Riwayat Terhubung** di
  detail Invoice; konfirmasi menyebut **invoice tidak ikut
  terhapus** — invoice tetap utuh, tautannya dilepas sehingga
  kembali label **Belum Terhubung**, dan pembayaran/kas/stok
  invoice tidak berubah. Uji logika kasus INV/00092 (terhubung →
  riwayat dihapus → Belum Terhubung, klik ulang Lengkapi Riwayat
  idempoten) lulus.

### 27.29 Sort Setiap Halaman + Label Aksi Katalog (31 Desember 2026, Tahap J)

- **Permintaan Diyan (14:15–14:16 WITA).** Setiap halaman bisa
  diurutkan seperti File Explorer Windows, dengan UI modern 2026
  identitas GTG: Inter, navy/royal blue/teal, ikon SVG bukan
  emoji, kartu bersih, target sentuh besar, animasi proses halus
  dekat tombol, HP aplikasi modern (hamburger + drawer + bottom
  menu it.gtg pengecualian), desktop lebar maksimal tanpa rusak,
  dark/light terbaca.
- **Satu pola bersama** (`lib/sort.ts` logika murni +
  `components/SortControls.tsx`): tiap halaman mendefinisikan
  kolomnya sekali, dipakai dua permukaan. **Desktop tabel:**
  klik judul kolom urut naik, klik lagi membalik turun, panah
  SVG jelas, kolom aktif berwarna aksen, `aria-sort` terpasang,
  tombol asli sehingga keyboard bisa. **HP kartu/daftar/papan:**
  menu **Urutkan** ringkas di bilah filter, pilihan kolom yang
  sama, ketuk kolom naik, ketuk lagi membalik, aktif ditandai
  centang + panah + label arah bahasa sederhana (Terbaru dulu,
  Terbesar dulu, A ke Z). Notice hasil ("Diurutkan: Total
  (terbesar dulu). Tersimpan untuk akun ini.") muncul dekat
  tombol Urutkan dengan animasi halus, mati saat
  prefers-reduced-motion.
- **Bawaan tidak berubah diam-diam.** Pilihan pertama menu selalu
  **Urutan bawaan** = urutan kerja halaman sekarang (antrean
  Pekerjaan, kelompok tanggal Jadwal, terbaru dulu kas, nama A-Z
  katalog/persediaan, kronologis 12 bulan Laporan). Sort hanya
  berubah bila Diyan memilih; kembali lewat Urutan bawaan.
- **Sort sesudah filter.** Pencarian, filter status/kategori/
  stok, periode kas, dan saringan kalender tetap jalan; sort
  diterapkan pada hasil filter. Kelompok yang bermakna
  dipertahankan dan dijelaskan di menu: **Jadwal** kelompok
  Terlewat/Hari Ini/Besok/tanggal berikutnya tetap, urutan
  berlaku di dalam tiap kelompok; **Pekerjaan** papan urutan
  berlaku di dalam kolom Menunggu/Proses/Selesai, sedangkan
  daftar/tabel/kartu besar mengurutkan seluruh hasil filter.
  Nilai kosong (jatuh tempo/estimasi/modal/stok belum dilacak/
  pelanggan kosong) selalu di belakang, naik maupun turun.
  Teks dibandingkan bahasa Indonesia dengan angka di dalam teks
  sebagai angka; status mengikuti urutan alur kerja, bukan abjad;
  nilai setara mempertahankan urutan bawaan (stabil).
- **Halaman + kolom terbukti di kode:**
  - Pekerjaan: Pekerjaan, Pelanggan, Tanggal, Status, Harga
    RAB/Invoice.
  - Jadwal: Tanggal & Jam, Judul Jadwal, Pelanggan (termasuk
    Pelanggan Umum), Jenis Jadwal, Status, Lokasi.
  - Pelanggan: Nama Pelanggan, Perusahaan/Tempat, WhatsApp,
    Riwayat, Sisa Tagihan, Tanggal Terdaftar.
  - Tanda Terima: Nomor, Barang, Pelanggan, Tanggal Diterima,
    Estimasi Selesai, Status.
  - RAB: Nomor, Perihal, Pelanggan, Tanggal Terbit, Berlaku
    Sampai, Status, Total.
  - Invoice: Nomor, Pelanggan, Tanggal Terbit, Jatuh Tempo,
    Status, Total, Sisa.
  - Produk & Jasa: Nama, Jenis, Kategori, Harga, Stok (jasa dan
    produk tanpa stok di belakang), Status.
  - Persediaan: daftar stok Nama, Kategori, Stok, Harga Jual,
    Modal Terakhir, Status Stok; Riwayat Pergerakan Stok
    Tanggal, Nama Produk, Perubahan Stok, Sisa Stok.
  - Pembayaran/kas: Daftar Pembayaran Tanggal Bayar,
    Pelanggan/Pembayar, Jumlah (refund negatif), Metode, Nomor
    Invoice, Status Verifikasi. Daftar DP Belum Teralokasi
    tetap terbaru dulu agar yang menunggu ditempel tidak hilang.
  - Laporan: tabel Keuntungan Nyata 12 Bulan Terakhir — Bulan,
    Uang Masuk, Modal, Untung Produk, Untung Jasa, Keuntungan
    Nyata. Daftar peringkat terbesar dan Analisa Durasi sudah
    terurut menurut nilainya sendiri, tidak diubah.
- **Diingat per akun.** Pilihan sort tiap halaman tersimpan di
  kolom jsonb `sort_preferences` pada tabel `user_preferences`
  yang sudah live (Tahap F, RLS baris sendiri), plus salinan
  cepat localStorage per akun. Satu SQL idempoten baru
  `supabase/sort-preferensi-per-akun.sql` hanya menambah kolom
  itu; SQL preferensi lama yang sudah sukses **tidak diulang**.
  Sebelum SQL baru dijalankan UI aman: pilihan tersimpan di
  perangkat ini dan menu Urutkan menyebut sinkron
  antarperangkat belum aktif; gagal server tidak menghilangkan
  pilihan. Dokumen pelanggan, Print/Unduh, tautan publik, dan
  pesan WhatsApp tidak berubah.
- **Label aksi katalog (screenshot Diyan 14:23).** Ikon dokumen
  di baris jasa ternyata tombol Buat Invoice yang labelnya
  disembunyikan pada tampilan daftar/tabel. Sekarang label teks
  aksi **selalu tampil** di kartu, daftar, dan tabel: **Buat
  Invoice**, Edit, Nonaktifkan/Aktifkan, Hapus — di Produk &
  Jasa, Invoice, RAB, Tanda Terima, dan Pelanggan. Tooltip dan
  aria-label menyebut objeknya (cth. "Buat invoice baru dari
  jasa … — form terbuka dengan item ini terisi, pilih pelanggan
  lalu simpan. Invoice tidak langsung tersimpan."). Buat Invoice
  dari katalog hanya membuka form terisi item jasa itu, belum
  ada pelanggan/kartu dan belum tersimpan, jadi tidak membuat
  invoice dobel; aturan satu kartu satu invoice aktif tetap
  dijaga halaman buat invoice dari kartu. Nonaktifkan produk/
  jasa/pelanggan kini berkonfirmasi jelas, Hapus tetap
  berkonfirmasi menyebut namanya, menu titik tiga Pekerjaan/
  Jadwal bertooltip "Menu lain: …".
- Backup sebelum perubahan:
  `~/workspace/backups/it-gtg-sort-setiap-halaman-20261231-0621/`
  (12 file lokal = remote Tahap I 074be49c terverifikasi blob +
  README-RESTORE.txt). Uji logika sort 18 asersi lulus (naik/
  turun, teks Indonesia + angka dalam teks, angka, tanggal,
  kosong/invalid terakhir dua arah, bawaan utuh, stabil,
  preferensi rusak dibersihkan).
- Belum terbukti sampai Diyan mengecek: jalankan SQL
  sort-preferensi-per-akun sekali (screenshot select buktinya:
  kolom_sort_ada true), pilih urutan di satu halaman lalu buka
  akun sama di perangkat/browser lain, klik judul kolom tabel
  desktop + menu Urutkan HP di tiap halaman, label Buat Invoice
  jasa terlihat di daftar/tabel, dan tampilan HP/desktop
  ukuran nyata termasuk dark/light.
- **Navigasi dua arah Jadwal–Pekerjaan–dokumen (usulan Diyan
  14:27, dari screenshot Jadwal INV/00092 yang tombolnya sudah
  benar Lihat Invoice).** Kartu Jadwal yang terhubung kartu
  Pekerjaan kini menampilkan strip **Terhubung ke kartu
  pekerjaan** dengan tombol berlabel jelas **Lihat Pekerjaan**
  (membuka detail kartu: proses, Waktu Tiap Tahap, durasi),
  plus **Lihat RAB/Invoice/Tanda Terima bernomor** bila ada;
  judul jadwal bisa diklik ke detail kartu yang sama, dan menu
  titik tiga jadwal juga ada Lihat Pekerjaan. Sebaliknya kartu
  Pekerjaan (papan/daftar/tabel/kartu besar), menu titik
  tiganya, dan Detail Kartu & Dokumen menampilkan tombol
  **Lihat Jadwal <tanggal>** (menuju agenda tanggal itu),
  **Lihat RAB/Invoice/Tanda Terima bernomor**, masing-masing
  satu tombol per jenis aktif sesuai aturan satu-satu. Detail
  Invoice, RAB, dan Tanda Terima yang terhubung kartu juga
  menampilkan strip yang sama untuk jalan balik ke Pekerjaan,
  Jadwal, dan dokumen lain. Satu komponen bersama
  `components/LinkedWorkNav.tsx`; label teks selalu tampil,
  bukan ikon misterius, target sentuh 48px, dark/light terbaca,
  dan strip tidak ikut tercetak di dokumen pelanggan.
  Backup: `~/workspace/backups/it-gtg-navigasi-jadwal-pekerjaan-20261231-0627/`.
  Belum terbukti sampai Diyan mengecek: ketuk judul/Lihat
  Pekerjaan pada jadwal INV/00092 menuju detail kartu, lalu
  Lihat Jadwal kembali ke tanggalnya, di HP dan desktop.
- **Hapus Permanen khusus admin (screenshot Diyan 14:29,
  pekerjaan "Cek Printer Epson L14150" Selesai ditolak hapus).**
  Data salah/tes kini bisa dibersihkan permanen dari menu titik
  tiga **Pekerjaan** maupun **Jadwal** terhubung: tombol merah
  **Hapus Permanen (Admin)** hanya tampil untuk admin, termasuk
  status Selesai/Invoice Dibuat, tidak dipaksa Batalkan. Modal
  pratinjau menyebut persis **Ikut terhapus permanen** (kartu +
  catatan tahap, jadwal terhubung, RAB + item, Tanda Terima)
  dan **Dipertahankan** (pelanggan, katalog, riwayat stok,
  Audit Log). Invoice dipilih: **Pertahankan** (disarankan,
  tautan dilepas menjadi Belum Terhubung, pembayaran/kas/stok
  utuh) atau **Ikut hapus** hanya bila belum ada pembayaran/kas
  sama sekali; bila sudah ada pembayaran pilihan ikut hapus
  nonaktif beralasan "wajib dipertahankan agar kas tidak yatim"
  beserta jumlah pembayaran dan kasnya. Konfirmasi wajib ketik
  **HAPUS**, notice proses/gagal di dalam modal dekat tombol,
  notice berhasil bertahan di atas daftar Pekerjaan/Jadwal,
  dan penghapusan tercatat **Audit Log** (hapus-permanen)
  menyebut ringkasannya. Hapus biasa kartu/jadwal tes dan
  Hapus Riwayat Terhubung INV/00092 tetap seperti sebelumnya;
  dokumen salah lain (Invoice/RAB/Tanda Terima) tetap bisa
  dihapus dari detailnya masing-masing. Uji logika pratinjau
  9 asersi lulus (tanpa pembayaran boleh ikut hapus, ada
  pembayaran wajib pertahankan, pembayaran batal tidak
  menghalangi). Backup:
  `~/workspace/backups/it-gtg-hapus-permanen-workshop-20261231-0632/`.
- **Barang dibawa ke workshop, history jelas (pertanyaan Diyan
  14:32).** Saat **Dikerjakan di Lokasi**, Jadwal dan kartu
  Pekerjaan menampilkan pilihan sama besar **Selesai di
  Lokasi / Barang Dibawa ke Workshop / Menunggu Sparepart**.
  Sekali tekan Barang Dibawa ke Workshop: status menjadi
  **Barang di Workshop**, panel kartu/jadwal menyebut **Lokasi
  barang sekarang: Workshop GTG** beserta waktu dibawa dan
  **oleh siapa**, dan tombol satu ketuk **Buat Tanda Terima
  Terhubung** ditawarkan bila belum ada (bila sudah ada,
  tombolnya Lihat Tanda Terima bernomor). Langkah berikutnya
  **Siap Diantar**, lalu **Jadwal Antar Kembali**, kemudian
  Selesai. Garis waktu Detail Kartu mencatat urutan Terjadwal
  Keluar → Berangkat → Dikerjakan di Lokasi → **Barang Dibawa
  ke Workshop** → Siap Diantar → Antar Kembali → Selesai,
  masing-masing tanggal+jam, **oleh petugas**, dan lama di
  tahap itu. Belum terbukti sampai Diyan mengecek: satu
  pekerjaan nyata dibawa ke workshop dari Jadwal, panel +
  Tanda Terima + garis waktu terbukti, dan satu data tes
  Selesai dihapus permanen dengan pratinjau yang benar di
  HP/desktop.
- **Stepper progres beranimasi (permintaan Diyan 14:35).**
  Kartu **Jadwal** terhubung, **Detail Kartu & Dokumen
  Pekerjaan**, dan ringkasan terhubung **detail Invoice**
  kini menampilkan **Progres Pekerjaan**: tahap selesai
  terisi teal berurutan dengan centang muncul, tahap aktif
  berdenyut lembut, garis penghubung terisi beranimasi saat
  status berubah, dan durasi tiap tahap (atau "berjalan …"
  pada tahap aktif) tampil di bawah labelnya. Label konsisten
  **Booking, Survey/RAB, Terjadwal, Berangkat, Dikerjakan,
  Workshop/Sparepart (hanya bila dilalui), Siap Diantar,
  Antar Kembali, Selesai, Invoice, Lunas**; jalur lurus
  tanpa workshop/RAB tetap ringkas. Stepper tidak menangkap
  klik, bisa digeser menyamping di HP, rapi di desktop, dan
  seluruh animasinya mati saat `prefers-reduced-motion`.
  Belum terbukti sampai Diyan melihatnya bergerak di Jadwal,
  detail Pekerjaan, dan Invoice INV/00092 di HP/desktop.
- **Kolom Aksi tidak lagi menimpa Total (screenshot Diyan
  14:42).** Penyebabnya kolom Aksi tabel Invoice hanya 60px
  padahal tombol Edit berlabel butuh ±112px, sehingga tombol
  meluber ke kolom Total/sisa. Kolom Aksi **Invoice** dan
  **RAB** (pola sama) kini 112px sendiri, Total rata kanan
  `tabular-nums` dengan ruang cukup, persentase kolom lain
  disesuaikan; audit tabel lain: Pelanggan 148px, Tanda
  Terima 190px, Pekerjaan 24%, Produk & Jasa tabel geser
  menyamping — tidak ada pola 60px lain. Di daftar Invoice
  sekaligus: label **Belum Terhubung** pada invoice tanpa
  kartu pekerjaan (kartu/daftar/tabel), **filter bulan
  terbit** di samping filter status, chip ringkasan di atas
  daftar mengikuti filter/sort yang tampil (jumlah invoice,
  Total, Lunas, Sisa belum lunas, jumlah Belum Terhubung),
  dan tombol **Ekspor Excel** mengunduh daftar yang sedang
  tampil sebagai CSV (pola unduh yang sudah ada di Laporan)
  dengan notice berhasil dekat tombolnya. Pencarian global
  **Ctrl K** dipastikan menemukan nomor dokumen, termasuk
  diketik tanpa tanda baca (INV00092, RAB0005). Ekspor PDF
  daftar tidak dibuat (fitur baru, menunggu persetujuan).
  Backup:
  `~/workspace/backups/it-gtg-rapikan-aksi-invoice-20261231-0642/`.
  Belum terbukti sampai Diyan mengecek tabel Invoice/RAB di
  HP dan desktop tidak ada lagi tombol menimpa nominal.
- **Jenis jadwal Datang ke Workshop (pertanyaan Diyan 14:46).**
  Pelanggan yang datang sendiri kini punya jenis jadwal
  **Datang ke Workshop** di form Buat/Edit Jadwal; memilihnya
  mengisi lokasi otomatis **Workshop GTG** dan menampilkan
  penjelasan alurnya. Alur singkat tanpa Berangkat dan tanpa
  Antar Kembali: **Booking → Pelanggan Datang → Dikerjakan di
  Workshop → Siap Diambil → Diambil Pelanggan → Selesai →
  Invoice → Lunas**, tombol langkah berikutnya di kartu
  Jadwal dan kartu Pekerjaan mengikuti urutan itu satu per
  satu, waktu + petugas tiap tahap tercatat di garis waktu,
  dan stepper progres menyesuaikan labelnya. Device
  ditinggal: panel Barang di Workshop GTG menawarkan
  **Buat Tanda Terima Terhubung** satu tombol; status tanda
  terima mengikuti kartu (proses → siap diambil → sudah
  diambil). Aturan satu jadwal aktif per jenis per kartu
  tetap. Nilai baru perlu satu SQL idempoten
  `supabase/datang-ke-workshop.sql` (memperluas constraint
  jenis jadwal, status alur, dan tahap; bukti select di
  akhir); sebelum SQL itu dijalankan UI aman — menyimpan
  jenis/status baru ditolak dengan pesan menjalankan SQL
  tersebut dan data lama tidak berubah. Backup:
  `~/workspace/backups/it-gtg-datang-workshop-20261231-0646/`.
  Belum terbukti sampai SQL dijalankan Diyan dan satu
  pelanggan datang dicoba dari Booking sampai Diambil.
- **Datang ke Workshop: Ditunggu / Ditinggal (Diyan 14:47).**
  Form jadwal jenis Datang ke Workshop kini menawarkan
  pilihan satu ketuk **Ditunggu** (bawaan bila jadwalnya
  hari ini) dan **Ditinggal**. Ditunggu: Booking → Pelanggan
  Datang → **Dikerjakan di Workshop Ditunggu** → Selesai →
  Invoice → Lunas, tanpa Tanda Terima dan tanpa Siap
  Diambil/Diambil Pelanggan; tombolnya "Selesai — Pelanggan
  Menunggu". Ditinggal: Tanda Terima terhubung satu tombol,
  Siap Diambil, Diambil Pelanggan. Badge kartu Jadwal
  menyebut modenya, stepper dan garis waktu menyesuaikan
  label/durasinya. Mode tersimpan sebagai baris pertama
  catatan jadwal ("Mode workshop: Ditunggu/Ditinggal"),
  aman sebelum SQL apa pun.

### 27.30 Baris daftar mudah dipilih + label Selesai Tuntas (31 Desember 2026)

- **Hover + klik baris (Diyan 15:10).** Semua daftar tabel
  ter-highlight lembut teal GTG saat kursor di satu baris.
  Baris berdetail (Invoice, RAB, Tanda Terima, Pelanggan,
  Pembayaran, Laporan, Produk & Jasa, Jadwal ke Pekerjaan,
  Beranda) bisa diklik/diketuk di mana saja membuka detail,
  tidak harus judulnya. Kartu Pekerjaan klik area kosong
  membuka Detail Kartu; baris Persediaan membuka Sesuaikan
  Stok. Tombol/link/input di dalam baris tetap bekerja
  sendiri tanpa ikut membuka detail. Fokus keyboard jelas,
  Enter/Spasi membuka. Pengguna, Audit Log, Traffic, dan
  riwayat pergerakan tidak punya detail per baris: cukup
  highlight hover, klik tidak dipaksa. Komponen:
  `components/RowHoverEnhancer.tsx` + CSS `gtg-row-clickable`
  di `app/globals.css`. Backup:
  `~/workspace/backups/it-gtg-hover-baris-20261231-1510/`
  (restore: salin app/components/docs kembali, typecheck,
  build salinan terpisah, push selektif).
- **Label Selesai Tuntas (pilihan Diyan 15:11).** Hijau teal
  centang ganda di kartu Pekerjaan, Jadwal, daftar/detail
  Invoice hanya bila pekerjaan selesai, device sudah
  diantar/diambil bila relevan, invoice terbit, pembayaran
  lunas, tidak menunggu sparepart/kunjungan/jadwal aktif.
  Kurang satu labelnya menyebut kekurangan, mis. "Selesai ·
  Menunggu Pembayaran", "Selesai · Belum Diantar",
  "Selesai · Belum Invoice". Invoice Belum Terhubung tidak
  diklaim tuntas. Logika `lib/selesai-tuntas.ts`, tampilan
  `components/SelesaiTuntasLabel.tsx`, tidak tampil ke
  pelanggan/Print/WhatsApp.

### 27.31 History eksplisit di lokasi vs workshop (31 Desember 2026)

- Contoh Diyan: Jadwal Keluar instal ulang Windows di
  Office BVS selesai di tempat. Timeline, detail kartu, dan
  stepper beranimasi kini menyebut eksplisit **Dikerjakan
  di Lokasi · <nama tempat/alamat jadwal>** lalu **Selesai
  di Lokasi · <tempat>**, bukan Dikerjakan/Selesai generik.
  Stepper mini Jadwal/Pekerjaan memakai label yang sama;
  jalur Datang ke Workshop tetap Pelanggan Datang →
  Dikerjakan di Workshop → Siap Diambil → Selesai, dan
  cabang dibawa pulang berlabel Barang Dibawa ke Workshop.
- Analisa Durasi Laporan mengelompokkan tahap **Di Lokasi
  Pelanggan**, **Di Workshop GTG**, dan Tahap Lain, supaya
  lama kerja di lokasi tidak tercampur lama di workshop.

### 27.32 Satu aksi satu tempat, satu progres per kartu (31 Desember 2026)

- Screenshot Diyan: Lihat Invoice INV/00092 dobel di panel
  Terhubung dan tombol utama Jadwal, progres mini atas dan
  stepper bawah dobel. Aturan: satu aksi satu tempat, satu
  progres per kartu. Jadwal: progres mini dihapus, stepper
  Booking sampai Lunas satu-satunya progres; Lihat
  Pekerjaan hanya judul kartu, Lihat Invoice hanya tombol
  utama, panel Dokumen Terhubung Lain hanya RAB/Tanda
  Terima yang belum punya tombol sendiri dan hilang bila
  kosong. Detail Pekerjaan: baris RAB/Invoice/Tanda
  Terima/Jadwal teks ringkasan, tombol Lihat hanya di panel
  Terhubung. Detail RAB: Lihat Invoice hanya tombol aksi
  bawah, tidak di panel terhubung. Audit permukaan lain:
  Invoice/Tanda Terima/Pelanggan/Pembayaran satu tombol
  Lihat per dokumen, label status dan Selesai Tuntas beda
  makna, ringkasan daftar satu tempat.

### 27.33 Perbaikan label Selesai Tuntas invoice lunas (31 Desember 2026)

- Screenshot Diyan 15:20: INV/00092, INV/00093, INV/00107
  status Lunas tetapi label "Selesai · Menunggu Pembayaran".
- Penyebab persis: `lib/selesai-tuntas.ts` menyaring
  pembayaran per invoice tetapi tidak menyaring item, sehingga
  `deriveStatus` menjumlah item semua invoice sebagai total
  invoice ini; terbayar bersih selalu lebih kecil dari total
  membengkak itu. Status Lunas daftar benar karena
  `invoiceSummary` menyaring item dan pembayaran per invoice.
- Perbaikan: item dan pembayaran sama-sama disaring
  `invoice_id === inv.id` di `selesaiTuntasInfo`, satu tempat
  bersama untuk daftar/detail Invoice, Pekerjaan, dan Jadwal.
  Lunas = terbayar bersih refund >= total invoice itu, sisa 0,
  sumber yang sama dengan status Lunas. Invoice lunas
  terhubung pekerjaan selesai kini Selesai Tuntas.
- Backup: `~/workspace/backups/it-gtg-selesai-tuntas-lunas-20261231-1520/`
  (restore: salin lib/docs kembali, typecheck, build salinan
  terpisah, push selektif).

### 27.34 Stepper progres bisa diklik (31 Desember 2026)

- Diyan 15:29: progres kalau diklik update bagaimana, dan
  stepper menampilkan semua tahap termasuk workshop/antar
  kembali tercentang padahal Selesai di Lokasi.
- Stepper kini hanya jalur nyata kartu itu. Cabang Barang
  Dibawa ke Workshop, Siap Diantar, Antar Kembali hanya tampil
  bila tahapnya tercatat/aktif dan kartu tidak berakhir
  Selesai di Lokasi. Survey/RAB dan Sparepart sama.
- Tahap selesai/aktif diklik: panel dekat stepper menampilkan
  waktu, lama tahap, dan penanda dicatat belakangan/data lama.
  Saat Dikerjakan di Lokasi panel menawarkan Selesai di Lokasi
  dan Barang Dibawa ke Workshop.
- Tahap berikutnya diklik: konfirmasi singkat Ya Update/Batal,
  notice proses/berhasil/gagal dekat stepper, waktu tercatat
  otomatis. Tahap jauh nonaktif dengan kunci dan alasan
  "Belum waktunya". Invoice/Lunas/Antar Kembali/Sparepart
  beralasan jelas karena jalurnya tombol utama/form/detail.
- Target sentuh minimal 44px, HP mudah ketuk, UI modern 2026.
  Tombol utama kartu tetap jalan tercepat. Berlaku Jadwal dan
  Pekerjaan; detail Invoice stepper baca detail saja.
- Backup: `~/workspace/backups/it-gtg-stepper-klik-20261231-1529/`.
- Penegasan jalur workshop (Diyan 15:32): tahap paling mudah
  diklik dari stepper dan tombol utama dengan label persis
  kejadian: Pengambilan · Barang Dibawa ke Workshop →
  Dikerjakan di Workshop → Selesai · Siap Diantar → Antar
  Kembali → Selesai; pelanggan datang ditinggal berakhir
  Diambil Pelanggan. Waktu/durasi tiap tahap tercatat, panel
  tahap workshop menampilkan satu tombol Tanda Terima
  terhubung (Buat/Lihat bernomor). Jalur workshop tidak
  dicampur jalur Selesai di Lokasi.
- Waktu proses inti (Diyan 15:33): panel di stepper kartu/
  detail menampilkan Mulai Dikerjakan, Selesai Dikerjakan,
  Siap Diantar, Berangkat Antar Kembali, Diterima Pelanggan
  dengan tanggal jam WITA dan durasi selesai/berjalan hidup
  bergerak tiap detik. Analisa Durasi memakai catatan tahap
  yang sama.

### 27.35 Edit Riwayat Tahap kasus lewat (31 Desember 2026)

- Screenshot Diyan 15:42 INV/00092: Selesai Tuntas benar,
  tetapi stepper masih menampilkan Pengambilan Barang Dibawa
  ke Workshop, Dikerjakan di Workshop, Siap Diantar, Antar
  Kembali padahal Selesai di Lokasi; Waktu Proses Inti salah
  memakai waktu klik 31 Desember 15.27 untuk pekerjaan lama.
- Penyebab: tahap workshop salah tercatat sesudah pekerjaan
  selesai dianggap jalur nyata. Kini tahap workshop/antar yang
  tercatat sesudah Selesai di Lokasi/selesai tidak ditampilkan
  sebagai jalur nyata, ada peringatan dekat stepper, dan
  Waktu Proses Inti jalur lokasi hanya Mulai/Selesai
  Dikerjakan dari riwayat terkoreksi. Waktu klik hari ini
  tidak dikarang untuk pekerjaan lama; tahap tanpa waktu
  tampil belum tercatat.
- Admin: tombol **Edit Riwayat Tahap** dekat stepper di
  Jadwal, Pekerjaan, detail Invoice. Ubah jalur (Selesai di
  Lokasi, Workshop Antar Kembali, Datang Ditunggu/Ditinggal,
  Masih Berjalan), tanggal jam WITA tiap tahap, hapus tahap
  salah, tambah tahap, tandai dicatat belakangan. Konfirmasi
  wajib, notice proses/berhasil/gagal dekat stepper, tercatat
  Audit Log `edit-riwayat-tahap`. Invoice/pembayaran tidak
  diubah. Teknisi tidak melihat tombol dan store menolak.
- SQL sekali jalan `supabase/edit-riwayat-tahap.sql`: policy
  update/delete `work_stage_events` khusus admin. Sebelum SQL
  simpan ditolak berpesan jelas dan riwayat lama tidak berubah;
  tampilan jalur nyata tetap benar tanpa SQL.
- Backup: `~/workspace/backups/it-gtg-edit-riwayat-tahap-20261231-1542/`.

### 27.36 Perbaikan simpan Edit Riwayat Tahap (31 Desember 2026)

- Diyan menjalankan SQL 15 sukses 15:52 WITA
  (`edit_admin_ada=true`, `hapus_admin_ada=true`), tetapi
  simpan tetap gagal berpesan menjalankan SQL lagi.
- Penyebab persis bukan RLS: store mengirim
  `source='edit_riwayat'`, sedangkan constraint
  `work_stage_events_source_check` dari SQL waktu tahap hanya
  menerima `edit`. Upsert ditolak constraint, lalu pesan
  generik lama menyembunyikan error aslinya.
- Perbaikan kode tanpa SQL baru: source menjadi `edit`,
  `created_by` memakai admin yang mengedit agar policy insert
  upsert terpenuhi, delete/upsert memeriksa baris hasil, dan
  pesan gagal menampilkan sebab asli. SQL 15 tidak diulang.
- Backup:
  `~/workspace/backups/it-gtg-edit-riwayat-source-20261231-1556/`.

### 27.37 Prototype proses diterapkan ke sistem utama (31 Desember 2026)

- Diyan menyetujui prototype proses 16:18 WITA dan memilih
  Terapkan ke sistem utama. Checklist: backup, panel hasil
  pemeriksaan, tanda terima ringkas Jadwal, invoice hasil
  pemeriksaan, dokumentasi, typecheck/build, push selektif,
  verifikasi live.
- Panel **Hasil Pemeriksaan** di kartu Pekerjaan dan Jadwal
  saat Barang di Workshop/Dikerjakan di Workshop, empat jalan:
  **Hanya Service** langsung Siap Diantar/Siap Diambil/Selesai
  ditunggu; **Perlu Penggantian Part** lewat RAB dan persetujuan
  pelanggan dulu, sesudah RAB disetujui tombol yang sama
  menyelesaikan ke Siap Diantar/Siap Diambil; **Menunggu
  Sparepart** membuka form sparepart/estimasi yang sudah ada;
  **Gagal · Tidak Bisa Diservice** penyebab wajib, barang
  Siap Diantar/Siap Diambil apa adanya.
- Hasil pemeriksaan disimpan sebagai penanda di catatan kartu
  (`lib/hasil-pemeriksaan.ts`), tanpa SQL baru, UI aman.
  Notice proses/berhasil/gagal di dekat tombol panel.
- Invoice dari kartu membawa detail hasil pemeriksaan ke item
  pertama; gagal menyebut penyebab dan perangkat dikembalikan
  dalam keadaan sama. Bila belum ada item, item Pemeriksaan
  Rp0 dibuat untuk diisi harga biaya cek bila ada.
- Tanda Terima ringkas di Jadwal jalur workshop: nomor,
  status, satu tombol Lihat/Buat. Tombol tanda terima di
  stepper Jadwal dihapus agar tidak dobel.
- Stepper jalur nyata bisa diklik, Waktu Proses Inti,
  Selesai Tuntas, dan Edit Riwayat Tahap kasus lewat tetap
  seperti Bab 27.30-27.36.
- Backup: `~/workspace/backups/it-gtg-prototype-proses-20261231-1618/`
  dengan README-RESTORE.txt.

### 27.38 Edit per tahap progres (31 Desember 2026)

- Diyan memilih Buatkan edit per tahap progres 16:32 WITA,
  kasus yang sudah lewat saja, tidak membuat proses lagi.
- Di stepper Jadwal, Pekerjaan, dan detail Invoice, admin
  mengklik tahap selesai/aktif lalu **Edit Tahap Ini** atau
  **Tambah Tahap Ini** bila belum tercatat. Form kecil hanya
  tahap itu: tanggal jam WITA, keterangan tahap, dicatat
  belakangan, Simpan Tahap Ini, Hapus Tahap berkonfirmasi.
- Hanya tahap yang dipilih berubah; tahap lain, invoice, dan
  pembayaran tidak berubah. Notice proses/berhasil/gagal dekat
  stepper, tercatat Audit Log `edit-tahap-progres`.
- Tahap Invoice/Lunas tidak diedit di stepper karena sumbernya
  dokumen dan pembayaran nyata. Edit Riwayat Tahap form penuh
  tetap untuk koreksi jalur.
- Keterangan tahap memakai kolom `work_stage_events.note`
  dari SQL 16 `supabase/edit-per-tahap.sql` sekali jalan.
  Sebelum SQL, tanggal jam/hapus tahap tetap tersimpan dan
  notice menyebut keterangan menunggu SQL 16.
- Backup: `~/workspace/backups/it-gtg-edit-per-tahap-20261231-1633/`
  dengan README-RESTORE.txt.

### 27.39 Sinkronisasi tanda terima dua arah (31 Desember 2026)

- Diyan melaporkan 16:45 WITA tanda terima tidak bisa sync.
  Penyebab: sync kartu ke tanda terima hanya dipanggil dari
  `setWorkFlow`, sedangkan Hasil Pemeriksaan, edit form, edit
  riwayat, dan beberapa tombol Jadwal/Pekerjaan menyimpan lewat
  `saveWork` langsung. Label juga masih status generik database
  (`proses`, `siap_diambil`) dan tanda terima yang sudah kembali
  disembunyikan dari panel Jadwal sehingga tampak belum dibuat.
- Perbaikan satu pintu: `saveWork` selalu menyinkronkan tanda
  terima terhubung sesudah kartu tersimpan, memeriksa baris hasil
  update database, memperbarui state dan cache lokal, lalu reload.
  Gagal sync dilaporkan dekat tombol, tidak diam.
- Label persis sama di Jadwal, Pekerjaan, daftar, detail, dan
  dokumen tanda terima: Barang di Workshop, Siap Diantar, Sedang
  Diantar, Sudah Dikembalikan, Siap Diambil, Diambil Pelanggan.
  Nomor dan satu tombol ringkas Jadwal sama dengan detail.
- Arah sebaliknya mengikuti jalur nyata: datang ditinggal menjadi
  Siap Diambil/Diambil Pelanggan; dibawa ke workshop menjadi
  Siap Diantar/Selesai. Edit tanda terima tidak bisa mengembalikan
  status lama karena status diturunkan dari kartu terhubung.
- Satu tanda terima aktif per kartu tetap dijaga; yang sudah
  kembali tetap tampil sebagai riwayat, bukan dibuat dobel.
- Backup: `~/workspace/backups/it-gtg-sync-tanda-terima-20261231-1645/`
  dengan README-RESTORE.txt. Tanpa SQL baru.

### 27.40 Mulai Dikerjakan dan status akhir jalur workshop (31 Desember 2026)

- Screenshot Diyan Jadwal INV/00092 16:48 WITA: stepper jalur
  workshop sampai Lunas, tetapi status tertulis Selesai di
  Lokasi dan Waktu Proses Inti Mulai Dikerjakan "belum",
  padahal tahap dikerjakan tercentang dari riwayat edit.
- Mulai Dikerjakan kini diambil dari tahap Dikerjakan di
  Lokasi/Dikerjakan di Workshop pertama yang tercatat; bila
  riwayat lama hanya mencatat Pengambilan/Berangkat/started_at,
  waktu nyata pertama itu dipakai, tidak dikarang.
- Status akhir konsisten jalur nyata: ada pengambilan/siap
  diantar/antar kembali berarti Selesai · Sudah Dikembalikan;
  siap/diambil pelanggan berarti Selesai · Diambil Pelanggan;
  Selesai di Lokasi hanya tanpa jalur workshop.
- Contoh proses tertulis sesuai sistem sekarang:
  `CONTOH-PROSES-SISTEM-SEKARANG-IT-GTG.md`.

### 27.41 Urutan Edit Riwayat mengikuti jalur nyata (31 Desember 2026)

- Screenshot Diyan 16:51 WITA: dropdown Antar Kembali sebelum
  Dikerjakan di Workshop dan baris tahap campur membingungkan.
- Dropdown dan baris kini mengikuti urutan jalur nyata, contoh
  workshop antar: Booking, Terjadwal, Berangkat, Dikerjakan di
  Lokasi, Pengambilan Barang Dibawa ke Workshop, Dikerjakan di
  Workshop, Selesai Siap Diantar, Antar Kembali, Diterima
  Pelanggan Selesai.
- Tahap yang sudah ada nonaktif di dropdown bertanda sudah ada,
  Tambah Tahap mengambil tahap berikutnya yang belum ada dan
  menyisipkannya pada posisi urutan, tanggal jam yang tidak
  kronologis diberi peringatan dan tidak bisa disimpan.
- Tebakan jalur memprioritaskan pengambilan/antar sebagai
  workshop antar, bukan datang ke workshop.
- Backup: `~/workspace/backups/it-gtg-edit-riwayat-urutan-20261231-1651/`.

### 27.42 Tombol aksi Produk & Jasa rata (1 Januari 2027)

- Screenshot Diyan 08:13 WITA mode daftar Produk: lebar tombol
  mengikuti panjang label, baris **Aktifkan** lebih sempit sehingga
  kolom Edit/Harga bergeser dari baris **Nonaktifkan**.
- Perbaikan `components/CatalogPage.tsx`: tombol aksi kini grid
  kolom tetap di desktop — Edit 88px, Nonaktifkan/Aktifkan 136px,
  Hapus 96px (total 336px); jasa ditambah Buat Invoice 136px di
  depan (total 480px) agar tiga kolom lain tetap sejajar dengan
  baris produk. Jasa nonaktif mempertahankan slot Buat Invoice
  sebagai penanda — di mode daftar/tabel.
- HP: grid cair proporsional selebar baris (jasa 2 kolom), target
  sentuh tetap >= 48px, tidak overflow. Mode kartu selebar kartu
  dengan proporsi sama. Mode tabel lebar minimum 980px.
- Tanpa SQL, tanpa perubahan data/fungsi. Backup:
  `~/workspace/backups/it-gtg-tombol-aksi-produk-jasa-rata-20270101-0813/`
  dengan README-RESTORE.txt.

### 27.43 Workflow simple 6 status utama + Menunggu generik (2 Januari 2027)

- Keputusan Diyan sesudah prototype/diagram workflow simple:
  tampilan utama kartu cukup 6 status — **Booking, Terjadwal,
  Dikerjakan, Menunggu, Selesai, Selesai Tuntas**. Status alur lama
  (`flow_status` 19 nilai) TIDAK diganti; status utama + substatus
  turunan murni di `lib/workflow-simple.ts` dari flow lama, dokumen
  terhubung, dan pembayaran. Data dan riwayat lama utuh.
- Kartu Pekerjaan dan Jadwal menampilkan status utama • substatus
  (mis. **Menunggu • Konfirmasi Owner**, **Selesai • Invoice Belum
  Lunas**, **Selesai Tuntas • Lunas**), keterangan 1 baris, langkah
  berikutnya, satu tombol utama, dan bar progres 6 tahap.
- Menunggu generik baru (`components/MenungguForm.tsx`, dipakai
  Pekerjaan + Jadwal): jenis Konfirmasi Owner, Persetujuan RAB,
  Sparepart, Alat Tidak Dibawa, Jadwal Ulang, Pembayaran; pihak
  yang ditunggu, keterangan, alat/part (wajib untuk Sparepart dan
  Alat Tidak Dibawa), estimasi follow-up, langkah berikutnya —
  semua wajib, notice memproses/berhasil/gagal+penyebab di samping
  tombol simpan dan di kartu. Contoh kasus: datang ke pelanggan,
  alat pengganti tidak dibawa, perlu penggantian, menunggu owner.
- Penyimpanan: kolom `waiting_kind/party/note/tool/follow_up/
  next_step/since` di `work_records` (SQL idempoten
  `supabase/menunggu-generik.sql`, dijalankan Diyan sekali; sebelum
  SQL, simpan Menunggu ditolak dengan pesan SQL agar keterangan
  tidak hilang diam-diam, kartu biasa tetap bisa disimpan). Flow
  kartu memakai nilai lama: ditunda (generik), menunggu_sparepart,
  menunggu_persetujuan_rab. Keluar dari Menunggu membersihkan
  keterangan kini; riwayat tahap + audit log tetap mencatat.
- Detail Kartu bertab: Ringkasan, Riwayat Proses (dilipat), Jadwal,
  RAB, Invoice, Tanda Terima, Foto/Catatan. Stepper detail dan
  Edit Riwayat tetap seperti sebelumnya.
- Perlu Perhatian menambah follow-up Menunggu yang jatuh tempo
  hari ini/sudah lewat, menaut ke kartunya.
- Aturan lama dipertahankan: satu pasangan dokumen, RAB belum
  disetujui tidak boleh keluar/berangkat, harga hanya katalog,
  tanda terima sync dua arah, komplain garansi kartu baru, audit
  log (ditambah kejadian masuk/keluar Menunggu), Edit Riwayat.
- Backup sebelum ubah:
  `~/workspace/backups/it-gtg-sebelum-workflow-simple-20270102-0722/`
  (tar kode + README-RESTORE.md).
- Typecheck dan build lulus. Cek visual HP/desktop dan simpan
  Menunggu sesudah login + SQL tetap perlu Diyan.

### 27.44 Catatan Masalah & Hasil + Laporan Hasil Pekerjaan (2 Januari 2027)

- Keputusan Diyan menyetujui rekomendasi laporan Catatan Masalah
  dan template final Laporan Hasil. Satu sumber cerita masalah:
  panel **Catatan Masalah & Hasil** per case di detail kartu
  pekerjaan (tab Masalah & Hasil; tab Foto/Catatan lama diganti
  tab ini, foto ada di dalamnya). Satu kartu boleh banyak case,
  tiap case: keluhan awal, masalah ditemukan (wajib), penyebab,
  tindakan dilakukan (wajib Menunggu/Selesai), alat/part
  dibutuhkan/diganti, hasil akhir (wajib Selesai, pilihan cepat
  hasil pemeriksaan workshop tersedia), rekomendasi, status
  Terbuka/Menunggu/Selesai, catatan internal terpisah yang tidak
  pernah tampil ke pelanggan. Kartu tidak bisa masuk Selesai
  selama masih ada case Terbuka/Menunggu. Status case mengikuti
  Menunggu kartu (masuk Menunggu -> case Menunggu, keluar ->
  Terbuka lagi).
- Foto per case: Sebelum/Proses Kerja/Sesudah, kompres di browser
  (preset workPhoto ±300 KB), keterangan, pilihan Tampil Report /
  Internal. Storage bucket privat baru `work-photos` + signed URL
  1 jam; foto pelanggan tidak publik dan tidak ke Telegram.
  Backup R2 tidak dipakai: aplikasi it.gtg tidak punya jalur R2
  yang aman tanpa secret baru, jadi tidak dipaksakan.
- Sinkronisasi: kartu Pekerjaan dan Jadwal menampilkan status,
  substatus, masalah singkat, dan langkah berikutnya live dari
  case; Riwayat Proses menampilkan ringkasan case live. Tanda
  Terima dibuat OTOMATIS hanya saat barang dibawa ke workshop /
  diterima GTG (transisi masuk Barang di Workshop/Dikerjakan di
  Workshop, bukan mode Ditunggu, bukan pekerjaan di lokasi), isi
  keluhan/kondisi/tujuan dari kartu + case; sync status dua arah
  lama dipertahankan, satu tanda terima aktif per kartu. RAB
  snapshot masalah + part dibutuhkan saat RAB dibuat; Invoice
  snapshot masalah/tindakan/hasil saat invoice dibuat (detail item
  pertama, terisi juga di form baru); tanda terima manual baru
  terisi dari case. Dokumen terkirim tidak berubah diam-diam.
  Laporan CCTV (laporan.gtg.my.id, database terpisah, belum ada
  tautan aman ke kartu) menjadi tahap berikut, tidak dipaksakan.
- Tab **Laporan Hasil** di detail kartu: tombol Buat Laporan
  sesudah Selesai (semua case harus Selesai), isi dibekukan
  snapshot (tanpa internal/modal/rahasia), nomor LH/00001 dst.
  Template formal dua kolom label-isi, kop resmi dokumen
  (`DocumentHeader` Brand.tsx), ringkasan hasil, proses ringkas
  maks 5 langkah, 3 foto Tampil Report pertama per jenis,
  garansi termasuk tanpa hari pasti, tanda tangan teknisi dan
  pelanggan, cetak tepat 1 lembar A4 untuk case normal
  (print-area/doc-sheet), HP isi 16px label biru di atas isi dan
  tombol >= 48px. Kirim WhatsApp link + PIN dan salin pesan/PIN
  pola dokumen existing; Print/Unduh; tautan aktif/nonaktif,
  tautan baru, PIN baru — semua dengan notice di samping tombol.
  Halaman publik `/laporan-hasil/<token>` meminta PIN (tidak di
  URL), diverifikasi API server `/api/laporan-hasil` (service
  role existing, PIN salah 5x terkunci 15 menit), foto tampil
  signed URL privat.
- Menu Laporan menambah daftar **Laporan Hasil Pekerjaan**;
  klik kembali ke kartu asal tab Laporan Hasil.
- SQL idempoten SATU paket `supabase/catatan-masalah-laporan-hasil.sql`
  (dijalankan Diyan sekali): Bagian 1 Menunggu Generik (digabung,
  aman diulang walau sudah pernah jalan), helper kepemilikan,
  tabel `work_problems`, `work_problem_photos`, `work_reports`,
  RLS teknisi-hanya-buatan-sendiri/admin semua/anon tertutup,
  bucket privat `work-photos` + policy mengikuti kepemilikan
  kartu. Sebelum SQL dijalankan sistem lama tetap jalan; panel
  menampilkan pesan SQL dan simpan fitur baru/Menunggu ditolak
  jelas agar data tidak hilang diam-diam. Audit log mencatat
  buat/ubah/hapus case, foto, laporan, tautan, dan PIN.
- Aturan lama dipertahankan: satu pasangan dokumen, RAB belum
  disetujui tidak boleh keluar, harga hanya katalog, tanda terima
  sync dua arah, komplain garansi, Edit Riwayat, data lama aman.
- Backup sebelum ubah:
  `~/workspace/backups/it-gtg-sebelum-catatan-masalah-20270102-1621/`
  (tar kode + README-RESTORE.md).
- Typecheck dan build lulus. Cek visual HP/desktop, simpan case/
  foto/laporan sesudah login + SQL, dan cetak A4 fisik tetap perlu
  Diyan.
