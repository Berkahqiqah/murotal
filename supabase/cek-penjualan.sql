-- Penjualan Pro & pendaftar per hari (WIB), 14 hari terakhir. Hanya hitungan, tanpa email.
select d::date as tanggal,
  (select count(*) from auth.users u where (u.created_at at time zone 'Asia/Jakarta')::date=d) as daftar,
  (select count(*) from auth.users u where u.raw_app_meta_data->>'plan'='pro' and coalesce(u.raw_app_meta_data->>'no_komisi','')<>'true'
     and u.raw_app_meta_data->>'pro_at' is not null and ((u.raw_app_meta_data->>'pro_at')::timestamptz at time zone 'Asia/Jakarta')::date=d) as pro_berbayar,
  (select count(*) from auth.users u where u.raw_app_meta_data->>'plan'='pro' and u.raw_app_meta_data->>'no_komisi'='true'
     and u.raw_app_meta_data->>'pro_at' is not null and ((u.raw_app_meta_data->>'pro_at')::timestamptz at time zone 'Asia/Jakarta')::date=d) as pro_gratis,
  (select string_agg(coalesce(u.raw_app_meta_data->>'promo','normal'),',') from auth.users u where u.raw_app_meta_data->>'plan'='pro'
     and u.raw_app_meta_data->>'pro_at' is not null and ((u.raw_app_meta_data->>'pro_at')::timestamptz at time zone 'Asia/Jakarta')::date=d) as harga
from generate_series((now() at time zone 'Asia/Jakarta')::date-13,(now() at time zone 'Asia/Jakarta')::date,interval '1 day') d order by 1;
select count(*) filter (where raw_app_meta_data->>'plan'='pro') as total_pro,
       count(*) filter (where raw_app_meta_data->>'plan'='pro' and raw_app_meta_data->>'pro_at' is null) as pro_tanpa_tanggal,
       count(*) as total_user from auth.users;
