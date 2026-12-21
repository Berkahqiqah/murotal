// api/qris.js - pembayaran Pro lewat QRIS (QRIS Connect, https://qris.qumatic.com)
// Kunci diisi sendiri sebagai secret di Cloudflare (Workers > ayatreels > Settings > Variables and Secrets):
//   QRIS_API_KEY  = API key klien (qk_...)
//   QRIS_WHSEC    = signing secret webhook (whsec_...). Saat rotasi, isi QRIS_WHSEC_OLD dengan secret lama selama masa transisi.
// Callback URL di dashboard QRIS: https://ayatreels.biz.id/api/qris-hook
//
// GET  /api/qris                       -> { on, popup, price, base } apakah QRIS sudah dipasang, tujuan tombol popup, harga sekarang
// POST /api/qris {action:"checkout"}   -> halaman /checkout: buat akun (belum aktif) + invoice, tanpa login
// POST /api/qris {action:"costatus"}   -> status invoice checkout memakai tiket; bila lunas, akun aktif, Pro, dan dapat token masuk
// GET  /api/qris?qr=inv_...            -> isi SVG kode QR invoice yang belum dibayar, untuk tombol Simpan gambar QR
// POST /api/qris {action:"create"}     -> buat / pakai ulang invoice untuk akun yang login
// POST /api/qris {action:"status",id}  -> baca status invoice; bila lunas, Pro langsung diaktifkan
// POST /api/qris {action:"wa",id,img}  -> kirim gambar QR + link bayar ke WhatsApp pembeli lewat Fonnte (secret FONNTE_TOKEN)
// POST /api/qris-hook                  -> webhook invoice.paid / invoice.expired (lihat hook di bawah)
const crypto = require("crypto");
const core = require("./_admin.js");

const SB_URL = (process.env.SUPABASE_URL || "https://amktgzdvkuiachxwrcsi.supabase.co").replace(/\/$/, "");
const ANON = process.env.SUPABASE_ANON_KEY || "sb_publishable_dzsT6aE7JIY3-C9nR71Ldw_sbhjhnMD";
const BASE = "https://qris.qumatic.com";
const KEY = () => process.env.QRIS_API_KEY || "";
const SITE = "https://ayatreels.biz.id/";
const HOUR = 3600e3;

// ---------- WHATSAPP LEWAT FONNTE ----------
// Secret FONNTE_TOKEN (token device dari dashboard fonnte.com). Kosong = fitur mati, checkout tetap jalan seperti biasa.
const FON = () => process.env.FONNTE_TOKEN || "";
function hp(v) { let d = String(v || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "62" + d.slice(1); else if (d.startsWith("8")) d = "62" + d; return /^628\d{7,12}$/.test(d) ? d : ""; }
async function fonnte(target, message, png) {
  const send = async withFile => {
    const f = new FormData(); f.append("target", target); f.append("message", message); f.append("countryCode", "62");
    if (withFile) f.append("file", new Blob([png], { type: "image/png" }), "qris-ayat-reels.png");
    const r = await fetch("https://api.fonnte.com/send", { method: "POST", headers: { Authorization: FON() }, body: f });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok && j.status === true, why: j.reason || j.detail || r.status };
  };
  let r = png ? await send(true) : { ok: false };
  if (!r.ok) { if (png) console.error("fonnte file", r.why); r = await send(false); } // paket tanpa lampiran: kirim teks + link saja
  if (!r.ok) console.error("fonnte", r.why);
  return r.ok;
}
const jam = t => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB";
const waSent = new Map();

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
  const r = await core.activatePro(uid, { price, promo: md.promo || null, inv: inv.id, amount: inv.amount, via: md.co ? "checkout" : "qris" });
  if (md.co) r.email = await core.confirmBuyer(uid); // akun dari halaman checkout baru bisa dipakai masuk setelah lunas
  if (r.ok && md.wa && FON()) {
    try { await fonnte(md.wa, "Alhamdulillah, pembayaran Rp" + Number(inv.amount).toLocaleString("id-ID") + " sudah diterima. Akun Ayat Reels Pro kamu sudah aktif.\n\nMasuk di " + SITE + (r.email ? " dengan email " + r.email : "") + ".\n\nJazakallahu khairan."); }
    catch (e) { console.error("fonnte lunas", e.message); }
  }
  return Object.assign({ paid: true }, r);
}

async function makeInvoice(uid, name, extra) {
  const { price, promo } = core.priceNow();
  // ref tetap selama satu jam per akun dan harga, jadi membuka popup berulang memakai invoice yang sama.
  // Invoice berlaku 2 jam, sehingga QR yang tampil selalu masih berlaku minimal 1 jam.
  const ref = "pro-" + uid + "-" + price + "-" + Math.floor(Date.now() / HOUR);
  const c = await qapi("/v1/invoices", { method: "POST", body: JSON.stringify({
    amount: price, ref, description: "Ayat Reels Pro (lifetime)", customer_name: String(name).slice(0, 100),
    metadata: Object.assign({ user_id: uid, price, promo }, extra || {}), expires_in: 7200, return_url: SITE + (extra && extra.co ? "checkout" : "#app")
  }) });
  if (c.ok) return Object.assign(view(c.j), { price });
  const code = (c.j.error || {}).code || c.status;
  console.error("qris create", code, (c.j.error || {}).message);
  return { error: code === "no_slot" || code === 429 || code === "rate_limited" ? "QRIS sedang ramai. Coba lagi beberapa menit lagi, atau beli lewat WhatsApp."
    : "QRIS sedang tidak bisa dipakai. Silakan beli lewat WhatsApp." };
}

// ---------- CHECKOUT TANPA LOGIN ----------
// Tiket = bukti bahwa browser inilah yang mengisi formulir checkout. Dipakai memeriksa status dan masuk otomatis setelah lunas.
const mac = s => crypto.createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY || "").update("checkout-v1:" + s).digest("hex");
const ticketFor = uid => { const p = uid + "." + (Date.now() + 24 * HOUR); return p + "." + mac(p); };
function readTicket(t) {
  const m = /^([0-9a-f-]{36})\.(\d{13})\.([0-9a-f]{64})$/.exec(String(t || ""));
  if (!m || !process.env.SUPABASE_SERVICE_ROLE_KEY || Number(m[2]) < Date.now()) return null;
  return crypto.timingSafeEqual(Buffer.from(m[3], "hex"), Buffer.from(mac(m[1] + "." + m[2]), "hex")) ? m[1] : null;
}
// Rem sederhana per alamat IP (per server Cloudflare). Longgar, karena satu IP operator seluler dipakai banyak orang.
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const a = (hits.get(ip) || []).filter(t => now - t < 6e5);
  a.push(now); hits.set(ip, a);
  return a.length > 30;
}
const cookie = (req, k) => { const m = (req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + k + "=([^;]+)")); try { return m ? decodeURIComponent(m[1]) : ""; } catch (e) { return ""; } };

async function checkout(req, out, b) {
  if (!process.env.QRIS_WHSEC || !process.env.SUPABASE_SERVICE_ROLE_KEY) return out(503, { error: "Checkout belum dipasang. Silakan beli lewat WhatsApp." });
  const name = String(b.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 80);
  const email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "");
  if (name.length < 2) return out(400, { error: "Isi nama lengkapmu dulu.", field: "name" });
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return out(400, { error: "Isi email yang valid dulu.", field: "email" });
  if (pw.length < 6 || pw.length > 72) return out(400, { error: "Kata sandi 6 sampai 72 karakter.", field: "password" });
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (tooMany(ip)) return out(429, { error: "Terlalu banyak percobaan. Tunggu 10 menit, atau beli lewat WhatsApp." });

  // Penanda iklan dan affiliate, sama seperti pendaftaran biasa (lihat api/daftar.js).
  const am = { co: true }, mx = {};
  const src = String(b.src || "").toLowerCase(); if (/^[a-z0-9][a-z0-9_-]{1,39}$/.test(src)) am.src = src;
  const fbp = cookie(req, "_fbp"), fbc = cookie(req, "_fbc") || (/^fb\.1\.\d+\./.test(b.fbc || "") ? String(b.fbc).slice(0, 300) : "");
  if (fbp) mx.fbp = fbp; if (fbc) mx.fbc = fbc; if (ip) mx.ip = ip;
  const ua = String(req.headers["user-agent"] || "").slice(0, 200); if (ua) mx.ua = ua;
  am.mx = mx;
  const wa = hp(b.wa);
  if (FON() && !wa) return out(400, { error: "Isi nomor WhatsApp yang aktif, contoh 081234567890.", field: "wa" });
  const um = { full_name: name }, ref = String(b.ref || "").toUpperCase(); if (/^[A-Z0-9]{3,20}$/.test(ref)) um.ref = ref;
  if (wa) um.wa = wa;

  const c = await core.createBuyer(email, pw, um, am);
  if (c.error) return out(400, { error: c.error, field: /sandi/.test(c.error) ? "password" : "email" });
  let uid = c.id;
  if (c.exists) {
    // Akun aktif harus masuk dulu di browser (halaman checkout mencobanya sendiri). Yang belum aktif boleh lanjut bila kata sandinya cocok.
    if (!b.resume) return out(409, { error: "Email ini sudah terdaftar.", exists: true });
    const r = await fetch(SB_URL + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pw }) });
    const j = await r.json().catch(() => ({}));
    if (j.error_code !== "email_not_confirmed") return out(409, { error: "Email ini sudah terdaftar dengan kata sandi lain.", wrong: true, field: "password" });
    const u = await core.findByEmail(email);
    if (!u) return out(409, { error: "Akun tidak ditemukan. Coba lagi." });
    uid = u.id;
  }
  const inv = await makeInvoice(uid, name, wa ? { co: 1, wa, nm: name } : { co: 1 });
  if (inv.error) return out(502, { error: inv.error });
  return out(200, Object.assign(inv, { ticket: ticketFor(uid) }));
}

async function coStatus(out, b) {
  const uid = readTicket(b.ticket);
  if (!uid) return out(401, { error: "Sesi checkout sudah berakhir. Isi formulirnya lagi." });
  if (!/^inv_[\w-]+$/.test(String(b.id || ""))) return out(400, { error: "Invoice tidak valid." });
  const g = await qapi("/v1/invoices/" + encodeURIComponent(b.id));
  if (!g.ok) return out(502, { error: "Gagal memeriksa pembayaran. Coba lagi." });
  const md = g.j.metadata || {};
  if (md.user_id !== uid || !md.co) return out(404, { error: "Invoice tidak ditemukan." });
  if (g.j.status !== "paid") return out(200, Object.assign(view(g.j), { pro: false }));
  const s = await settle(g.j);
  let login = null;
  try { login = await core.loginToken(s.email); } catch (e) { console.error("checkout login", e.message); } // gagal: halaman memakai kata sandi
  return out(200, Object.assign(view(g.j), { pro: true, login }));
}

// Kirim QR ke WhatsApp pembeli. Nomor diambil dari invoice (bukan dari browser), dan tiap invoice hanya dikirim sekali.
async function sendQr(out, b, uid, co) {
  if (!uid) return out(401, { error: "Sesi checkout sudah berakhir." });
  if (!FON()) return out(200, { sent: false });
  const id = String(b.id || "");
  if (!/^inv_[\w-]+$/.test(id)) return out(400, { error: "Invoice tidak valid." });
  if (waSent.has(id)) return out(200, { sent: true, to: waSent.get(id) });
  const g = await qapi("/v1/invoices/" + encodeURIComponent(id));
  if (!g.ok) return out(502, { error: "Gagal membaca invoice." });
  const md = g.j.metadata || {};
  if (md.user_id !== uid || (co && !md.co)) return out(404, { error: "Invoice tidak ditemukan." });
  if (!md.wa || g.j.status !== "pending") return out(200, { sent: false });
  let png = null;
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.img || ""));
  if (m && m[1].length < 7e5) png = Buffer.from(m[1], "base64");
  const amt = "Rp" + Number(g.j.amount).toLocaleString("id-ID");
  const msg = "Assalamu'alaikum" + (md.nm ? " " + md.nm : "") + ",\n\nIni kode QRIS untuk Ayat Reels Pro (lifetime).\n\nTotal bayar: *" + amt + "*\nNominal harus persis sampai 3 angka terakhir supaya terbaca otomatis.\nBerlaku sampai pukul " + jam(g.j.expires_at) + ".\n\nCara bayar: simpan gambar QR ini, buka e-wallet atau m-banking, lalu pilih scan QRIS dari galeri." + (g.j.pay_url ? "\n\nAtau buka halaman bayar: " + g.j.pay_url : "") + "\n\nSetelah lunas, akun Pro aktif otomatis dan kamu akan dapat pesan konfirmasi di sini.";
  waSent.set(id, md.wa);
  const ok = await fonnte(md.wa, msg, png);
  if (!ok) { waSent.delete(id); return out(200, { sent: false }); }
  return out(200, { sent: true, to: md.wa });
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
  if (req.method === "GET" && req.query && req.query.qr) {
    // Gambar QR lewat server sendiri, supaya halaman checkout bisa menyimpannya (server QRIS tidak mengizinkan akses lintas situs).
    // Sengaja dikirim sebagai teks biasa agar tidak pernah dijalankan browser sebagai halaman.
    if (!/^inv_[\w-]+$/.test(String(req.query.qr))) return out(400, { error: "Invoice tidak valid." });
    const g = await qapi("/v1/invoices/" + encodeURIComponent(req.query.qr));
    if (!g.ok || g.j.status !== "pending" || !/^https?:\/\//.test(g.j.qr_svg_url || "")) return out(404, { error: "QR tidak tersedia." });
    const r = await fetch(g.j.qr_svg_url), svg = r.ok ? await r.text() : "";
    if (!/<svg[\s>]/.test(svg)) return out(502, { error: "Gagal mengambil gambar QR." });
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(svg);
  }
  if (req.method === "GET") {
    const on = !!(KEY() && process.env.QRIS_WHSEC);
    return out(200, { on, wa: on && !!FON(), popup: on ? await core.popupMode() : "wa", price: core.priceNow().price, base: core.PRICE_NORMAL });
  }
  if (req.method !== "POST") return out(405, { error: "Metode tidak diizinkan." });
  if (!KEY()) return out(503, { error: "Pembayaran QRIS belum dipasang. Silakan beli lewat WhatsApp." });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (b.action === "checkout") return checkout(req, out, b);
  if (b.action === "costatus") return coStatus(out, b);
  if (b.action === "wa" && b.ticket) return sendQr(out, b, readTicket(b.ticket), true);
  const u = await userOf(req);
  if (!u) return out(401, { error: "Masuk dulu ke akunmu untuk membayar." });

  if (b.action === "create") {
    if (isPro(u)) return out(409, { error: "Akunmu sudah Pro.", pro: true });
    const wa = hp(b.wa), nm = String(u.email).split("@")[0];
    const inv = await makeInvoice(u.id, nm, wa ? { wa, nm } : null);
    return inv.error ? out(502, { error: inv.error }) : out(200, inv);
  }

  if (b.action === "wa") return sendQr(out, b, u.id, false);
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
