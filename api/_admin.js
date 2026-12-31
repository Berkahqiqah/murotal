// api/_admin.js - logika admin, dipakai api/admin.js (Vercel) dan cloudflare/worker.js (Cloudflare)
// Hanya bisa dipakai oleh akun admin (email = ADMIN_EMAIL). Kunci rahasia TIDAK pernah dikirim ke browser.
const SB_URL = (process.env.SUPABASE_URL || "https://amktgzdvkuiachxwrcsi.supabase.co").replace(/\/$/, "");
const ANON = process.env.SUPABASE_ANON_KEY || "sb_publishable_dzsT6aE7JIY3-C9nR71Ldw_sbhjhnMD";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const ADMIN = (process.env.ADMIN_EMAIL || "").trim().toLowerCase(); // Vercel: diisi api/admin.js. Cloudflare: diisi sebagai secret.
const TRIAL_DAYS = Number(process.env.TRIAL_DAYS || 2);
const QUOTA = Number(process.env.PROMO_LIMIT || 0); // batas pembeli promo; 0 = tanpa batas
const PRICE_NORMAL = Number(process.env.PRICE_NORMAL || 49000);
const PRICE_PROMO_5 = 35000; // promo gelombang kelima (promo: "early5"), 21-31 Desember 2026
const PRICE_PROMO_4 = 25000; // promo gelombang keempat (promo: "early4"), sampai 20 Desember 2026
const PRICE_PROMO_3 = 35000; // promo gelombang ketiga (promo: "early3")
const PRICE_PROMO_2 = 25000; // promo gelombang kedua (promo: "early2")
const PRICE_PROMO_OLD = 20000; // promo gelombang pertama (promo: "early")
// Gelombang promo yang sedang berjalan, menurut waktu WIB. Samakan dengan PSTAGE di index.html.
// Setelah 1 Januari 2027 centang promo tetap memakai early5 (Rp35.000) bila admin sengaja mencentangnya.
const promoTag = () => Date.now() < Date.parse("2026-12-21T00:00:00+07:00") ? "early4" : "early5";
const priceOf = pm => pm === "early5" ? PRICE_PROMO_5 : pm === "early4" ? PRICE_PROMO_4 : pm === "early3" ? PRICE_PROMO_3 : pm === "early2" ? PRICE_PROMO_2 : pm === "early" ? PRICE_PROMO_OLD : PRICE_NORMAL;
const AFF_PERCENT = Number(process.env.AFF_PERCENT || 40);
const DAY = 864e5;
// Meta Marketing API + Conversions API (opsional). Token diisi sendiri di Vercel: META_TOKEN.
const META_TOKEN = process.env.META_TOKEN || "";
const META_ACT = String(process.env.META_AD_ACCOUNT || "947462507656810").replace(/^act_/, "");
const META_PIXEL = process.env.META_PIXEL || "1192152533160008";
const META_VER = process.env.META_API_VERSION || "v24.0";
const SITE = "https://ayatreels.biz.id/";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sh = (extra) => {
  const h = Object.assign({ apikey: SERVICE, "Content-Type": "application/json" }, extra || {});
  if (SERVICE.startsWith("eyJ")) h.Authorization = "Bearer " + SERVICE; // kunci lama (JWT); kunci sb_secret_ cukup lewat apikey
  return h;
};

async function who(req) {
  const a = req.headers.authorization || "";
  const t = a.startsWith("Bearer ") ? a.slice(7) : "";
  if (!t) return null;
  const r = await fetch(SB_URL + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + t } });
  if (!r.ok) return null;
  const u = await r.json();
  if (!u || !u.email || !u.email_confirmed_at) return null;
  return u.email.toLowerCase() === ADMIN ? u : null;
}

function planOf(u) {
  const am = u.app_metadata || {};
  if (am.plan === "pro") {
    const until = am.pro_until ? new Date(am.pro_until).getTime() : null;
    if (until && until + DAY < Date.now()) return "expired";
    return "pro";
  }
  if (TRIAL_DAYS > 0 && new Date(u.created_at).getTime() + TRIAL_DAYS * DAY < Date.now()) return "expired";
  return "trial";
}

// Asal iklan akun: kode ?iklan= saat daftar (lihat api/daftar.js), atau "fb" jika hanya ada jejak klik Facebook/IG.
const srcOf = u => { const am = u.app_metadata || {}; return am.src || ((am.mx || {}).fbc ? "fb" : null); };

// Panggil fungsi SQL (lihat supabase/2026-12-06-skala.sql). null = fungsi belum dibuat / gagal.
async function rpc(name, args) {
  try {
    const r = await rest("rpc/" + name, { method: "POST", body: JSON.stringify(args || {}) });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}

// Semua user dalam satu query lewat fungsi SQL admin_users(). Bentuknya disamakan dengan Auth API.
// Supabase mengirim maksimal 1000 baris per permintaan, jadi diambil per halaman sampai habis.
async function rpcUsers() {
  const byId = new Map();
  for (let p = 0; p < 200; p++) {
    const rows = await rpc("admin_users?order=created_at.desc,id&limit=1000&offset=" + p * 1000);
    if (!Array.isArray(rows)) return null;
    rows.forEach(u => byId.set(u.id, u)); // pendaftar baru saat membaca bisa menggeser halaman: id ganda dibuang
    if (rows.length < 1000) break;
  }
  return [...byId.values()];
}
async function listUsers() {
  const rows = await rpcUsers();
  if (Array.isArray(rows)) {
    return rows.map(u => ({
      id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at,
      app_metadata: u.app_metadata || {}, user_metadata: u.ref ? { ref: u.ref } : {}
    }));
  }
  return listUsersAuthApi(); // cadangan jika SQL belum dijalankan
}

async function promoSold() {
  const n = await rpc("promo_sold", { tag: promoTag() });
  if (typeof n === "number") return n;
  return (await listUsers()).filter(u => (u.app_metadata || {}).promo === promoTag() && planOf(u) === "pro").length;
}

async function listUsersAuthApi() {
  let all = [];
  for (let p = 1; p <= 200; p++) {
    const r = await fetch(SB_URL + "/auth/v1/admin/users?page=" + p + "&per_page=1000", { headers: sh() });
    if (!r.ok) throw new Error("Gagal membaca pengguna (" + r.status + "). Cek SUPABASE_SERVICE_ROLE_KEY.");
    const j = await r.json();
    const rows = j.users || [];
    all = all.concat(rows);
    if (rows.length < 1000) break;
  }
  return all;
}

async function rest(path, opt) {
  const r = await fetch(SB_URL + "/rest/v1/" + path, Object.assign({ headers: sh() }, opt || {}));
  return r;
}

async function setPlan(id, meta) {
  const r = await fetch(SB_URL + "/auth/v1/admin/users/" + id, {
    method: "PUT", headers: sh(), body: JSON.stringify({ app_metadata: meta })
  });
  if (!r.ok) throw new Error("Gagal mengubah paket (" + r.status + ").");
}

async function markRequests(filter, status) {
  const r = await rest("pro_requests?" + filter, {
    method: "PATCH", headers: sh({ Prefer: "return=minimal" }),
    body: JSON.stringify({ status, handled_at: new Date().toISOString() })
  });
  if (!r.ok) {
    let m = ""; try { m = (await r.json()).message || ""; } catch (e) {}
    throw new Error("Gagal memperbarui pengajuan (" + r.status + (m ? ": " + m : "") + ").");
  }
}


// ---------- AFFILIATE ----------
// Dipanggil setelah Pro disetujui. Jika pembeli mendaftar lewat link affiliate (user_metadata.ref),
// catat komisi AFF_PERCENT% dari harga yang dibayar. buyer_id unik, jadi tidak pernah dobel.
async function createCommission(uid, priceArg) {
  // Mengembalikan teks hasil: "" = bukan pembelian lewat affiliate, selain itu keterangan untuk admin.
  try {
    const r = await fetch(SB_URL + "/auth/v1/admin/users/" + uid, { headers: sh() });
    if (!r.ok) return "gagal membaca data pembeli (" + r.status + ")";
    const u = await r.json();
    const ref = String((u.user_metadata || {}).ref || "").toUpperCase();
    if (!ref) return "";
    if (!/^[A-Z0-9]{3,20}$/.test(ref)) return "kode referral tidak valid";
    if ((u.app_metadata || {}).no_komisi) return "Pro gratis/hadiah, tanpa komisi";
    const ar = await rest("affiliates?select=id,user_id,code,created_at,handled_at&status=eq.approved&code=eq." + ref + "&limit=1");
    if (!ar.ok) return "gagal membaca tabel affiliates (" + ar.status + ")";
    const a = (await ar.json())[0];
    if (!a) return "kode " + ref + " belum disetujui / tidak ditemukan";
    // Pembelian lewat link sendiri tidak dapat komisi. Akun pembeli juga harus dibuat SETELAH link affiliate ada.
    if (a.user_id === uid) return "beli lewat link sendiri (" + ref + "), tanpa komisi";
    if (String(u.email || "").toLowerCase() === ADMIN) return "akun admin tidak dihitung";
    const since = new Date(a.handled_at || a.created_at).getTime();
    if (new Date(u.created_at).getTime() < since) return "akun pembeli sudah ada sebelum link " + ref + " aktif, tidak dihitung";
    const price = priceArg || PRICE_NORMAL, amount = Math.round(price * AFF_PERCENT / 100);
    const w = await rest("aff_commissions?on_conflict=buyer_id", {
      method: "POST", headers: sh({ Prefer: "resolution=ignore-duplicates,return=representation" }),
      body: JSON.stringify({ affiliate_id: a.id, code: ref, buyer_id: uid, buyer_email: u.email, price, amount })
    });
    if (!w.ok) return "gagal menyimpan komisi (" + w.status + "), cek izin tabel aff_commissions";
    const rows = await w.json();
    return rows.length ? "komisi Rp" + amount.toLocaleString("id-ID") + " dicatat untuk " + ref : "sudah tercatat";
  } catch (e) { return "error: " + (e.message || e); }
}

// ---------- META ----------
// Satu jenis event dihitung sekali: utamakan versi pixel (offsite_conversion.fb_pixel_x), lalu omni_x, lalu x.
const EVT = { lpv: "landing_page_view", reg: "complete_registration", lead: "lead", checkout: "initiate_checkout", contact: "contact", purchase: "purchase", custom: "custom" };
function pickAct(list, key) {
  const m = {}; (list || []).forEach(a => { m[a.action_type] = Number(a.value) || 0; });
  for (const k of ["offsite_conversion.fb_pixel_" + key, "omni_" + key, key]) if (k in m) return m[k];
  return 0;
}
async function metaInsights(since, until, level) {
  if (!META_TOKEN) return { error: "META_TOKEN belum diisi di pengaturan server." };
  const lv = ["campaign", "adset", "ad"].includes(level) ? level : "ad";
  const p = new URLSearchParams({
    level: lv, time_increment: "1", limit: "500",
    fields: "date_start,campaign_name,adset_name,ad_name,spend,impressions,reach,inline_link_clicks,actions",
    time_range: JSON.stringify({ since, until }), access_token: META_TOKEN
  });
  let url = "https://graph.facebook.com/" + META_VER + "/act_" + META_ACT + "/insights?" + p, rows = [];
  for (let i = 0; i < 40 && url; i++) {
    const r = await fetch(url); const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) return { error: "Meta: " + ((j.error && j.error.message) || r.status) };
    (j.data || []).forEach(d => {
      const o = { date: d.date_start, campaign: d.campaign_name || "-", adset: d.adset_name || "-", ad: d.ad_name || "-",
        spend: Number(d.spend) || 0, imp: Number(d.impressions) || 0, reach: Number(d.reach) || 0, clicks: Number(d.inline_link_clicks) || 0 };
      for (const k in EVT) o[k] = pickAct(d.actions, EVT[k]);
      o.res = o.lpv; rows.push(o);
    });
    url = j.paging && j.paging.next || "";
  }
  return { rows };
}
// Kirim event Purchase ke pixel lewat Conversions API saat Pro disetujui, supaya Meta tahu iklan mana yang menghasilkan pembeli.
// Email dikirim dalam bentuk hash SHA-256 (aturan Meta), tidak pernah teks asli.
async function metaPurchase(u, value, at) {
  if (!META_TOKEN || !u || !value) return "";
  try {
    const crypto = require("crypto");
    const em = crypto.createHash("sha256").update(String(u.email || "").trim().toLowerCase()).digest("hex");
    const ev = { event_name: "Purchase", event_time: Math.floor((at ? Date.parse(at) : Date.now()) / 1000), event_id: "pro-" + u.id,
      action_source: "website", event_source_url: SITE, user_data: Object.assign({ em: [em], external_id: [crypto.createHash("sha256").update(u.id).digest("hex")], country: [crypto.createHash("sha256").update("id").digest("hex")] }, (() => { const x = (u.app_metadata || {}).mx || {}, o = {}; if (x.fbp) o.fbp = x.fbp; if (x.fbc) o.fbc = x.fbc; if (x.ip) o.client_ip_address = x.ip; if (x.ua) o.client_user_agent = x.ua; return o; })()),
      custom_data: { currency: "IDR", value, content_name: "Ayat Reels Pro" } };
    const r = await fetch("https://graph.facebook.com/" + META_VER + "/" + META_PIXEL + "/events?access_token=" + encodeURIComponent(META_TOKEN),
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: [ev] }) });
    if (r.ok) return "Purchase terkirim ke Meta Pixel";
    let em2 = ""; try { const j = await r.json(); em2 = (j.error && (j.error.error_user_msg || j.error.message)) || ""; } catch (e) {}
    console.error("metaPurchase", r.status, em2);
    return "Purchase GAGAL dikirim ke Meta (" + r.status + "): " + em2;
  } catch (e) { console.error("metaPurchase", e); return "Purchase GAGAL dikirim ke Meta: " + e.message; }
}

// Tandai pembelian yang sudah diterima Meta. Nilainya pro_at, jadi pembelian baru di akun yang sama tetap terkirim.
async function markPurchase(u) {
  const at = (u.app_metadata || {}).pro_at;
  if (at) await setPlan(u.id, { pur_sent: at }).catch(() => {});
}
// Pembelian sebelum waktu ini sudah dikirim lewat tombol lama / saat approve, sebelum tanda pur_sent ada.
const PUR_SINCE = Date.parse("2026-12-11T23:15:00Z");
const purchaseSent = am => am.pur_sent === am.pro_at || Date.parse(am.pro_at) < PUR_SINCE;

function makeCode(email) {
  let base = String(email || "").split("@")[0].replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 6);
  if (base.length < 3) base = "AYAT";
  return base + String(Math.floor(Math.random() * 90) + 10);
}

async function affOverview() {
  const [users, af, cm, cc] = await Promise.all([
    listUsers(),
    rest("affiliates?select=*&order=created_at.desc&limit=500"),
    rest("aff_commissions?select=*&order=created_at.desc&limit=2000"),
    rpc("aff_click_counts")
  ]);
  const affs = af.ok ? await af.json() : [];
  const coms = cm.ok ? await cm.json() : [];
  const count = (arr, f) => arr.reduce((m, x) => { const k = f(x); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
  let clickBy = {};
  if (Array.isArray(cc)) cc.forEach(x => { clickBy[x.code] = Number(x.clicks) || 0; });
  else { // cadangan jika SQL belum dijalankan
    const ck = await rest("aff_clicks?select=code&limit=100000");
    clickBy = count(ck.ok ? await ck.json() : [], x => x.code);
  }
  const signBy = count(users, u => String((u.user_metadata || {}).ref || "").toUpperCase());
  const emailOf = {};
  affs.forEach(a => { emailOf[a.id] = a.email; });
  const affiliates = affs.map(a => {
    const mine = coms.filter(c => c.affiliate_id === a.id);
    const sum = f => mine.filter(f).reduce((t, c) => t + c.amount, 0);
    return {
      id: a.id, email: a.email, wa: a.wa, payout: a.payout, code: a.code, status: a.status, created_at: a.created_at,
      clicks: a.code ? (clickBy[a.code] || 0) : 0, signups: a.code ? (signBy[a.code] || 0) : 0,
      purchases: mine.filter(c => c.amount > 0).length, earned: sum(() => true), unpaid: sum(c => c.status === "unpaid"), paid: sum(c => c.status === "paid")
    };
  });
  const commissions = coms.map(c => Object.assign({}, c, { affiliate_email: emailOf[c.affiliate_id] || "-" }));
  return { affiliates, commissions };
}

// ---------- TUJUAN TOMBOL POPUP PROMO ----------
// "wa" = chat WhatsApp, "checkout" = halaman /checkout (QRIS otomatis). Disimpan di biz_docs, diubah dari Panel Admin.
let popC = { v: "wa", t: 0 };
async function popupMode() {
  if (Date.now() - popC.t < 30e3) return popC.v;
  try {
    const r = await rest("biz_docs?select=data&key=eq.setelan");
    if (r.ok) { const d = (await r.json())[0]; popC = { v: d && d.data && d.data.popup === "checkout" ? "checkout" : "wa", t: Date.now() }; }
  } catch (e) { console.error("popupMode", e.message); }
  return popC.v;
}

module.exports = async (req, res) => {
  const out = (code, obj) => res.status(code).json(obj);
  try {
    if (req.method !== "POST") return out(405, { error: "Metode tidak diizinkan." });
    if (!SERVICE) return out(500, { error: "SUPABASE_SERVICE_ROLE_KEY belum diisi di pengaturan server." });
    if (!ADMIN) return out(500, { error: "ADMIN_EMAIL belum diisi di pengaturan server." });
    const admin = await who(req);
    if (!admin) return out(403, { error: "Khusus admin." });
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const uid = b.user_id, rid = b.request_id;

    if (b.action === "overview") {
      const users = await listUsers();
      const rr = await rest("pro_requests?select=id,user_id,email,status,created_at&order=created_at.desc&limit=300");
      const requests = rr.ok ? await rr.json() : [];
      let vs = {};
      try { const v = await rest("rpc/visit_stats", { method: "POST", body: "{}" }); if (v.ok) vs = await v.json(); } catch (e) {}
      const rows = users.map(u => ({
        id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, plan: planOf(u),
        promo: (u.app_metadata || {}).promo === promoTag() && planOf(u) === "pro",
        co: !!(u.app_metadata || {}).co, co_paid: (u.app_metadata || {}).paid_via === "checkout"
      })).sort((a, c) => new Date(c.created_at) - new Date(a.created_at));
      const cnt = k => rows.filter(u => u.plan === k).length;
      const stats = {
        views: vs.views == null ? null : vs.views, unique: vs.unique == null ? null : vs.unique, today: vs.today == null ? null : vs.today,
        users: rows.length, new7: rows.filter(u => Date.now() - new Date(u.created_at) < 7 * DAY).length,
        pro: cnt("pro"), trial: cnt("trial"), expired: cnt("expired"),
        pending: requests.filter(r => r.status === "pending").length,
        promo: rows.filter(u => u.promo).length, quota: QUOTA,
        co: rows.filter(u => u.co || u.co_paid).length, co_paid: rows.filter(u => u.co_paid).length
      };
      const gens = await rpc("gen_daily", { days: 30 }); // null = migrasi 2026-12-08 belum dijalankan
      popC.t = 0; // admin selalu melihat nilai terbaru
      return out(200, { stats, users: rows, requests, gens, popup: await popupMode(), qris: !!(process.env.QRIS_API_KEY && process.env.QRIS_WHSEC) });
    }
    if (b.action === "set_popup") {
      if (!["wa", "checkout"].includes(b.popup)) return out(400, { error: "Pilihan tidak dikenal." });
      if (b.popup === "checkout" && !(process.env.QRIS_API_KEY && process.env.QRIS_WHSEC)) return out(409, { error: "QRIS belum dipasang, checkout belum bisa dipakai." });
      const w = await rest("biz_docs?on_conflict=key", {
        method: "POST", headers: sh({ Prefer: "resolution=merge-duplicates,return=minimal" }),
        body: JSON.stringify({ key: "setelan", data: { popup: b.popup }, updated_at: new Date().toISOString() })
      });
      if (!w.ok) throw new Error("Gagal menyimpan setelan (" + w.status + ").");
      popC = { v: b.popup, t: Date.now() };
      return out(200, { ok: true, popup: b.popup });
    }

    if (b.action === "approve" || b.action === "grant") {
      if (!UUID.test(uid || "")) return out(400, { error: "user_id tidak valid." });
      if (b.promo && QUOTA > 0) {
        const sold = await promoSold();
        if (sold >= QUOTA) return out(409, { error: "Slot promo sudah habis. Hilangkan centang promo lalu coba lagi." });
      }
      await setPlan(uid, { plan: "pro", pro_until: null, promo: b.promo ? promoTag() : null, no_komisi: b.gratis ? true : null, pro_at: new Date().toISOString() });
      // Akun sudah Pro di titik ini: gagal menandai pengajuan tidak boleh menghentikan komisi & Purchase.
      let warn = "";
      try { await markRequests("user_id=eq." + uid + "&status=eq.pending", "approved"); }
      catch (e) { warn = e.message || "Gagal memperbarui pengajuan."; console.error("approve markRequests", warn); }
      const km = await createCommission(uid, b.promo ? priceOf(promoTag()) : PRICE_NORMAL);
      let mp = "";
      if (!b.gratis) { try { const ur = await fetch(SB_URL + "/auth/v1/admin/users/" + uid, { headers: sh() }); if (ur.ok) { const bu = await ur.json(); mp = await metaPurchase(bu, b.promo ? priceOf(promoTag()) : PRICE_NORMAL); if (/terkirim/.test(mp)) await markPurchase(bu); } } catch (e) {} }
      return out(200, { ok: true, komisi: km, meta: mp, warn });
    }
    if (b.action === "meta_backfill") {
      if (!META_TOKEN) return out(400, { error: "META_TOKEN belum diisi." });
      const lim = Date.now() - 7 * 864e5 + 36e5;
      const buyers = (await listUsers()).filter(u => { const am = u.app_metadata || {}; return planOf(u) === "pro" && am.pro_at && !am.no_komisi && Date.parse(am.pro_at) > lim; });
      const us = buyers.filter(u => !purchaseSent(u.app_metadata));
      let sent = 0, fail = 0, err = "";
      for (const u of us) { const m = await metaPurchase(u, priceOf((u.app_metadata || {}).promo), u.app_metadata.pro_at); if (/terkirim/.test(m)) { sent++; await markPurchase(u); } else { fail++; err = err || m; } }
      const crypto = require("crypto"), H = s => crypto.createHash("sha256").update(String(s)).digest("hex");
      const regs = (await listUsers()).filter(u => !(u.app_metadata || {}).reg_sent && !((u.app_metadata || {}).co && planOf(u) !== "pro") && Date.parse(u.created_at) > lim);
      let rs = 0;
      for (let i = 0; i < regs.length; i += 50) {
        const part = regs.slice(i, i + 50);
        const data = part.map(u => ({ event_name: "CompleteRegistration", event_time: Math.floor(Date.parse(u.created_at) / 1000), event_id: "reg-" + u.id,
          action_source: "website", event_source_url: SITE, user_data: { em: [H(String(u.email || "").trim().toLowerCase())], external_id: [H(u.id)], country: [H("id")] },
          custom_data: { content_name: "Daftar akun", status: "trial" } }));
        const r = await fetch("https://graph.facebook.com/" + META_VER + "/" + META_PIXEL + "/events?access_token=" + encodeURIComponent(META_TOKEN),
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
        if (r.ok) { rs += part.length; await Promise.all(part.map(u => setPlan(u.id, { reg_sent: true }).catch(() => {}))); }
        else { let m = ""; try { const j = await r.json(); m = (j.error && (j.error.error_user_msg || j.error.message)) || ""; } catch (e) {} err = err || ("Daftar: Meta " + r.status + ": " + m); }
      }
      return out(200, { ok: true, total: us.length, skip: buyers.length - us.length, sent, fail, err, reg_total: regs.length, reg_sent: rs });
    }
    if (b.action === "revoke") {
      if (!UUID.test(uid || "")) return out(400, { error: "user_id tidak valid." });
      await setPlan(uid, { plan: "free", pro_until: null, promo: null, pro_at: null });
      return out(200, { ok: true });
    }
    if (b.action === "reject") {
      if (!UUID.test(rid || "")) return out(400, { error: "request_id tidak valid." });
      await markRequests("id=eq." + rid, "rejected");
      return out(200, { ok: true });
    }
    if (b.action === "aff_sync") {
      // Catat komisi untuk semua pembeli Pro yang daftar lewat affiliate tapi komisinya belum tercatat.
      const users = await listUsers(); let baru = 0; const lewat = [];
      // Lewati pembeli yang komisinya sudah tercatat, agar tidak memanggil server ratusan kali.
      const cr = await rest("aff_commissions?select=buyer_id&limit=100000");
      const done = new Set(cr.ok ? (await cr.json()).map(c => c.buyer_id) : []);
      for (const u of users) {
        if (planOf(u) !== "pro" || !(u.user_metadata || {}).ref || done.has(u.id)) continue;
        const pm = (u.app_metadata || {}).promo;
        const m = await createCommission(u.id, priceOf(pm));
        if (m.startsWith("komisi")) baru++; else if (m && m !== "sudah tercatat") lewat.push(u.email + ": " + m);
      }
      return out(200, { ok: true, komisi: "komisi baru dicatat: " + baru + (lewat.length ? ". Dilewati: " + lewat.join("; ") : "") });
    }
    if (b.action === "ads_overview") {
// Penjualan Pro (closing) untuk halaman /iklan.html
const users = await listUsers();
const rr = await rest("pro_requests?select=user_id,status,handled_at,created_at&status=eq.approved&limit=2000");
const reqs = rr.ok ? await rr.json() : [];
const cr = await rest("aff_commissions?select=buyer_id,amount&limit=5000");
const coms = cr.ok ? await cr.json() : [];
const handled = {}; reqs.forEach(r => { const t = r.handled_at || r.created_at; if (!handled[r.user_id] || t > handled[r.user_id]) handled[r.user_id] = t; });
const comOf = {}; coms.forEach(c => { comOf[c.buyer_id] = (comOf[c.buyer_id] || 0) + (c.amount || 0); });
const sales = users.filter(u => planOf(u) === "pro").map(u => {
const am = u.app_metadata || {}, gratis = !!am.no_komisi;
const price = gratis ? 0 : priceOf(am.promo);
const date = am.pro_at || handled[u.id] || u.created_at;
return { id: u.id, email: u.email, date, signup: u.created_at, est: !am.pro_at && !handled[u.id], price, gratis, promo: am.promo || null, ref: (u.user_metadata || {}).ref || null, src: srcOf(u), komisi: comOf[u.id] || 0 };
}).sort((a, c) => new Date(c.date) - new Date(a.date));
return out(200, { sales, signups: users.map(u => u.created_at), signup_src: users.map(srcOf), meta: !!META_TOKEN });
}
// Dashboard bisnis (repo ayatreels-dashboard): strategi, jadwal, bisnis model, eksperimen.
if (b.action === "dash_get") {
  // Jadwal konten disimpan per pekan (konten_YYYYMMDD) dan hanya dikirim bila diminta, supaya dashboard tetap ringan.
  const keys = Array.isArray(b.keys) ? b.keys.filter(k => typeof k === "string" && /^[a-z][a-z0-9_]{1,30}$/.test(k)).slice(0, 8) : null;
  if (keys && !keys.length) return out(400, { error: "Jenis catatan tidak dikenal." });
  const r = await rest("biz_docs?select=key,data,updated_at&key=" + (keys ? "in.(" + keys.join(",") + ")" : "not.like.konten_*"));
  if (!r.ok) throw new Error("Gagal membaca catatan dashboard (" + r.status + ").");
  const docs = {}; (await r.json()).forEach(d => { docs[d.key] = { data: d.data, at: d.updated_at }; });
  return out(200, { docs });
}
if (b.action === "dash_set") {
  if (!["strategi", "jadwal", "bisnis", "eksperimen", "target"].includes(b.key) && !/^konten_20\d{6}$/.test(b.key || "")) return out(400, { error: "Jenis catatan tidak dikenal." });
  if (!b.data || typeof b.data !== "object" || JSON.stringify(b.data).length > 200000) return out(400, { error: "Isi catatan tidak valid atau terlalu besar." });
  // Tolak jika perangkat lain sudah menyimpan versi yang lebih baru.
  const cr = await rest("biz_docs?select=data,updated_at&key=eq." + b.key);
  if (!cr.ok) throw new Error("Gagal membaca catatan (" + cr.status + ").");
  const cur = (await cr.json())[0];
  if (cur && cur.updated_at !== b.at) return out(409, { error: "Catatan ini sudah diubah dari perangkat lain.", data: cur.data, at: cur.updated_at });
  const at = new Date().toISOString();
  const w = await rest("biz_docs?on_conflict=key", {
    method: "POST", headers: sh({ Prefer: "resolution=merge-duplicates,return=representation" }),
    body: JSON.stringify({ key: b.key, data: b.data, updated_at: at })
  });
  if (!w.ok) throw new Error("Gagal menyimpan catatan (" + w.status + ").");
  return out(200, { ok: true, at: (await w.json())[0].updated_at });
}
if (b.action === "set_pro_at") {
  if (!UUID.test(uid || "")) return out(400, { error: "user_id tidak valid." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) return out(400, { error: "Tanggal tidak valid." });
  await setPlan(uid, { pro_at: b.date + "T12:00:00+07:00" });
  return out(200, { ok: true });
}
if (b.action === "meta_insights") {
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
  if (!ok(b.since) || !ok(b.until)) return out(400, { error: "Rentang tanggal tidak valid." });
  const r = await metaInsights(b.since, b.until, b.level);
  return out(r.error ? 502 : 200, r);
}
if (b.action === "aff_overview") return out(200, await affOverview());
if (b.action === "com_void") {
  // Batalkan satu komisi yang belum dibayar: nilainya jadi Rp0. Barisnya disimpan supaya Sinkron komisi tidak mencatatnya lagi.
  if (!UUID.test(b.com_id || "")) return out(400, { error: "id komisi tidak valid." });
  const r = await rest("aff_commissions?id=eq." + b.com_id + "&status=eq.unpaid&amount=gt.0", {
    method: "PATCH", headers: sh({ Prefer: "return=representation" }), body: JSON.stringify({ amount: 0 })
  });
  if (!r.ok) throw new Error("Gagal membatalkan komisi (" + r.status + ").");
  if (!(await r.json()).length) return out(409, { error: "Komisi ini sudah dibayar atau sudah dibatalkan." });
  return out(200, { ok: true });
}
    if (b.action === "aff_approve" || b.action === "aff_reject" || b.action === "aff_pay") {
      const aid = b.aff_id;
      if (!UUID.test(aid || "")) return out(400, { error: "affiliate id tidak valid." });
      if (b.action === "aff_pay") {
        const r = await rest("aff_commissions?affiliate_id=eq." + aid + "&status=eq.unpaid&amount=gt.0", {
          method: "PATCH", headers: sh({ Prefer: "return=minimal" }),
          body: JSON.stringify({ status: "paid", paid_at: new Date().toISOString() })
        });
        if (!r.ok) throw new Error("Gagal menandai komisi dibayar (" + r.status + ").");
        return out(200, { ok: true });
      }
      const gr = await rest("affiliates?select=id,email,code&id=eq." + aid + "&limit=1");
      const row = gr.ok ? (await gr.json())[0] : null;
      if (!row) return out(404, { error: "Affiliate tidak ditemukan." });
      if (b.action === "aff_reject") {
        await rest("affiliates?id=eq." + aid, { method: "PATCH", headers: sh({ Prefer: "return=minimal" }), body: JSON.stringify({ status: "rejected", handled_at: new Date().toISOString() }) });
        return out(200, { ok: true });
      }
      for (let i = 0; i < 8; i++) {
        const code = row.code || makeCode(row.email);
        const r = await rest("affiliates?id=eq." + aid, {
          method: "PATCH", headers: sh({ Prefer: "return=minimal" }),
          body: JSON.stringify({ status: "approved", code, handled_at: new Date().toISOString() })
        });
        if (r.ok) return out(200, { ok: true, code });
        if (r.status !== 409 || row.code) throw new Error("Gagal menyetujui affiliate (" + r.status + ").");
      }
      throw new Error("Gagal membuat kode unik, coba lagi.");
    }
    return out(400, { error: "Aksi tidak dikenal." });
  } catch (e) {
    return out(500, { error: e.message || "Kesalahan server." });
  }
};

// ---------- AKTIVASI OTOMATIS (dipakai api/qris.js) ----------
// Harga yang berlaku sekarang, sama dengan jadwal PSTAGE di index.html.
// Harga khusus per iklan: hanya untuk pengunjung yang datang dari kode ?iklan= ini (samakan dengan AD35 di index.html).
// Hapus barisnya bila iklannya sudah dihentikan, supaya semua kembali ke harga normal.
const AD_PRICE = { "a35-sales": { promo: "early5", price: PRICE_PROMO_5 } };
module.exports.priceNow = src => Object.hasOwn(AD_PRICE, src || "") ? AD_PRICE[src] : Date.now() < Date.parse("2027-01-01T00:00:00+07:00")
  ? { promo: promoTag(), price: priceOf(promoTag()) }
  : { promo: null, price: PRICE_NORMAL };
// Jadikan Pro setelah pembayaran QRIS lunas. Aman dipanggil berulang untuk invoice yang sama.
module.exports.activatePro = async (uid, o) => {
  if (!UUID.test(uid || "")) throw new Error("user_id tidak valid.");
  const ur = await fetch(SB_URL + "/auth/v1/admin/users/" + uid, { headers: sh() });
  if (!ur.ok) throw new Error("Gagal membaca pengguna (" + ur.status + ").");
  const u = await ur.json(), am = u.app_metadata || {};
  if (o.inv && am.qris_inv === o.inv) return { already: true };
  if (planOf(u) === "pro") { await setPlan(uid, { qris_inv: o.inv || null, qris_dup: true }); return { already: true, note: "sudah Pro sebelumnya" }; }
  const at = new Date().toISOString();
  await setPlan(uid, { plan: "pro", pro_until: null, promo: o.promo || null, no_komisi: null, pro_at: at, paid_via: o.via || "qris", qris_inv: o.inv || null, paid_amount: o.amount || o.price });
  try { await markRequests("user_id=eq." + uid + "&status=eq.pending", "approved"); } catch (e) { console.error("qris markRequests", e.message); }
  const km = await createCommission(uid, o.price);
  let mp = "";
  try { const bu = Object.assign({}, u, { app_metadata: Object.assign({}, am, { pro_at: at }) }); mp = await metaPurchase(bu, o.price, at); if (/terkirim/.test(mp)) await markPurchase(bu); } catch (e) {}
  return { ok: true, komisi: km, meta: mp };
};

// ---------- CHECKOUT TANPA LOGIN (dipakai api/qris.js) ----------
module.exports.popupMode = popupMode;
module.exports.PRICE_NORMAL = PRICE_NORMAL;
// Buat akun yang emailnya belum dikonfirmasi: belum bisa dipakai masuk sampai pembayarannya lunas. Tidak ada email yang terkirim.
module.exports.createBuyer = async (email, password, um, am) => {
  const r = await fetch(SB_URL + "/auth/v1/admin/users", { method: "POST", headers: sh(), body: JSON.stringify({ email, password, email_confirm: false, user_metadata: um, app_metadata: am }) });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.id) return { id: j.id };
  if (j.error_code === "email_exists" || /already.*(registered|exists)/i.test(j.msg || j.message || "")) return { exists: true };
  if (j.error_code === "weak_password") return { error: "Kata sandi terlalu lemah. Pakai minimal 6 karakter." };
  if (/email/i.test(j.error_code || "") || r.status === 422) return { error: "Email tidak bisa dipakai. Periksa lagi penulisannya." };
  throw new Error("Gagal membuat akun (" + r.status + ").");
};
module.exports.findByEmail = async email => (await listUsers()).find(u => String(u.email || "").toLowerCase() === email) || null;
module.exports.confirmBuyer = async uid => {
  const r = await fetch(SB_URL + "/auth/v1/admin/users/" + uid, { method: "PUT", headers: sh(), body: JSON.stringify({ email_confirm: true }) });
  if (!r.ok) throw new Error("Gagal mengaktifkan akun (" + r.status + ").");
  return (await r.json()).email;
};
// Token masuk sekali pakai untuk pembeli yang baru lunas. Tidak ada email yang terkirim.
module.exports.loginToken = async email => {
  const r = await fetch(SB_URL + "/auth/v1/admin/generate_link", { method: "POST", headers: sh(), body: JSON.stringify({ type: "magiclink", email }) });
  if (!r.ok) throw new Error("Gagal membuat token masuk (" + r.status + ").");
  const j = await r.json(), p = j.properties || j;
  return p.hashed_token ? { token_hash: p.hashed_token, type: p.verification_type || "magiclink" } : null;
};
