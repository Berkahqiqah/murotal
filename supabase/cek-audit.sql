-- Hitungan per tanggal (WIB) untuk user Pro, tanpa email: tanggal daftar vs updated_at vs login terakhir.
select (created_at at time zone 'Asia/Jakarta')::date as daftar,
       (updated_at at time zone 'Asia/Jakarta')::date as diubah,
       (last_sign_in_at at time zone 'Asia/Jakarta')::date as login,
       raw_app_meta_data->>'promo' as promo,
       round(extract(epoch from (updated_at - last_sign_in_at))/60) as menit_ubah_setelah_login
from auth.users where raw_app_meta_data->>'plan'='pro' order by updated_at desc;
