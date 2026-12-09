-- Hanya hitungan per jenis aksi (tanpa email), untuk melihat apakah perubahan paket oleh admin tercatat.
select payload->>'action' as aksi, count(*) as jumlah, max(created_at) as terakhir
from auth.audit_log_entries group by 1 order by 2 desc;
-- Berapa user Pro tanpa pengajuan yang disetujui (tanggal closing jatuh ke tanggal daftar).
select count(*) filter (where raw_app_meta_data->>'plan'='pro') as pro_total,
       count(*) filter (where raw_app_meta_data->>'plan'='pro' and not exists (
         select 1 from public.pro_requests r where r.user_id=u.id and r.status='approved')) as pro_tanpa_pengajuan
from auth.users u;
