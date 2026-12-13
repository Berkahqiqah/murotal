// api/daftar.js - kirim event CompleteRegistration ke Meta lewat Conversions API (server),
// supaya pendaftaran tetap tercatat walau Pixel di HP diblokir atau email dikonfirmasi belakangan.
// Dipanggil oleh browser user yang sudah login. Hanya sekali per akun (ditandai app_metadata.reg_sent).
const crypto = require("crypto");
const SB_URL = (process.env.SUPABASE_URL || "https://amktgzdvkuiachxwrcsi.supabase.co").replace(/\/$/, "");
const ANON = process.env.SUPABASE_ANON_KEY || "sb_publishable_dzsT6aE7JIY3-C9nR71Ldw_sbhjhnMD";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const META_TOKEN = process.env.META_TOKEN || "";
const META_PIXEL = process.env.META_PIXEL || "1192152533160008";
const META_VER = process.env.META_API_VERSION || "v24.0";
const SITE = "https://ayatreels.biz.id/";
const WINDOW = 7 * 864e5; // Meta hanya menerima event maksimal 7 hari ke belakang

const sh = () => {
  const h = { apikey: SERVICE, "Content-Type": "application/json" };
  if (SERVICE.startsWith("eyJ")) h.Authorization = "Bearer " + SERVICE;
  return h;
};
const sha = s => crypto.createHash("sha256").update(String(s)).digest("hex");
const cookie = (req, k) => { const m = (req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + k + "=([^;]+)")); return m ? decodeURIComponent(m[1]) : ""; };

module.exports = async (req, res) => {
  const out = (c, o) => res.status(c).json(o);
  try {
    if (req.method !== "POST") return out(405, { error: "Metode tidak diizinkan." });
    const a = req.headers.authorization || "";
    const t = a.startsWith("Bearer ") ? a.slice(7) : "";
    if (!t) return out(401, { error: "Belum login." });
    const ur = await fetch(SB_URL + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + t } });
    if (!ur.ok) return out(401, { error: "Sesi tidak valid." });
    const u = await ur.json();
    const am = u.app_metadata || {};
    if (am.reg_sent) return out(200, { ok: true, skip: "sudah" });
    const created = Date.parse(u.created_at);
    if (!(Date.now() - created < WINDOW)) return out(200, { ok: true, skip: "lama" });
    if (!SERVICE) return out(200, { ok: true, skip: "belum diatur" });

    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    // Asal iklan (?iklan=kode). Disimpan sebelum memanggil Meta supaya tidak hilang kalau Meta gagal.
    const src = [b.src, (u.user_metadata || {}).src].map(x => String(x || "").toLowerCase()).find(x => /^[a-z0-9][a-z0-9_-]{1,39}$/.test(x));
    if (src && !am.src) await fetch(SB_URL + "/auth/v1/admin/users/" + u.id, { method: "PUT", headers: sh(), body: JSON.stringify({ app_metadata: { src } }) }).catch(() => {});
    if (!META_TOKEN) return out(200, { ok: true, skip: "belum diatur" });
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    const ua = String(req.headers["user-agent"] || "").slice(0, 400);
    const fbp = cookie(req, "_fbp"), fbc = cookie(req, "_fbc") || (b.fbc && /^fb\.1\.\d+\./.test(b.fbc) ? String(b.fbc).slice(0, 300) : "");
    const ud = { em: [sha(String(u.email || "").trim().toLowerCase())], external_id: [sha(u.id)], country: [sha("id")] };
    if (ip) ud.client_ip_address = ip;
    if (ua) ud.client_user_agent = ua;
    if (fbp) ud.fbp = fbp;
    if (fbc) ud.fbc = fbc;
    const ev = {
      event_name: "CompleteRegistration", event_time: Math.floor(Math.min(Date.now(), Math.max(created, Date.now() - WINDOW + 36e5)) / 1000),
      event_id: "reg-" + u.id, action_source: "website", event_source_url: SITE, user_data: ud,
      custom_data: { content_name: "Daftar akun", status: "trial" }
    };
    const r = await fetch("https://graph.facebook.com/" + META_VER + "/" + META_PIXEL + "/events?access_token=" + encodeURIComponent(META_TOKEN),
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: [ev] }) });
    if (!r.ok) {
      let m = ""; try { const j = await r.json(); m = (j.error && (j.error.error_user_msg || j.error.message)) || ""; } catch (e) {}
      console.error("daftar CAPI", r.status, m);
      return out(200, { ok: false, error: "Meta " + r.status + ": " + m });
    }
    // tandai terkirim + simpan penanda kecocokan untuk event Purchase nanti
    const mx = {}; if (fbp) mx.fbp = fbp; if (fbc) mx.fbc = fbc; if (ip) mx.ip = ip; if (ua) mx.ua = ua.slice(0, 200);
    await fetch(SB_URL + "/auth/v1/admin/users/" + u.id, { method: "PUT", headers: sh(), body: JSON.stringify({ app_metadata: { reg_sent: true, mx } }) });
    return out(200, { ok: true, sent: true });
  } catch (e) {
    console.error("daftar", e);
    return out(500, { error: "Gagal." });
  }
};
