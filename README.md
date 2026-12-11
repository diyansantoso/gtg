# GTG COMPUTER

Aplikasi web **catatan pekerjaan harian + invoice digital** untuk GTG Computer:
catat pekerjaan, kelola pelanggan & katalog produk, buat invoice bernomor otomatis
yang bisa dicetak **A4/A5**, diunduh PDF, dan **dibagikan ke pelanggan via
tautan online + WhatsApp**. Dilengkapi pengelolaan pengguna (Admin/Teknisi),
dashboard, dan laporan pendapatan/piutang.

Stack: Next.js 14 (App Router) + React 18 + TypeScript + Tailwind CSS +
Supabase (PostgreSQL, Auth, RLS). Domain produksi: **it.gtg.my.id**.
Spesifikasi lengkap ada di [`docs/PRD.md`](docs/PRD.md).

## Menjalankan lokal / mode demo

```bash
npm install
npm run dev
```

Tanpa environment Supabase, aplikasi berjalan dalam **Mode Demo**: data contoh
tersimpan di localStorage browser dan semua CRUD berfungsi lokal.
Akun contoh:

- Admin: `admin@gtgcomputer.my.id` / `admin123`
- Teknisi: `teknisi@gtgcomputer.my.id` / `teknisi123`

Invoice contoh publik (mode demo): `/invoice/contoh-token` (INV/00090).

Untuk mode penuh lokal, salin `.env.example` menjadi `.env.local` dan isi
kredensial Supabase.

## Go-live (berurutan)

1. **Jalankan SQL** — buka project Supabase **GTG Admin** yang sudah ada →
   SQL Editor → New query → tempel seluruh isi
   [`supabase/schema.sql`](supabase/schema.sql) → Run.
   Skema ini aditif & idempoten: tidak mengubah tabel/panel admin existing,
   hanya menambah tabel GTG COMPUTER dan kolom `clients.is_active`.
2. **Deploy Vercel** — import repo `diyansantoso/gtg` di Vercel
   (framework Next.js terdeteksi otomatis).
3. **Isi 3 Environment Variable** di Vercel sebelum/sesudah deploy pertama
   (Settings → Environment Variables), lalu redeploy:
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL (Supabase → Settings → API)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon public key
   - `SUPABASE_SERVICE_ROLE_KEY` — service_role key (**rahasia**, server saja;
     dibutuhkan menu Pengguna untuk membuat/reset akun)
4. **Domain** — di Vercel tambahkan domain `it.gtg.my.id`, lalu buat record
   DNS sesuai petunjuk Vercel di Cloudflare (umumnya CNAME `it` →
   `cname.vercel-dns.com`). Situs utama gtg.my.id tidak terganggu.
5. **Daftar akun** — buka aplikasi, daftar dengan email pemilik.
   Bila pendaftaran email dimatikan di Supabase Auth, buat pengguna lewat
   Supabase Dashboard → Authentication → Users → Add user.
6. **Jadikan admin** — di SQL Editor jalankan:
   ```sql
   update public.profiles set role = 'admin'
   where email = 'email-anda@contoh.com';
   ```
   Lalu logout dan login lagi. Pengguna berikutnya dibuat dari menu
   **Pengguna** di aplikasi.
7. **Ping anti-pause** — project Supabase gratis di-pause bila aktivitas
   sangat rendah ±7 hari. Pasang ping keep-alive berkala (beberapa request
   ringan per hari ke REST API project). Langkah ini dicatat sebagai tugas
   agen utama saat go-live.
8. **Atur Site URL Supabase** — Authentication → URL Configuration:
   Site URL `https://it.gtg.my.id`, Redirect URLs
   `https://it.gtg.my.id/**` agar email konfirmasi/reset tidak nyasar.

## Keamanan

- Row Level Security aktif di semua tabel GTG COMPUTER; hanya pengguna login
  yang dapat mengakses data operasional. Profil & pengaturan hanya dapat
  diubah Admin.
- Invoice publik hanya dapat dibaca lewat fungsi RPC `get_public_invoice`
  dengan token acak 36 karakter hex dan hanya bila tautan diaktifkan.
  Tidak ada policy publik pada tabel mana pun dan daftar invoice tidak dapat
  ditelusuri dari luar. Tautan dapat dinonaktifkan/diganti dari halaman invoice.
- `SUPABASE_SERVICE_ROLE_KEY` hanya dibaca di server (API route
  `app/api/admin/users`), tidak pernah dikirim ke browser. Jangan diberi
  awalan `NEXT_PUBLIC_`, jangan dibagikan, jangan di-commit.
- Pengguna nonaktif ditolak saat login; riwayat datanya tetap tersimpan.
- Status invoice dihitung dari riwayat pembayaran, bukan diketik manual.
- Stok produk terlacak diatur trigger database: berkurang saat invoice terbit,
  kembali saat invoice dibatalkan/dihapus.

## Struktur

```
app/            halaman (dashboard, pekerjaan, invoice, produk, pelanggan,
                pengguna, laporan, pengaturan, login, daftar, API admin)
components/     Shell (sidebar + navigasi bawah), UI dasar, pratinjau invoice
lib/            tipe, utilitas, klien Supabase, data contoh, store data
supabase/       schema.sql (aditif & idempoten untuk project GTG Admin)
docs/PRD.md     Product Requirements Document
```
