# Perawatan Murotal (paket gratis)

## A. Sekali saja: pemasangan

### 1. Jalankan SQL perbaikan
1. Buka Supabase Dashboard → **SQL Editor** → **New query**.
2. Tempel seluruh isi `supabase/2026-12-06-skala.sql`, lalu klik **Run**.
3. Cek hasilnya dengan query ini (jalankan terpisah):
   ```sql
   select public.promo_sold('early3');
   select count(*) from public.admin_users();
   ```

Isi SQL tersebut:
- membuat tabel `pro_requests`, yang sebelumnya tidak ada sehingga tombol "Ajukan Pro" gagal;
- membuat fungsi hitung cepat, supaya server tidak perlu membaca semua user satu per satu;
- menambah index dan batas panjang isian untuk mencegah spam.

Kode di folder `api/` tetap berjalan walaupun SQL belum dijalankan, karena otomatis memakai cara lama. Tetapi setelah SQL dijalankan, kinerjanya jauh lebih cepat.

### 2. Pasang SMTP sendiri (wajib sebelum iklan besar)
SMTP bawaan Supabase hanya mengirim beberapa email per jam. Akibatnya, pendaftar baru tidak menerima email konfirmasi.
1. Daftar di **Resend** (gratis 3.000 email/bulan) atau **Brevo** (gratis 300 email/hari), lalu verifikasi domain.
2. Supabase → **Authentication → Emails → SMTP Settings** → aktifkan, lalu isi host, port, user, dan password dari penyedia tersebut.
3. Supabase → **Authentication → Rate Limits**: naikkan batas email per jam.

### 3. Aktifkan backup & ping otomatis (GitHub Actions)
1. Supabase → tombol **Connect** → pilih **Session pooler** → salin URI-nya, lalu ganti `[YOUR-PASSWORD]` dengan password database.
   Gunakan *Session pooler*, bukan *Direct*, karena server GitHub tidak mendukung IPv6.
2. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `SUPABASE_DB_URL` = URI dari langkah 1
   - `BACKUP_PASSPHRASE` = kata sandi panjang buatan sendiri. **Simpan di tempat aman.** Tanpa kata sandi ini, backup tidak bisa dibuka.
3. Buka tab **Actions → Rawat Supabase → Run workflow** untuk mencoba. Hasilnya harus berwarna hijau.

Setelah itu, workflow berjalan otomatis:
- **setiap hari**: ping database, supaya proyek Supabase gratis tidak di-pause setelah 7 hari tidak aktif;
- **setiap Minggu**: backup terenkripsi, tersimpan 30 hari di Actions → run terkait → *Artifacts*.

> Repo ini **publik**, jadi backup selalu dienkripsi. Jangan pernah menaruh password database atau service key langsung di dalam kode.

## B. Rutin bulanan (± 10 menit)
- [ ] Supabase → **Settings → Usage**: database < 400 MB? Monthly Active Users jauh di bawah 50.000?
- [ ] Vercel → **Usage**: bandwidth < 80 GB dan function invocations masih aman?
- [ ] Supabase → **Advisors → Security Advisor & Performance Advisor**: tidak ada peringatan merah?
- [ ] GitHub → **Actions**: run "Rawat Supabase" hijau semua?
- [ ] Unduh satu backup terbaru dan simpan di Google Drive atau laptop. Artifact GitHub otomatis terhapus setelah 30 hari.
- [ ] Commit kecil ke repo minimal sekali dalam 60 hari. GitHub mematikan jadwal otomatis di repo yang tidak ada aktivitas.

## C. Membuka & memulihkan backup
```bash
gpg -d murotal-backup-YYYY-MM-DD.tgz.gpg > backup.tgz   # masukkan BACKUP_PASSPHRASE
tar -xzf backup.tgz                                     # hasil: public.dump, auth_users.dump
# Pulihkan ke proyek Supabase (URI Session pooler proyek tujuan):
pg_restore --no-owner --no-privileges -d "URI" public.dump
pg_restore --data-only -d "URI" auth_users.dump
```

## D. Kalau mendekati batas gratis
| Gejala | Tindakan |
|---|---|
| Database mendekati 500 MB | Hapus data kunjungan lama: `delete from public.visits where created_at < now() - interval '180 days';` (sesuaikan nama kolom tanggal) |
| Bandwidth Vercel tinggi | Audio lewat `/api/get` sudah di-cache 7 hari. Kalau masih tinggi, pertimbangkan pindah ke Cloudflare Pages |
| Email konfirmasi tidak sampai | Cek kuota di dasbor penyedia SMTP |
| Proyek Supabase ter-pause | Buka dashboard Supabase → **Restore**, lalu cek kenapa workflow ping gagal |

Catatan: paket Vercel Hobby (gratis) secara aturan hanya untuk penggunaan **non-komersial**. Situs ini menjual Pro, jadi pertimbangkan Vercel Pro atau Cloudflare Pages (gratis, boleh komersial) saat penjualan sudah rutin.
