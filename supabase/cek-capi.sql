-- Hitungan saja: berapa akun yang event daftarnya sudah diterima Meta (reg_sent) dan punya data pencocokan (mx).
select count(*) filter (where raw_app_meta_data->>'reg_sent'='true') as reg_terkirim,
       count(*) filter (where raw_app_meta_data ? 'mx') as punya_mx,
       count(*) filter (where created_at > now()-interval '7 days') as daftar_7hari,
       max(updated_at) filter (where raw_app_meta_data->>'reg_sent'='true') as terakhir
from auth.users;
