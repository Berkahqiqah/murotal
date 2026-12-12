-- ============================================================================
-- Murotal: perbaikan skala & keamanan database (2026-12-06)
-- Jalankan SEKALI di Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tabel pro_requests (pengajuan Pro dari tombol "Ajukan Pro").
--    Tabel ini sebelumnya TIDAK ADA, sehingga pengajuan dari aplikasi gagal.
-- ---------------------------------------------------------------------------
create table if not exists public.pro_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  email       text check (char_length(email) <= 320),
  note        text check (char_length(note) <= 300),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz
);

-- Satu pengajuan "pending" per user (aplikasi sudah menangani error 23505 ini).
create unique index if not exists pro_requests_one_pending
  on public.pro_requests (user_id) where status = 'pending';
create index if not exists pro_requests_status_created
  on public.pro_requests (status, created_at desc);

alter table public.pro_requests enable row level security;

drop policy if exists "pro_requests insert sendiri" on public.pro_requests;
create policy "pro_requests insert sendiri" on public.pro_requests
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and handled_at is null);

drop policy if exists "pro_requests lihat sendiri" on public.pro_requests;
create policy "pro_requests lihat sendiri" on public.pro_requests
  for select to authenticated
  using (user_id = auth.uid());

revoke all on public.pro_requests from anon;
grant select, insert on public.pro_requests to authenticated;
-- update/delete hanya lewat server (service role), yang selalu melewati RLS.
-- Izin tabel tetap harus diberikan: melewati RLS tidak sama dengan punya hak akses.
grant select, insert, update, delete on public.pro_requests to service_role;

-- ---------------------------------------------------------------------------
-- 2. Fungsi hitung cepat untuk server (menggantikan membaca SEMUA user
--    1000-per-halaman yang dulu dibatasi 20 halaman = maksimal 20.000 user).
--    Hanya service_role yang boleh memanggil.
-- ---------------------------------------------------------------------------

-- Jumlah pembeli Pro untuk satu gelombang promo (dipakai /api/promo & approve).
create or replace function public.promo_sold(tag text)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int
  from auth.users u
  where u.raw_app_meta_data ->> 'plan' = 'pro'
    and u.raw_app_meta_data ->> 'promo' = tag
    and (
      u.raw_app_meta_data ->> 'pro_until' is null
      or (u.raw_app_meta_data ->> 'pro_until')::timestamptz + interval '1 day' >= now()
    );
$$;

-- Daftar user ringkas untuk panel admin, dalam SATU query (tanpa batas 20.000).
create or replace function public.admin_users()
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  app_metadata jsonb,
  ref text
)
language sql stable security definer
set search_path = ''
as $$
  select u.id, u.email::text, u.created_at, u.last_sign_in_at,
         coalesce(u.raw_app_meta_data, '{}'::jsonb),
         nullif(upper(u.raw_user_meta_data ->> 'ref'), '')
  from auth.users u
  order by u.created_at desc;
$$;

-- Jumlah klik per kode affiliate (dulu: menarik sampai 100.000 baris lalu dihitung di server).
create or replace function public.aff_click_counts()
returns table (code text, clicks bigint)
language sql stable security definer
set search_path = ''
as $$
  select c.code::text, count(*) from public.aff_clicks c
  where c.code is not null
  group by c.code;
$$;

revoke all on function public.promo_sold(text)   from public, anon, authenticated;
revoke all on function public.admin_users()      from public, anon, authenticated;
revoke all on function public.aff_click_counts() from public, anon, authenticated;
grant execute on function public.promo_sold(text)   to service_role;
grant execute on function public.admin_users()      to service_role;
grant execute on function public.aff_click_counts() to service_role;

-- ---------------------------------------------------------------------------
-- 3. Index agar query tetap cepat saat data membesar.
-- ---------------------------------------------------------------------------
create index if not exists aff_clicks_code         on public.aff_clicks (code);
create index if not exists aff_commissions_aff     on public.aff_commissions (affiliate_id, status);
create index if not exists affiliates_status_code  on public.affiliates (status, code);

-- ---------------------------------------------------------------------------
-- 4. Anti-spam untuk tabel yang bisa diisi pengunjung tanpa login
--    (visits & aff_clicks): batasi panjang isi kolom agar tidak bisa diisi
--    teks raksasa yang menghabiskan kuota 500 MB.
--    NOT VALID = data lama tidak diperiksa, hanya data baru.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'visits_len_chk') then
    alter table public.visits add constraint visits_len_chk check (
      coalesce(char_length(vid::text), 0)  <= 64 and
      coalesce(char_length(path::text), 0) <= 200 and
      coalesce(char_length(ref::text), 0)  <= 200
    ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'aff_clicks_len_chk') then
    alter table public.aff_clicks add constraint aff_clicks_len_chk check (
      coalesce(char_length(code::text), 0) <= 20 and
      coalesce(char_length(vid::text), 0)  <= 64
    ) not valid;
  end if;
end $$;

-- Pastikan pengunjung anonim hanya bisa MENAMBAH, tidak bisa membaca/mengubah/menghapus.
revoke select, update, delete, truncate on public.visits     from anon;
revoke select, update, delete, truncate on public.aff_clicks from anon;

-- Muat ulang cache skema PostgREST agar tabel & fungsi baru langsung terlihat.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 5. CEK HASIL (opsional, jalankan terpisah):
--    select public.promo_sold('early3');
--    select count(*) from public.admin_users();
--    select * from public.aff_click_counts();
-- ---------------------------------------------------------------------------
