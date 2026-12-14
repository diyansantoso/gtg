# Bot Telegram Pelanggan GTG COMPUTER — Panduan Pasang

Bot khusus pelanggan untuk cek **tanda terima, invoice, dan RAB**.
Pelanggan ketuk tautan Telegram di pesan WhatsApp, masukkan PIN
tanda tangan dokumen yang sama, lalu melihat ringkasan status.
Bila status berubah, pelanggan yang pernah membuka bot menerima
notifikasi otomatis. WhatsApp tetap jalur utama.

Bot berjalan sebagai webhook di Vercel yang sama dengan
it.gtg.my.id, hanya membaca Supabase, dan tidak mengganggu sistem
yang sudah berjalan. Selama langkah di bawah belum selesai, bot
nonaktif rapi dan aplikasi normal seperti biasa.

## Langkah manual (sekali saja, ±10 menit)

### 1. Buat bot di Telegram

1. Buka Telegram, cari **@BotFather**, ketuk Start.
2. Kirim perintah `/newbot`.
3. Isi nama tampilan, contoh: `GTG Computer`.
4. Isi username bot, harus berakhiran `bot`, contoh:
   `GTGComputerBot` (kalau sudah dipakai, coba nama lain).
5. BotFather memberi **token**. Simpan baik-baik.
   **Jangan kirim token ini ke chat mana pun, termasuk ke Muse.**

### 2. Jalankan SQL sesi bot

1. Buka Supabase project **gtg** → SQL Editor → New query.
2. Tempel seluruh isi `supabase/telegram-bot.sql` → Run.
   (Idempoten, aman dijalankan ulang.)

### 3. Isi Environment Variables di Vercel

Buka Vercel → project it.gtg.my.id → Settings →
Environment Variables, tambahkan:

| Nama | Isi |
|---|---|
| `TELEGRAM_BOT_TOKEN` | token dari BotFather (langkah 1) |
| `TELEGRAM_WEBHOOK_SECRET` | kata rahasia bebas buatan sendiri, contoh gabungan huruf+angka panjang |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | username bot tanpa @, contoh `GTGComputerBot` |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key dari Supabase → Settings → API (kalau belum ada; jangan diberi awalan NEXT_PUBLIC_) |

Lalu **Redeploy** project-nya (Deployments → titik tiga →
Redeploy) supaya variabel baru terbaca.

### 4. Pasang webhook

Jalankan perintah ini sekali dari komputer/HP (ganti
`KATA_RAHASIA_SAYA` dengan isi `TELEGRAM_WEBHOOK_SECRET`):

```bash
curl -X POST https://it.gtg.my.id/api/telegram/setup \
  -H "x-telegram-setup-secret: KATA_RAHASIA_SAYA"
```

Jawaban yang benar: `{"ok":true}`.

### 5. Tes sendiri

1. Buka detail tanda terima/invoice/RAB di aplikasi, kirim
   WhatsApp ke nomor sendiri. Di pesan sekarang ada baris
   "Cek status kapan saja via Telegram: ..." (muncul setelah
   `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` terisi + redeploy).
2. Ketuk tautan Telegram itu, masukkan PIN dokumen.
3. Ringkasan + tombol Cek Lagi / Lihat Riwayat / Hubungi via
   WhatsApp harus tampil.
4. Ubah status dokumen di aplikasi; notifikasi Telegram harus
   masuk otomatis.

Cek kesehatan bot kapan saja: buka
`https://it.gtg.my.id/api/telegram/webhook` — harus tampil
`bot_configured: true` dan `service_key_configured: true`.

## Keamanan

- Kode dokumen acak panjang (bukan nomor urut), hanya pemilik
  tautan/kode + PIN yang bisa membuka rincian.
- PIN sama dengan PIN tanda tangan; 5 kali salah = terkunci
  15 menit (penghitung yang sama dengan tanda tangan).
- Bot hanya menampilkan ringkasan: tanpa alamat, nomor HP, atau
  data sensitif pelanggan.
- Token bot hanya tersimpan sebagai rahasia di Vercel.
- Pelanggan bisa ketik `/stop` di bot untuk berhenti menerima
  notifikasi.
