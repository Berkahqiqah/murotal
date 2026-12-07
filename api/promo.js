// api/promo.js - Vercel Serverless Function (publik, hanya mengembalikan jumlah slot promo)
const SB_URL = (process.env.SUPABASE_URL || "https://amktgzdvkuiachxwrcsi.supabase.co").replace(/\/$/, "");
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const QUOTA = Number(process.env.PROMO_LIMIT || 0); // batas pembeli promo; 0 = tanpa batas
const PROMO_TAG = "early4"; // samakan dengan PROMO_TAG di api/admin.js

module.exports = async (req, res) => {
  try {
    // Promo tanpa batas jumlah pembeli: selalu aktif, tidak perlu menghitung slot.
    if (QUOTA <= 0) {
      res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
      return res.status(200).json({ unlimited: true, quota: 0, sold: 0, left: null });
    }
    if (!SERVICE) return res.status(200).json({ quota: 0, sold: 0, left: 0 });
    const h = { apikey: SERVICE, "Content-Type": "application/json" };
    if (SERVICE.startsWith("eyJ")) h.Authorization = "Bearer " + SERVICE;
    let sold = null;

    // Cara cepat: satu query hitung lewat fungsi SQL promo_sold (supabase/2026-12-06-skala.sql).
    const r = await fetch(SB_URL + "/rest/v1/rpc/promo_sold", { method: "POST", headers: h, body: JSON.stringify({ tag: PROMO_TAG }) });
    if (r.ok) sold = Number(await r.json());

    // Cadangan jika SQL belum dijalankan: baca daftar user halaman per halaman.
    if (sold === null || Number.isNaN(sold)) {
      sold = 0;
      for (let p = 1; p <= 200; p++) {
        const a = await fetch(SB_URL + "/auth/v1/admin/users?page=" + p + "&per_page=1000", { headers: h });
        if (!a.ok) throw new Error("gagal");
        const rows = (await a.json()).users || [];
        sold += rows.filter(u => (u.app_metadata || {}).plan === "pro" && (u.app_metadata || {}).promo === PROMO_TAG).length;
        if (rows.length < 1000) break;
      }
    }

    // Cache di CDN Vercel: ribuan pengunjung tetap hanya memicu ~1 query per menit.
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ quota: QUOTA, sold, left: Math.max(0, QUOTA - sold) });
  } catch (e) {
    return res.status(200).json({ quota: 0, sold: 0, left: 0 });
  }
};
