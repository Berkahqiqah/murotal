-- Asal pembeli & pendaftar (WIB): punya jejak klik Facebook/Instagram (fbclid) atau tidak. Hanya hitungan, tanpa identitas.
with u as (
  select (created_at at time zone 'Asia/Jakarta')::date d,
    case when raw_app_meta_data->>'plan'='pro' and coalesce(raw_app_meta_data->>'no_komisi','')<>'true'
      then ((raw_app_meta_data->>'pro_at')::timestamptz at time zone 'Asia/Jakarta')::date end p,
    coalesce(raw_app_meta_data->'mx'->>'fbc','')<>'' klik,
    raw_app_meta_data ? 'mx' tercatat,
    coalesce(raw_user_meta_data->>'ref','')<>'' ref
  from auth.users where created_at > now()-interval '20 days'
)
select 'daftar' jenis, d tanggal, count(*) jumlah, count(*) filter (where klik) klik_fb_ig,
  count(*) filter (where tercatat and not klik) tanpa_klik, count(*) filter (where not tercatat) tidak_tercatat, count(*) filter (where ref) affiliate
from u where d >= '2026-12-09' group by 2
union all
select 'beli', p, count(*), count(*) filter (where klik), count(*) filter (where tercatat and not klik), count(*) filter (where not tercatat), count(*) filter (where ref)
from u where p >= '2026-12-09' group by 2
order by 1,2;
