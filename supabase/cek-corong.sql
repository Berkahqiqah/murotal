-- Corong pendaftar -> buat video -> minta Pro -> bayar. Hanya hitungan, tanpa email.
\d public.visits
with u as (
  select id, (created_at at time zone 'Asia/Jakarta')::date d, created_at,
    (raw_app_meta_data->>'plan'='pro' and raw_app_meta_data->>'pro_at' is not null and coalesce(raw_app_meta_data->>'no_komisi','')<>'true') bayar,
    (raw_app_meta_data->>'pro_at')::timestamptz pro_at,
    coalesce(raw_user_meta_data->>'ref','')<>'' ref
  from auth.users where created_at > now()-interval '9 days'
)
select d tanggal, count(*) daftar,
  count(*) filter (where exists(select 1 from video_gens g where g.user_id=u.id)) buat_video,
  count(*) filter (where exists(select 1 from pro_requests p where p.user_id=u.id)) minta_pro,
  count(*) filter (where bayar) bayar, count(*) filter (where ref) lewat_affiliate
from u group by 1 order by 1;
-- Pembeli bertanggal: jarak daftar ke bayar, dan apakah membuat video dulu
select case when pro_at-created_at < interval '1 hour' then 'a. <1 jam' when pro_at-created_at < interval '24 hours' then 'b. 1-24 jam'
  when pro_at-created_at < interval '3 days' then 'c. 1-3 hari' else 'd. >3 hari' end jarak, count(*) pembeli,
  count(*) filter (where buat) sempat_buat_video, count(*) filter (where ref) lewat_affiliate
from (select created_at,(raw_app_meta_data->>'pro_at')::timestamptz pro_at, coalesce(raw_user_meta_data->>'ref','')<>'' ref,
  exists(select 1 from video_gens g where g.user_id=x.id and g.created_at<(x.raw_app_meta_data->>'pro_at')::timestamptz) buat
  from auth.users x where raw_app_meta_data->>'plan'='pro' and raw_app_meta_data->>'pro_at' is not null and coalesce(raw_app_meta_data->>'no_komisi','')<>'true') t
group by 1 order by 1;
-- Jam ramai (WIB), 9 hari: daftar vs bayar
select lpad((h/3*3)::text,2,'0')||'-'||lpad((h/3*3+3)::text,2,'0') jam, sum(a) daftar, sum(b) bayar from (
  select extract(hour from created_at at time zone 'Asia/Jakarta')::int h,1 a,0 b from auth.users where created_at>now()-interval '9 days'
  union all select extract(hour from (raw_app_meta_data->>'pro_at')::timestamptz at time zone 'Asia/Jakarta')::int,0,1 from auth.users
  where raw_app_meta_data->>'plan'='pro' and raw_app_meta_data->>'pro_at' is not null and coalesce(raw_app_meta_data->>'no_komisi','')<>'true') t group by 1 order by 1;
-- Pengunjung unik per hari & asalnya (domain saja)
select (created_at at time zone 'Asia/Jakarta')::date tanggal, count(*) kunjungan, count(distinct vid) unik,
  count(distinct vid) filter (where ref ~* 'facebook|fb|instagram|fbclid') unik_fb_ig
from public.visits where created_at > now()-interval '9 days' group by 1 order by 1;
