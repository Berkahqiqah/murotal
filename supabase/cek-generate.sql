-- Cek cepat (hanya baca): jumlah catatan generate dan ringkasan 7 hari terakhir.
select count(*) as total_catatan, max(created_at) as terakhir from public.video_gens;
select * from public.gen_daily(7);
select has_table_privilege('anon', 'public.video_gens', 'INSERT') as anon_boleh_insert,
       has_table_privilege('authenticated', 'public.video_gens', 'INSERT') as member_boleh_insert;
