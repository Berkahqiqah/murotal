-- ============================================================================
-- Murotal: catatan generate video per hari (2026-12-08)
-- Diterapkan lewat workflow "Terapkan SQL" atau Supabase SQL Editor.
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- Satu baris setiap kali video berhasil disimpan di aplikasi.
create table if not exists public.video_gens (
  id          bigserial primary key,
  user_id     uuid references auth.users(id) on delete set null,
  vid         text check (char_length(vid) <= 64),
  ar          text check (char_length(ar) <= 10),
  created_at  timestamptz not null default now()
);
create index if not exists video_gens_created on public.video_gens (created_at desc);

alter table public.video_gens enable row level security;

-- Aplikasi hanya boleh MENAMBAH, atas nama dirinya sendiri (atau tanpa user bila belum login).
drop policy if exists "video_gens insert" on public.video_gens;
create policy "video_gens insert" on public.video_gens
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

revoke all on public.video_gens from anon, authenticated;
grant insert on public.video_gens to anon, authenticated;
grant usage on sequence public.video_gens_id_seq to anon, authenticated;

-- Ringkasan per hari (WIB) untuk panel admin: berapa orang dan berapa video.
create or replace function public.gen_daily(days integer default 30)
returns table (day date, users bigint, videos bigint, members bigint)
language sql stable security definer
set search_path = ''
as $$
  select (g.created_at at time zone 'Asia/Jakarta')::date as day,
         count(distinct coalesce(g.user_id::text, g.vid)) as users,
         count(*) as videos,
         count(distinct g.user_id) as members
  from public.video_gens g
  where g.created_at >= (date_trunc('day', now() at time zone 'Asia/Jakarta') - make_interval(days => greatest(days, 1) - 1)) at time zone 'Asia/Jakarta'
  group by 1
  order by 1 desc;
$$;

revoke all on function public.gen_daily(integer) from public, anon, authenticated;
grant execute on function public.gen_daily(integer) to service_role;

notify pgrst, 'reload schema';
