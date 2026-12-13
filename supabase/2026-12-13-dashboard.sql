-- ============================================================================
-- Dashboard bisnis: tempat menyimpan strategi, jadwal, bisnis model, dll. (2026-12-13)
-- Diterapkan lewat workflow "Terapkan SQL". Aman dijalankan ulang (idempotent).
-- Hanya bisa dibaca/ditulis lewat /api/admin (service_role); browser tidak punya akses langsung.
-- ============================================================================
create table if not exists public.biz_docs (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  constraint biz_docs_size check (octet_length(data::text) <= 400000)
);
alter table public.biz_docs enable row level security;
revoke all on public.biz_docs from anon, authenticated;
grant select, insert, update on public.biz_docs to service_role;
notify pgrst, 'reload schema';
select count(*) as dokumen from public.biz_docs;
