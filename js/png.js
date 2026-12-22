/* Ayat Reels: Unduh PNG Transparan (teks ayat untuk overlay CapCut/Premiere).
   Dimuat saat tombol "PNG transparan" ditekan. Berdiri sendiri: pilihan disimpan di "ar-png",
   tidak mengubah surah, gaya, atau video di editor. index.html mengoper fungsi yang dipakai;
   hasilnya fungsi untuk membuka jendela PNG. */
window.ARPNG = function ({ $, surahs, getKemenag, getQtt, qcTr, TRS, TFN, isTrial, openPro, toast }) {
const PRO_ONLY = true; /* true = unduh khusus Pro (sama dengan mode Gambar), trial hanya pratinjau. false = semua pengguna */
/* hanya font open source (SIL OFL) yang lengkap harakatnya: [id, keluarga, tebal, nama] */
const AF = [["amiri-b", "Amiri", 700, "Amiri Bold (bawaan)"], ["amiri", "Amiri", 400, "Amiri"], ["amiriq", "Amiri Quran", 400, "Amiri Quran"],
  ["sche-b", "Scheherazade New", 700, "Scheherazade New Bold"], ["sche", "Scheherazade New", 400, "Scheherazade New"],
  ["naskh-b", "Noto Naskh Arabic", 700, "Noto Naskh Arabic Bold"], ["naskh", "Noto Naskh Arabic", 400, "Noto Naskh Arabic"], ["lateef", "Lateef", 400, "Lateef"]];
const LF = TFN.map(f => f[0]).sort((a, b) => (b === "Poppins") - (a === "Poppins"));
const PRE = [["#ffffff", "Putih"], ["#ffcf5c", "Emas"], ["#000000", "Hitam"], ["#1fa463", "Hijau"]];
const COL = [["cA", "Teks Arab"], ["cT", "Terjemahan"], ["cL", "Label ayat"], ["cS", "Bayangan / outline"]];
const EFF = [["soft", "Bayangan lembut"], ["line", "Outline"], ["both", "Bayangan + outline"], ["none", "Tanpa"]];
const SIZE = { blok: [1080, 560], penuh: [1080, 1920] };
const DEF = { fA: "amiri-b", fT: "Poppins", tr: "kemenag", onT: true, onL: true, onS: false, cA: "#ffffff", cT: "#ffffff", cL: "#ffcf5c", cS: "#000000", ef: "soft", zA: 84, zT: 36, hA: 1.8, hT: 1.4, sz: "blok" };
const RNG = [["zA", "Ukuran Arab", 40, 160, 2, v => v + " px"], ["zT", "Ukuran terjemahan", 18, 80, 1, v => v + " px"], ["hA", "Jarak baris Arab", 1.3, 2.6, .05, v => (+v).toFixed(2) + "x"], ["hT", "Jarak baris terjemahan", 1.1, 2.2, .05, v => (+v).toFixed(2) + "x"]];

const O = Object.assign({}, DEF);
try { const o = JSON.parse(localStorage.getItem("ar-png") || "{}"); for (const k in DEF) if (typeof o[k] === typeof DEF[k]) O[k] = o[k]; } catch (e) {}
function fix() {
  if (!AF.some(f => f[0] === O.fA)) O.fA = DEF.fA; if (!LF.includes(O.fT)) O.fT = DEF.fT; if (!SIZE[O.sz]) O.sz = DEF.sz;
  if (!EFF.some(f => f[0] === O.ef)) O.ef = DEF.ef; if (O.tr === "tanpa" || !TRS.some(x => x.k === O.tr)) O.tr = DEF.tr;
  COL.forEach(c => { if (!/^#[0-9a-f]{6}$/i.test(O[c[0]])) O[c[0]] = DEF[c[0]]; });
  RNG.forEach(r => { O[r[0]] = Math.max(r[2], Math.min(r[3], O[r[0]])); });
}
fix();
const save = () => { try { localStorage.setItem("ar-png", JSON.stringify(O)); } catch (e) {} };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- data ayat ---------- */
const BASE = {}, TRC = {};
const once = (box, k, fn) => box[k] || (box[k] = fn().catch(e => { delete box[k]; throw e; }));
/* Data Kemenag memuat dua penanda yang bukan bacaan: \u06D5 (lingkaran kecil) dan \u06D4 (titik). Di font open source
   \u06D5 tampak seperti huruf ha, jadi keduanya tidak digambar. Tanda waqaf yang terpisah spasi ditempelkan ke katanya. */
const clean = s => s.replace(/[\u06D4\u06D5]/g, "").replace(/\s+(?=\p{M})/gu, "").replace(/\s+/g, " ").trim();
async function rowsOf(n, tr) {
  let b; try { b = (await once(BASE, n, () => getKemenag(n))).rows; } catch (e) { throw new Error("Teks ayat gagal diambil. Cek koneksi lalu coba lagi."); }
  let t = b.map(r => r.id);
  if (tr !== "kemenag") {
    const X = TRS.find(x => x.k === tr);
    try { t = await once(TRC, n + "|" + tr, async () => { const v = tr === "tafsiriyah" ? (await getQtt(n)).map(r => r.id) : await qcTr(n, X.qc); if (v.length !== b.length) throw new Error("jumlah ayat tidak cocok"); return v; }); }
    catch (e) { throw new Error("Terjemahan " + X.n + " gagal diambil, pilih terjemahan lain."); }
  }
  const cap = (TRS.find(x => x.k === tr) || {}).cap || "";
  return b.map((r, i) => ({ src: cap ? "Terjemahan: " + cap : "", num: r.num, ar: clean(r.ar), tr: String(t[i] || "").replace(/\s+/g, " ").trim(), lb: "QS. " + surahs[n - 1].englishName + ": " + r.num }));
}

/* ---------- font: wajib benar-benar termuat, supaya PNG tidak memakai font cadangan ---------- */
const af = () => AF.find(f => f[0] === O.fA);
const fAr = z => af()[2] + " " + z + 'px "' + af()[1] + '",Amiri,serif';
const fTr = z => "500 " + z + 'px "' + O.fT + '","Plus Jakarta Sans",sans-serif';
const fLb = z => "600 " + z + 'px "' + O.fT + '","Plus Jakarta Sans",sans-serif';
async function fonts(rows) {
  const uniq = s => [...new Set(s)].join(""), ar = uniq(rows.map(r => r.ar).join("")), la = uniq(rows.map(r => r.tr + r.lb + r.src).join("") + "Aa0");
  const need = [[fAr(64), ar, af()[1]], ['500 32px "' + O.fT + '"', la, O.fT], ['600 32px "' + O.fT + '"', la, O.fT]];
  for (const [f, t, nm] of need) {
    let ok = false;
    for (let i = 0; i < 20 && !ok; i++) { /* berkas CSS font bisa datang belakangan */
      try { const l = await document.fonts.load(f, t); ok = l.length > 0 && l.every(x => x.status === "loaded"); } catch (e) {}
      if (!ok) await wait(250);
    }
    if (!ok) throw new Error("Font " + nm + " gagal dimuat. Cek koneksi lalu coba lagi.");
  }
  document.fonts.load('500 32px "Plus Jakarta Sans"', la).catch(() => {});
  await document.fonts.ready;
}

/* ---------- gambar ---------- */
/* tanda waqaf yang berdiri sendiri menempel ke kata sebelumnya, jadi tidak pernah membuka baris baru */
function arWords(s) {
  const o = []; let pre = "";
  s.trim().split(/\s+/).forEach(w => { if (/[\u0621-\u064A\u0671]/.test(w)) { o.push(pre + w); pre = ""; } else if (o.length) o[o.length - 1] += " " + w; else pre += w + " "; });
  if (pre) o.push(pre.trim()); return o;
}
function greedy(g, ws, mw) { const L = []; let c = ""; ws.forEach(w => { const n = c ? c + " " + w : w; if (c && g.measureText(n).width > mw) { L.push(c); c = w; } else c = n; }); if (c) L.push(c); return L; }
/* jumlah baris tetap paling sedikit, tetapi panjang tiap baris dibuat seimbang */
function wrapB(g, ws, mw) {
  const L = greedy(g, ws, mw); if (L.length < 2) return L;
  let lo = mw * .4, hi = mw, best = L;
  for (let i = 0; i < 9; i++) { const md = (lo + hi) / 2, q = greedy(g, ws, md); if (q.length <= L.length && q.every(l => g.measureText(l).width <= md)) { best = q; hi = md; } else lo = md; }
  return best;
}
function plan1(g, r, k, W) {
  const zA = O.zA * k, zT = O.zT * k, zL = zT * .92, mw = W - 2 * 56, b = [];
  const add = (font, ws, lh, rtl, col, z, gap) => {
    g.font = font; g.direction = rtl ? "rtl" : "ltr"; const L = wrapB(g, ws, mw);
    L.forEach((t, i) => { const m = g.measureText(t); b.push({ t, font, rtl, col, z, up: m.actualBoundingBoxAscent, dn: m.actualBoundingBoxDescent, w: m.width, lh: i ? lh : 0, gap: i ? 0 : gap }); });
  };
  add(fAr(zA), arWords(r.ar), zA * O.hA, true, O.cA, zA, 0);
  if (O.onT && r.tr) add(fTr(zT), r.tr.split(" "), zT * O.hT, false, O.cT, zT, zA * .34);
  if (O.onL) add(fLb(zL), [r.lb], zL * 1.4, false, O.cL, zL, zT * .8);
  /* sumber terjemahan: wajib tampil, kecuali Kemenag (pilihan) */
  if (O.onT && r.tr && r.src && (O.tr !== "kemenag" || O.onS)) { const z = Math.max(14, zT * .56); add(fTr(z), r.src.split(" "), z * 1.35, false, O.cT, z, zT * .55); }
  /* posisi memakai batas tinta asli, jadi harakat tidak pernah terpotong atau menimpa bagian lain */
  let y = 0, prev = null, w = 0;
  b.forEach(l => { y = !prev ? l.up : l.lh ? prev.y + Math.max(l.lh, prev.dn + l.up + l.z * .04) : prev.y + prev.dn + l.gap + l.up; l.y = y; prev = l; w = Math.max(w, l.w); });
  return { b, h: prev.y + prev.dn, w };
}
function render(cv, r) {
  const [W, H] = SIZE[O.sz]; cv.width = W; cv.height = H; const g = cv.getContext("2d"); g.clearRect(0, 0, W, H);
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  const mh = H - 2 * (O.sz === "blok" ? 36 : 120), fits = p => p.h <= mh && p.w <= W - 2 * 40;
  let k = 1, p = plan1(g, r, 1, W);
  if (!fits(p)) { let lo = .1, hi = 1; for (let i = 0; i < 9; i++) { const md = (lo + hi) / 2, q = plan1(g, r, md, W); if (fits(q)) { lo = md; p = q; k = md; } else hi = md; } }
  const y0 = (H - p.h) / 2, set = l => { g.font = l.font; g.direction = l.rtl ? "rtl" : "ltr"; }, sh = O.ef === "soft" || O.ef === "both", ln = O.ef === "line" || O.ef === "both";
  if (sh) p.b.forEach(l => { set(l); g.fillStyle = O.cS; g.shadowColor = O.cS; [[.22, .05], [.09, .035]].forEach(s => { g.shadowBlur = l.z * s[0]; g.shadowOffsetY = l.z * s[1]; g.globalAlpha = .75; g.fillText(l.t, W / 2, y0 + l.y); }); });
  g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0; g.globalAlpha = 1;
  if (ln) { g.lineJoin = "round"; g.miterLimit = 2; g.strokeStyle = O.cS; p.b.forEach(l => { set(l); g.lineWidth = Math.max(2, l.z * .11); g.strokeText(l.t, W / 2, y0 + l.y); }); }
  p.b.forEach(l => { set(l); g.fillStyle = l.col; g.fillText(l.t, W / 2, y0 + l.y); });
  return { k, lines: p.b.length };
}
/* toDataURL, bukan toBlob: Chrome menunda toBlob sampai halaman senggang (bisa 2 detik per gambar) */
function toPng(cv) {
  const d = cv.toDataURL("image/png"), i = d.indexOf(","); if (!d.startsWith("data:image/png")) throw new Error("PNG gagal dibuat. Tutup tab lain lalu coba lagi.");
  const s = atob(d.slice(i + 1)), u = new Uint8Array(s.length); for (let j = 0; j < s.length; j++) u[j] = s.charCodeAt(j); return new Blob([u], { type: "image/png" });
}

/* ---------- ZIP tanpa kompresi (PNG sudah terkompresi) ---------- */
const CT = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipper() {
  const parts = [], cen = []; let off = 0; const d = new Date(), tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  const head = (sig, n, c, len, extra) => { const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const s = v => { h.setUint16(p, v, true); p += 2; }, l = v => { h.setUint32(p, v, true); p += 4; };
    l(sig); if (extra) s(20); s(20); s(0); s(0); s(tm); s(dt); l(c); l(len); l(len); s(n.length); s(0); if (extra) { s(0); s(0); s(0); l(0); l(off); } return h.buffer; };
  return {
    async add(name, blob) { const n = new TextEncoder().encode(name), c = crc(new Uint8Array(await blob.arrayBuffer())); cen.push(head(0x02014b50, n, c, blob.size, true), n); parts.push(head(0x04034b50, n, c, blob.size), n, blob); off += 30 + n.length + blob.size; },
    end() { const cs = cen.reduce((a, x) => a + (x.byteLength), 0), e = new DataView(new ArrayBuffer(22)), n = cen.length / 2; e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, cs, true); e.setUint32(16, off, true); return new Blob([...parts, ...cen, e.buffer], { type: "application/zip" }); }
  };
}
function dl(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
const slug = n => surahs[n - 1].englishName.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
const fname = (n, a) => "ayat-reels-" + String(n).padStart(3, "0") + "-" + slug(n) + "-" + String(a).padStart(3, "0") + ".png";

/* ---------- tampilan ---------- */
const css = document.createElement("style");
css.textContent = `#vPng{z-index:48;padding:0;display:block;background:var(--bg)}
.pgw{max-width:1120px;margin:0 auto;padding:calc(14px + env(safe-area-inset-top,0px)) 16px calc(28px + env(safe-area-inset-bottom,0px));display:grid;gap:18px;color:var(--ink)}
.pgh{display:flex;align-items:center;gap:12px}.pgh h2{margin:0;font-size:19px;flex:1}.pgh button{min-height:44px}
.pgg{display:grid;gap:18px;min-width:0}.pgg>*{min-width:0}
.pgp{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pgp canvas{width:100%;height:auto;border-radius:12px;border:1px solid var(--line);aspect-ratio:auto}
.pgp.blok{grid-template-columns:1fr}
.pgp canvas.dk{background:#12161c}.pgp canvas.lt{background:#f2efe8}.pgp.blok{gap:8px}
.pgn{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:10px}.pgn b{min-width:130px;text-align:center;font-size:14px}
.pgc{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center;margin-top:12px}.pgc>span{font-size:13.5px;font-weight:600}
.pgs{display:flex;gap:6px}.pgs button{width:34px;height:34px;border-radius:50%;border:1px solid var(--mut);padding:0}.pgs button.on{outline:2px solid var(--gold);outline-offset:2px}.pgs input{width:44px;min-height:34px;height:34px;padding:3px;border-radius:10px;cursor:pointer}
.pgl{display:grid;gap:6px;max-height:420px;overflow:auto;margin-top:12px;-webkit-overflow-scrolling:touch}
.pgr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;border:1px solid var(--line);border-radius:14px;padding:6px}.pgr.on{border-color:var(--gold)}
.pgr .pv{display:flex;gap:10px;align-items:center;min-height:44px;border:0;background:none;text-align:left;min-width:0;padding:0 6px}.pgr .pv b{flex:none;min-width:26px}.pgr .pv span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:Amiri,serif;font-size:18px;line-height:2;direction:rtl}
#vPng .rg{grid-template-columns:150px minmax(0,1fr) 62px}#vPng h3{font-size:14px;margin:20px 0 0}#vPng .err{color:var(--err)}
@media(min-width:920px){.pgg{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}.pgx{position:sticky;top:14px}}
@media(max-width:919px){.pgp canvas{border-radius:10px}.pgp.penuh{max-width:360px;margin:0 auto}}
@media(max-width:420px){#vPng .rg{grid-template-columns:112px minmax(0,1fr) 56px}}`;
document.head.appendChild(css);
const V = document.createElement("div"); V.className = "ov"; V.id = "vPng"; V.hidden = true; V.setAttribute("role", "dialog"); V.setAttribute("aria-modal", "true"); V.setAttribute("aria-labelledby", "pgT");
const opt = (a, f) => a.map(x => { const [v, n] = f(x); return '<option value="' + v + '">' + n + "</option>"; }).join("");
V.innerHTML = '<div class="pgw"><div class="pgh"><h2 id="pgT">Unduh PNG transparan</h2><button class="ghost sm" id="pgX" type="button">Tutup</button></div>' +
'<div class="pgg"><section class="panel pgx"><h2>Pratinjau</h2><div class="pgp" id="pgP"><canvas class="dk" id="pgD" role="img" aria-label="Pratinjau di latar gelap"></canvas><canvas class="lt" id="pgL" role="img" aria-label="Pratinjau di latar terang"></canvas></div>' +
'<div class="pgn"><button class="ghost sm" id="pgA" type="button" aria-label="Ayat sebelumnya">&#8249;</button><b id="pgN" aria-live="polite"></b><button class="ghost sm" id="pgB" type="button" aria-label="Ayat berikutnya">&#8250;</button></div>' +
'<p class="note" id="pgI" role="status"></p><div class="act" style="margin-top:12px"><button class="cta" id="pgO" type="button">Unduh PNG</button><button class="ghost" id="pgZ" type="button">Unduh semua ayat (ZIP)</button></div>' +
'<p class="note">Latar gelap dan terang hanya untuk pratinjau. File PNG yang diunduh latarnya transparan.</p></section>' +
'<div style="display:grid;gap:18px"><section class="panel"><h2>Ayat</h2><label for="pgS">Surah</label><select id="pgS"></select><div class="two"><div><label for="pgF">Dari ayat</label><input id="pgF" type="number" min="1" inputmode="numeric"></div><div><label for="pgU">Sampai ayat</label><input id="pgU" type="number" min="1" inputmode="numeric"></div></div><div class="pgl" id="pgR"></div></section>' +
'<section class="panel"><h2>Isi dan tampilan</h2><label class="ckrow" style="margin-top:0"><input type="checkbox" id="pg_onT" style="width:auto;min-height:0;accent-color:var(--gold)"> Tampilkan terjemahan</label><label class="ckrow"><input type="checkbox" id="pg_onL" style="width:auto;min-height:0;accent-color:var(--gold)"> Tampilkan label surah dan ayat</label><label class="ckrow"><input type="checkbox" id="pg_onS" style="width:auto;min-height:0;accent-color:var(--gold)"> <span id="pgW"></span></label>' +
'<label for="pg_tr" style="margin-top:14px">Terjemahan</label><select id="pg_tr">' + opt(TRS.filter(x => x.k !== "tanpa"), x => [x.k, x.n]) + '</select>' +
'<div class="two"><div><label for="pg_fA">Font Arab</label><select id="pg_fA">' + opt(AF, f => [f[0], f[3]]) + '</select></div><div><label for="pg_fT">Font terjemahan</label><select id="pg_fT">' + opt(LF, f => [f, f]) + '</select></div></div>' +
'<h3>Ukuran canvas</h3><div class="chips" id="pgC" style="margin-top:8px"></div><h3>Warna</h3><div id="pgK"></div><h3>Bayangan dan outline</h3><div class="chips" id="pgE" style="margin-top:8px"></div><h3>Ukuran dan jarak</h3><div id="pgG"></div>' +
'<div class="act" style="margin-top:16px"><button class="ghost sm" id="pgQ" type="button">Kembalikan ke awal</button></div></section></div></div></div>';
document.body.appendChild(V);
const q = id => V.querySelector("#" + id);

let ROWS = [], n = 1, ix = 0, seq = 0, busy = false, lastF = null; const buf = document.createElement("canvas");
surahs.forEach(s => q("pgS").add(new Option(s.number + ". " + s.englishName + " (" + s.numberOfAyahs + " ayat)", s.number)));
const info = (t, er) => { q("pgI").textContent = t; q("pgI").classList.toggle("err", !!er); };
const sel = () => ROWS.slice(+q("pgF").value - 1, +q("pgU").value);
function clamp() { const N = surahs[n - 1].numberOfAyahs, c = (v, d) => Math.max(1, Math.min(N, Math.round(+v) || d)); const f = c(q("pgF").value, 1), t = Math.max(f, c(q("pgU").value, N)); q("pgF").value = f; q("pgU").value = t; q("pgF").max = q("pgU").max = N; if (ix < f - 1 || ix > t - 1) ix = f - 1; }
function lock() { const L = sel(), no = busy || !ROWS.length; q("pgO").disabled = q("pgZ").disabled = no; q("pgA").disabled = no || ix <= +q("pgF").value - 1; q("pgB").disabled = no || ix >= +q("pgU").value - 1; ["pgS", "pgF", "pgU"].forEach(i => { q(i).disabled = busy; }); V.querySelectorAll(".pgr .dl,.pgr .pv").forEach(b => { b.disabled = busy; }); q("pgN").textContent = ROWS[ix] ? "Ayat " + ROWS[ix].num : "Memuat..."; q("pgO").textContent = ROWS[ix] ? "Unduh PNG ayat " + ROWS[ix].num : "Unduh PNG"; q("pgZ").textContent = "Unduh semua ayat (ZIP" + (L.length ? ", " + L.length + " file" : "") + ")"; }
function list() {
  const R = q("pgR"); R.textContent = "";
  sel().forEach(r => { const d = document.createElement("div"); d.className = "pgr"; d.dataset.a = r.num; const p = document.createElement("button"); p.type = "button"; p.className = "pv"; p.setAttribute("aria-label", "Pratinjau ayat " + r.num); const b = document.createElement("b"), s = document.createElement("span"); b.textContent = r.num; s.textContent = r.ar; s.lang = "ar"; p.append(b, s); p.onclick = () => { ix = r.num - 1; show(); };
    const u = document.createElement("button"); u.type = "button"; u.className = "ghost sm dl"; u.textContent = "Unduh PNG"; u.setAttribute("aria-label", "Unduh PNG ayat " + r.num); u.onclick = () => { ix = r.num - 1; show(); one(); }; d.append(p, u); R.appendChild(d); });
}
const small = k => k < .995 ? " Teks dikecilkan jadi " + Math.round(k * 100) + "% agar muat." + (k < .6 && O.sz === "blok" ? " Untuk ayat panjang, pilih Layar penuh supaya lebih mudah dibaca." : "") : "";
async function show() {
  const s = ++seq, r = ROWS[ix]; lock(); V.querySelectorAll(".pgr").forEach(d => d.classList.toggle("on", !!r && +d.dataset.a === r.num)); if (!r) return;
  try { await fonts([r]); if (s !== seq || busy) return; const x = render(buf, r);
    ["pgD", "pgL"].forEach(i => { const c = q(i); c.width = buf.width; c.height = buf.height; c.getContext("2d").drawImage(buf, 0, 0); }); q("pgP").className = "pgp " + O.sz; info(buf.width + "x" + buf.height + " piksel." + small(x.k)); }
  catch (e) { if (s === seq) info(e.message, 1); }
}
let ls = 0;
async function load() { const s = ++ls; ROWS = []; lock(); info("Memuat ayat..."); try { const R = await rowsOf(n, O.tr); if (s !== ls) return; ROWS = R; clamp(); list(); show(); } catch (e) { if (s === ls) { q("pgN").textContent = "Gagal"; info(e.message, 1); } } }
function gate() { let t = false; try { t = PRO_ONLY && isTrial(); } catch (e) {} if (t) { info("Unduh PNG transparan khusus member Pro. Pratinjau tetap bisa dicoba.", 1); openPro(); } return t; }
async function one() {
  const r = ROWS[ix]; if (busy || !r || gate()) return; busy = true; lock();
  try { await fonts([r]); const c = document.createElement("canvas"), x = render(c, r); dl(toPng(c), fname(n, r.num)); info("PNG ayat " + r.num + " diunduh." + small(x.k)); toast("PNG transparan ayat " + r.num + " diunduh."); }
  catch (e) { info(e.message, 1); } finally { busy = false; lock(); }
}
async function all() {
  const L = sel(); if (busy || !L.length || gate()) return; busy = true; lock();
  try { info("Menyiapkan font..."); await fonts(L); const z = zipper(), c = document.createElement("canvas"); let sm = 0;
    for (let i = 0; i < L.length; i++) { if (V.hidden) throw new Error("Dibatalkan."); info("Membuat PNG " + (i + 1) + " dari " + L.length + "..."); if (render(c, L[i]).k < .6) sm++; await z.add(fname(n, L[i].num), toPng(c)); await wait(0); }
    dl(z.end(), "ayat-reels-png-" + slug(n) + "-" + L[0].num + "-" + L[L.length - 1].num + ".zip"); info(L.length + " PNG diunduh dalam satu ZIP." + (sm && O.sz === "blok" ? " " + sm + " ayat panjang teksnya jadi kecil. Pilih Layar penuh supaya lebih mudah dibaca." : "")); toast("ZIP berisi " + L.length + " PNG diunduh."); }
  catch (e) { info(e.message, 1); } finally { busy = false; lock(); }
}

/* kontrol */
let rt = 0; const upd = () => { save(); ui(); clearTimeout(rt); rt = setTimeout(show, 40); };
const chip = (box, a, k) => a.forEach(([v, t]) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.v = v; b.textContent = t; b.onclick = () => { if (busy) return; O[k] = v; upd(); }; q(box).appendChild(b); });
chip("pgC", [["blok", "Blok teks 1080x560"], ["penuh", "Layar penuh 1080x1920"]], "sz"); chip("pgE", EFF, "ef");
COL.forEach(([k, t]) => { const d = document.createElement("div"); d.className = "pgc"; const s = document.createElement("span"), p = document.createElement("div"); s.textContent = t; p.className = "pgs";
  PRE.forEach(([c, nm]) => { const b = document.createElement("button"); b.type = "button"; b.style.background = c; b.dataset.c = c; b.title = nm; b.setAttribute("aria-label", t + ": " + nm); b.onclick = () => { if (busy) return; O[k] = c; upd(); }; p.appendChild(b); });
  const i = document.createElement("input"); i.type = "color"; i.id = "pg_" + k; i.setAttribute("aria-label", "Warna lain untuk " + t); i.oninput = () => { if (busy) return; O[k] = i.value; upd(); }; p.appendChild(i); d.append(s, p); q("pgK").appendChild(d); });
RNG.forEach(([k, t, a, b, st]) => { const d = document.createElement("div"); d.className = "rg"; d.innerHTML = '<label for="pg_' + k + '" style="margin:0">' + t + '</label><input type="range" id="pg_' + k + '" min="' + a + '" max="' + b + '" step="' + st + '"><output id="pgo_' + k + '"></output>'; q("pgG").appendChild(d); q("pg_" + k).oninput = e => { if (busy) return; O[k] = +e.target.value; upd(); }; });
["fA", "fT"].forEach(k => { q("pg_" + k).onchange = e => { if (busy) { ui(); return; } O[k] = e.target.value; upd(); }; });
["onT", "onL", "onS"].forEach(k => { q("pg_" + k).onchange = e => { if (busy) { ui(); return; } O[k] = e.target.checked; upd(); }; });
q("pg_tr").onchange = e => { if (busy) { ui(); return; } O.tr = e.target.value; save(); ui(); load(); };
function ui() {
  ["fA", "fT", "tr"].forEach(k => { q("pg_" + k).value = O[k]; }); ["onT", "onL"].forEach(k => { q("pg_" + k).checked = O[k]; });
  const must = O.tr !== "kemenag"; q("pg_onS").checked = O.onT && (must || O.onS); q("pg_onS").disabled = must || !O.onT; q("pgW").textContent = "Tampilkan sumber terjemahan" + (must ? " (wajib untuk terjemahan ini)" : "");
  COL.forEach(([k]) => { q("pg_" + k).value = O[k]; q("pg_" + k).parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.c === O[k].toLowerCase())); });
  RNG.forEach(r => { q("pg_" + r[0]).value = O[r[0]]; q("pgo_" + r[0]).textContent = r[5](O[r[0]]); });
  [["pgC", "sz"], ["pgE", "ef"]].forEach(([b, k]) => [...q(b).children].forEach(c => { const on = c.dataset.v === O[k]; c.classList.toggle("on", on); c.setAttribute("aria-pressed", String(on)); }));
}
q("pgS").onchange = () => { n = +q("pgS").value; q("pgF").value = 1; q("pgU").value = surahs[n - 1].numberOfAyahs; ix = 0; load(); };
["pgF", "pgU"].forEach(i => { q(i).onchange = () => { clamp(); if (ROWS.length) { list(); show(); } }; });
q("pgA").onclick = () => { ix--; show(); }; q("pgB").onclick = () => { ix++; show(); };
q("pgO").onclick = one; q("pgZ").onclick = all;
q("pgQ").onclick = () => { if (busy) return; const t = O.tr; Object.assign(O, DEF); upd(); if (t !== O.tr) load(); };
let ov = "";
function close() { V.hidden = true; document.documentElement.style.overflow = ov; if (lastF) lastF.focus(); }
q("pgX").onclick = close; window.addEventListener("hashchange", () => { if (!V.hidden) close(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !V.hidden && $("#vPay").hidden) close(); });
/* dibuka dengan surah dan ayat yang sedang dipilih di editor */
return () => {
  lastF = document.activeElement; ov = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden"; V.hidden = false; V.scrollTop = 0; ui(); q("pgX").focus(); if (busy) return;
  n = +$("#sur").value || 1; q("pgS").value = n; q("pgF").value = $("#fr").value; q("pgU").value = $("#to").value; ix = 0; clamp(); load();
};
};
