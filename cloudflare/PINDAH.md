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

## 3. Pindah domain (malam, saat sepi)
1. Cloudflare > Add a domain > `ayatreels.biz.id` > Free.
2. Pastikan catatan DNS ini ikut tersalin: A `@` 216.198.79.1 (DNS only), CNAME `www` cname.vercel-dns.com (DNS only), TXT `google-site-verification=...`, dan catatan lain yang ada di panel DomaiNesia.
3. DomaiNesia > domain > Nameserver: ganti dengan dua nameserver dari Cloudflare. Selama menunggu, web tetap dilayani Vercel.
4. Setelah status domain Active: hapus catatan A `@`, lalu Workers & Pages > ayatreels > Settings > Domains & Routes > Add > Custom domain > `ayatreels.biz.id`.
5. Rules > Redirect Rules: `www.ayatreels.biz.id/*` ke `https://ayatreels.biz.id/$1` (301). Catatan `www` diubah ke Proxied.
6. Cek: buka web, login Google, buat video, admin, dashboard bisnis.

Kalau ada masalah: hapus Custom domain, pasang lagi catatan A `@` 216.198.79.1 (DNS only). Web kembali ke Vercel.

## 4. Setelah pindah
- Jangan hapus proyek `murotal` di Vercel: link lama murotal-one.vercel.app dialihkan dari sana.
- Tayangkan perubahan dengan `npx wrangler deploy`, atau sambungkan GitHub di Settings > Build (root directory `cloudflare`).
