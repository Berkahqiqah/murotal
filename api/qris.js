// api/qris.js - pembayaran Pro lewat QRIS (QRIS Connect, https://qris.qumatic.com)
// Kunci diisi sendiri sebagai secret di Cloudflare (Workers > ayatreels > Settings > Variables and Secrets):
//   QRIS_API_KEY  = API key klien (qk_...)
//   QRIS_WHSEC    = signing secret webhook (whsec_...). Saat rotasi, isi QRIS_WHSEC_OLD dengan secret lama selama masa transisi.
// Callback URL di dashboard QRIS: https://ayatreels.biz.id/api/qris-hook
//
// GET  /api/qris                       -> { on } apakah QRIS sudah dipasang
// POST /api/qris {action:"create"}     -> buat / pakai ulang invoice untuk akun yang login
// POST /api/qris {action:"status",id}  -> baca status invoice; bila lunas, Pro langsung diaktifkan
// POST /api/qris-hook                  -> webhook invoice.paid / invoice.expired (lihat hook di bawah)
const crypto = require("crypto");
const core = require("./_admin.js");

const SB_URL = (process.env.SUPABASE_URL || "https://amktgzdvkuiachxwrcsi.supabase.co").replace(/\/$/, "");
const ANON = process.env.SUPABASE_ANON_KEY || "sb_publishable_dzsT6aE7JIY3-C9nR71Ldw_sbhjhnMD";
const BASE = "https://qris.qumatic.com";
const KEY = () => process.env.QRIS_API_KEY || "";
const SITE = "https://ayatreels.biz.id/";
const HOUR = 3600e3;

async function qapi(path, opt) {
  const r = await fetch(BASE + path, Object.assign({}, opt || {}, {
    headers: Object.assign({ Authorization: "Bearer " + KEY() }, opt && opt.body ? { "Content-Type": "application/json" } : {})
  }));
  let j = {}; try { j = await r.json(); } catch (e) {}
  return { status: r.status, ok: r.ok, j };
}

async function userOf(req) {
  const a = req.headers.authorization || "";
  const t = a.startsWith("Bearer ") ? a.slice(7) : "";
  if (!t) return null;
  const r = await fetch(SB_URL + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + t } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id && u.email ? u : null;
}

const isPro = u => (u.app_metadata || {}).plan === "pro";
// Data yang aman dikirim ke browser.
const view = inv => ({
  id: inv.id, status: inv.status, amount: inv.amount, base_amount: inv.base_amount,
  qr_svg_url: inv.status === "pending" ? inv.qr_svg_url : null, pay_url: inv.pay_url, expires_at: inv.expires_at
});

// Invoice lunas -> Pro. Hanya invoice buatan server ini (ref "pro-<uid>-...") dengan nominal sesuai yang diaktifkan.
async function settle(inv) {
  if (!inv || inv.status !== "paid") return { paid: false };
  const md = inv.metadata || {}, uid = md.user_id;
  if (!uid || !String(inv.ref || "").startsWith("pro-" + uid + "-")) throw new Error("Invoice bukan untuk Pro Ayat Reels.");
  const price = Number(md.price) || 0;
  if (!price || Number(inv.base_amount) !== price) throw new Error("Nominal invoice tidak cocok.");
  const r = await core.activatePro(uid, { price, promo: md.promo || null, inv: inv.id, amount: inv.amount });
  return Object.assign({ paid: true }, r);
}

function verifySig(header, raw) {
  const p = {};
  String(header || "").split(",").forEach(x => { const i = x.indexOf("="); if (i > 0) p[x.slice(0, i).trim()] = x.slice(i + 1).trim(); });
  const t = Number(p.t);
  if (!Number.isInteger(t) || !p.v1 || Math.abs(Date.now() / 1000 - t) > 300) return false;
  let got; try { got = Buffer.from(p.v1, "hex"); } catch (e) { return false; }
  return [process.env.QRIS_WHSEC, process.env.QRIS_WHSEC_OLD].filter(Boolean).some(sec => {
    const mac = crypto.createHmac("sha256", sec).update(t + "." + raw).digest();
    return got.length === mac.length && crypto.timingSafeEqual(got, mac);
  });
}

// Webhook: verifikasi tanda tangan, lalu tanya ulang status ke API (callback hanya sinyal).
// Pengaktifan Pro idempoten (dicatat lewat app_metadata.qris_inv), jadi event yang terkirim dua kali aman.
async function hook(req, res) {
  const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  if (!process.env.QRIS_WHSEC) return res.status(503).send("QRIS_WHSEC belum diisi");
  if (!verifySig(req.headers["qris-signature"], raw)) return res.status(401).send("bad signature");
  let evt; try { evt = JSON.parse(raw); } catch (e) { return res.status(400).send("bad json"); }
  const id = evt && evt.data && evt.data.id;
  if (!id || !/^inv_[\w-]+$/.test(id)) return res.status(200).send("ok");
  const g = await qapi("/v1/invoices/" + encodeURIComponent(id));
  if (!g.ok) return res.status(503).send("retry");
  try { await settle(g.j); }
  catch (e) {
    if (/bukan untuk Pro|tidak cocok/.test(e.message)) { console.error("qris hook", id, e.message); return res.status(200).send("ignored"); }
    console.error("qris hook", id, e); return res.status(503).send("retry");
  }
  return res.status(200).send("ok");
}

async function main(req, res) {
  const out = (c, o) => res.status(c).json(o);
  if (req.method === "GET") return out(200, { on: !!(KEY() && process.env.QRIS_WHSEC) });
  if (req.method !== "POST") return out(405, { error: "Metode tidak diizinkan." });
  if (!KEY()) return out(503, { error: "Pembayaran QRIS belum dipasang. Silakan beli lewat WhatsApp." });
  const u = await userOf(req);
  if (!u) return out(401, { error: "Masuk dulu ke akunmu untuk membayar." });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

  if (b.action === "create") {
    if (isPro(u)) return out(409, { error: "Akunmu sudah Pro.", pro: true });
    const { price, promo } = core.priceNow();
    // ref tetap selama satu jam per akun dan harga, jadi membuka popup berulang memakai invoice yang sama.
    // Invoice berlaku 2 jam, sehingga QR yang tampil selalu masih berlaku minimal 1 jam.
    const ref = "pro-" + u.id + "-" + price + "-" + Math.floor(Date.now() / HOUR);
    const c = await qapi("/v1/invoices", { method: "POST", body: JSON.stringify({
      amount: price, ref, description: "Ayat Reels Pro (seumur hidup)",
      customer_name: String(u.email).split("@")[0].slice(0, 100),
      metadata: { user_id: u.id, price, promo }, expires_in: 7200, return_url: SITE + "#app"
    }) });
    if (!c.ok) {
      const code = (c.j.error || {}).code || c.status;
      console.error("qris create", code, (c.j.error || {}).message);
      const msg = code === "no_slot" || code === 429 || code === "rate_limited" ? "QRIS sedang ramai. Coba lagi beberapa menit lagi, atau beli lewat WhatsApp."
        : "QRIS sedang tidak bisa dipakai. Silakan beli lewat WhatsApp.";
      return out(502, { error: msg });
    }
    return out(200, Object.assign(view(c.j), { price }));
  }

  if (b.action === "status") {
    if (!/^inv_[\w-]+$/.test(String(b.id || ""))) return out(400, { error: "Invoice tidak valid." });
    const g = await qapi("/v1/invoices/" + encodeURIComponent(b.id));
    if (!g.ok) return out(502, { error: "Gagal memeriksa pembayaran. Coba lagi." });
    if ((g.j.metadata || {}).user_id !== u.id) return out(404, { error: "Invoice tidak ditemukan." });
    let pro = false;
    if (g.j.status === "paid") { await settle(g.j); pro = true; }
    return out(200, Object.assign(view(g.j), { pro }));
  }
  return out(400, { error: "Aksi tidak dikenal." });
}

module.exports = async (req, res) => {
  try {
    const path = String(req.url || "").split("?")[0];
    if (/\/api\/qris-hook\/?$/.test(path)) return await hook(req, res);
    return await main(req, res);
  } catch (e) {
    console.error("qris", e);
    return res.status(500).json({ error: "Kesalahan server." });
  }
};
module.exports.verifySig = verifySig;
