# Pindah dari Vercel ke Cloudflare

Alamat uji: lihat hasil `npx wrangler deploy` (jalankan di folder `cloudflare`). Fungsi server dipakai bersama dengan Vercel (folder `api`).

## 1. Kunci rahasia (sekali saja)
Cloudflare > Workers & Pages > ayatreels > Settings > Variables and Secrets > Add, tipe **Secret**:

| Nama | Isi |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Project Settings > API Keys (secret / service_role) |
| `ADMIN_EMAIL` | email akun admin |
| `META_TOKEN` | token Meta yang sama dengan di Vercel |

Tanpa kunci ini web tetap jalan, tetapi halaman admin dan laporan pendaftaran ke Meta tidak aktif.

## 2. Uji di alamat sementara
Login dengan email dan kata sandi (login Google baru jalan di domain asli), buat satu video, buka `/iklan`.

## 3. Domain (sudah pindah 13 Desember 2026)
- Nameserver di DomaiNesia menunjuk ke Cloudflare.
- DNS: A `@` 216.198.79.1 (Proxied), CNAME `www` cname.vercel-dns.com (Proxied), TXT verifikasi Google.
- Worker dipasang lewat **Route** `ayatreels.biz.id/*` (Workers & Pages > ayatreels > Domains), mode **Fail open**: kalau jatah harian Worker habis, permintaan diteruskan ke Vercel. Jangan menaruh `routes` di `wrangler.jsonc`, karena Route diatur dari dasbor.
- SSL/TLS: mode Full, Always Use HTTPS menyala. Redirect Rules: `www` ke domain utama (301).

Kalau ada masalah: ubah catatan A `@` menjadi DNS only. Web kembali ke Vercel.

## 4. Setelah pindah
- Jangan hapus proyek `murotal` di Vercel: link lama murotal-one.vercel.app dialihkan dari sana, dan proyek itu juga cadangan.
- Tayangkan manual kalau perlu: `npx wrangler deploy` di folder `cloudflare`.
