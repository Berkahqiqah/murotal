(() => { "use strict";
/* ---------- pengaturan ---------- */
const SB_URL = "https://amktgzdvkuiachxwrcsi.supabase.co", SB_KEY = "sb_publishable_dzsT6aE7JIY3-C9nR71Ldw_sbhjhnMD";
const COBA = 60, MAKS_TEKS = 3600, MAKS_VIDEO = 900; /* detik: batas coba tanpa Pro, batas subtitle, batas simpan MP4 */
const MODEL = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models/", MF = { id: "id-ms.tzf.gz", ar: "ar.tzf.gz" }, VAD = "silero_vad.onnx.gz";
/* banyak inti hanya bila halaman dikirim dengan header COOP/COEP (lihat _headers) */
const INTI = self.crossOriginIsolated && typeof SharedArrayBuffer === "function" ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
const RELAX = (() => { try { return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,146,2,11])); } catch (e) { return false; } })();
const WASM = f => fetch("/js/kajian/" + f + ".wasm?v=1").then(r => { if (!r.ok) throw Object.assign(new Error("wasm"), { kode: "unduh" }); return r.arrayBuffer(); });
const $ = i => document.getElementById(i), DAY = 864e5;
const jam = t => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };
/* "90", "1:30", "1.30", "1:02:03" -> detik */
const baca = s => { s = s.trim().replace(/[.,]/g, ":"); if (!s) return null; if (!/^\d+(:\d{1,2}){0,2}$/.test(s)) return NaN; return s.split(":").reduce((a, b) => a * 60 + +b, 0); };
const salah = t => { $("er").textContent = t || ""; $("er").hidden = !t; if (t) $("er").scrollIntoView({ block: "nearest" }); };

/* ---------- akun ---------- */
let pro = false, sb = null;
function akun(u) { const a = u && u.app_metadata || {}; pro = a.plan === "pro" && !(a.pro_until && new Date(a.pro_until).getTime() + DAY < Date.now());
  $("ak").textContent = pro ? "Member Pro" : ""; $("pr").innerHTML = pro ? "" : "Menyimpan hasil khusus member Pro. Tanpa Pro, Anda bisa mencoba " + COBA + " detik pertama. " + (u ? '<a href="/checkout">Lihat paket Pro</a>' : '<a href="/">Masuk lewat halaman utama</a>, lalu buka halaman ini lagi.');
  ["xv", "xs", "xt"].forEach(i => $(i).disabled = !pro); }
akun(null);
try { sb = window.supabase && window.supabase.createClient(SB_URL, SB_KEY); if (sb) sb.auth.getSession().then(r => akun(r.data.session && r.data.session.user)).catch(() => {}); } catch (e) {}

/* ---------- file ---------- */
const V = document.createElement("video"); V.playsInline = true; V.preload = "auto";
let F = null, url = "", DUR = 0, VID = false, C = [], A = 0, B = 0, kunci = "", jalan = false, wk = null;
const O = { u: "reels", g: "garis", z: 5.2, p: 74, j: "", n: "", r: "720" };
try { Object.assign(O, JSON.parse(localStorage.getItem("ar-kajian") || "{}")); } catch (e) {}
const simpanO = () => { try { localStorage.setItem("ar-kajian", JSON.stringify(O)); } catch (e) {} };
const simpanC = () => { if (kunci) try { localStorage.setItem("ar-kj", JSON.stringify({ kunci, C, A, B })); } catch (e) {} };

$("dr").onclick = $("gt").onclick = () => $("fi").click();
$("fi").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) buka(f); };
addEventListener("dragover", e => { e.preventDefault(); $("dr").classList.add("o"); });
addEventListener("dragleave", () => $("dr").classList.remove("o"));
addEventListener("drop", e => { e.preventDefault(); $("dr").classList.remove("o"); const f = e.dataTransfer.files[0]; if (f && !jalan) buka(f); });

async function buka(f) {
  salah(""); V.pause();
  const u = URL.createObjectURL(f);
  const ok = await new Promise(r => { V.onloadeddata = () => r(true); V.onerror = () => r(false); V.src = u; V.load(); setTimeout(() => r(V.readyState > 0), 15000); });
  if (!ok || !isFinite(V.duration)) { URL.revokeObjectURL(u); salah("File ini tidak bisa dibuka di browser. Coba MP4 atau MP3."); return; }
  if (url) URL.revokeObjectURL(url); url = u; F = f; DUR = V.duration; VID = V.videoWidth > 0; C = []; A = 0; B = DUR; kunci = f.name + "|" + f.size;
  $("dr").hidden = true; $("ed").hidden = false; $("fn").textContent = f.name + " (" + jam(DUR) + ")"; $("ma").value = $("mb").value = ""; $("sk").max = DUR;
  $("oU").hidden = $("oU").previousElementSibling.hidden = !VID;
  try { const d = JSON.parse(localStorage.getItem("ar-kj") || "null"); if (d && d.kunci === kunci && d.C.length) { C = d.C; A = d.A; B = d.B; if (A) $("ma").value = jam(A); if (B < DUR) $("mb").value = jam(B); } } catch (e) {}
  daftar(); gambar();
}

/* ---------- suara jadi teks ---------- */
async function ambilModel(nama, maju) {
  let c = null; try { c = await caches.open("ar-kajian-1"); const h = await c.match(MODEL + nama); if (h) return buka2(await h.arrayBuffer()); } catch (e) {}
  const r = await fetch(MODEL + nama); if (!r.ok) throw Object.assign(new Error("unduh " + r.status), { kode: "unduh" });
  const tot = +r.headers.get("content-length") || 31e6, rd = r.body.getReader(), P = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; P.push(value); n += value.length; maju && maju(Math.min(1, n / tot)); }
  const b = new Blob(P); if (c) try { await c.put(MODEL + nama, new Response(b)); } catch (e) {}
  return buka2(await b.arrayBuffer());
}
/* file model dikemas gzip */
const buka2 = b => { const u = new Uint8Array(b, 0, 2); return u[0] === 31 && u[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b; };
const PESAN = { bisu: "File ini tidak ada suaranya.", format: "Format suara file ini belum didukung browser Anda. Coba MP4 atau MP3, atau buka di Chrome.", unduh: "Gagal mengunduh data bahasa. Periksa internet, lalu coba lagi.", mesin: "Mesin subtitle gagal dijalankan. Muat ulang halaman, lalu coba lagi.", lain: "Subtitle gagal dibuat. Coba potongan yang lebih pendek, atau buka di Chrome." };

$("go").onclick = async () => {
  salah(""); const a = baca($("ma").value), b = baca($("mb").value);
  if (Number.isNaN(a) || Number.isNaN(b)) return salah("Tulis waktu seperti 1:30 (1 menit 30 detik).");
  let p = a || 0, q = Math.min(DUR, b == null ? DUR : b);
  if (q - p < 1) return salah("Waktu \"Sampai\" harus lebih besar dari \"Mulai dari\".");
  if (q - p > MAKS_TEKS) return salah("Maksimal 60 menit sekali proses. Isi \"Mulai dari\" dan \"Sampai\".");
  if (!pro && q - p > COBA) q = p + COBA;
  if (C.length && !confirm("Subtitle yang ada akan diganti. Lanjut?")) return;
  V.pause(); jalan = true; $("go").disabled = $("gt").disabled = true; $("pg").hidden = false; $("pi").style.width = "0";
  const la = $("la").value, K = [], lama = [C, A, B]; let kunciLayar = null, batal = false;
  try { kunciLayar = await navigator.wakeLock.request("screen"); } catch (e) {}
  try {
    await new Promise(async (ya, no) => {
      $("st").onclick = () => { batal = true; if (wk) wk.terminate(); ya(); };
      try {
        $("pt").textContent = "Mengunduh data bahasa (31 MB, hanya sekali)...";
        const [model, vad, wasm, mt] = await Promise.all([ambilModel(MF[la], x => { if (!batal) $("pi").style.width = x * 100 + "%"; }), ambilModel(VAD), WASM("tinyasr"), INTI > 1 ? WASM(RELAX ? "tinyasr-mt-relaxed" : "tinyasr-mt").catch(() => null) : null]);
        if (batal) return;
        $("pt").textContent = "Menyiapkan suara..."; $("pi").style.width = "0";
        const m = { model, vad, wasm, mt, inti: INTI, lang: la, a: p, b: q }; let pcm = null;
        if (typeof AudioDecoder === "undefined") { /* Safari lama: suara dibuka sekaligus */
          if (F.size > 3e8) throw Object.assign(new Error("besar"), { kode: "format" });
          let ab; try { ab = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await F.arrayBuffer()); } catch (e) { throw Object.assign(new Error("decode"), { kode: "format" }); }
          const s = Math.floor(p * 16000), n = Math.floor(q * 16000), ch = ab.numberOfChannels; pcm = ab.getChannelData(0).slice(s, n); if (ch > 1) { const r = ab.getChannelData(1); for (let i = 0; i < pcm.length; i++) pcm[i] = (pcm[i] + r[s + i]) / 2; }
          m.pcm = pcm; m.t0 = p;
        } else m.file = F;
        const t0 = performance.now(); let ak = "";
        wk = new Worker("/js/kajian/worker.js?v=1", { type: "module" });
        wk.onerror = () => no(Object.assign(new Error("worker"), { kode: "mesin" }));
        wk.onmessage = e => { const d = e.data;
          if (d.kata) { K.push(...d.kata); ak = d.kata.map(w => w.text).join(" ").slice(-90); }
          else if (d.maju != null) { $("pi").style.width = d.maju * 100 + "%"; const s = (performance.now() - t0) / 1000, r = d.maju > .05 ? s / d.maju - s : 0; $("pt").textContent = "Mendengarkan " + Math.round(d.maju * 100) + "%" + (r > 3 ? ", sisa sekitar " + jam(r) : "") + (ak ? ". " + ak : ""); }
          else if (d.selesai) ya(); else if (d.gagal) no(Object.assign(new Error(d.pesan), { kode: d.gagal })); };
        wk.postMessage(m, [model, vad, wasm].concat(mt ? [mt] : [], pcm ? [pcm.buffer] : []));
      } catch (e) { no(e); }
    });
    if (batal) { [C, A, B] = lama; }
    else { C = potong(K); A = p; B = q; if (!C.length) salah("Tidak ada ucapan yang terdengar di bagian ini."); else simpanC(); }
  } catch (e) { console.warn("kajian", e); salah(PESAN[e.kode] || (e instanceof TypeError ? PESAN.unduh : PESAN.lain)); }
  if (wk) wk.terminate(); wk = null; jalan = false; if (kunciLayar) kunciLayar.release().catch(() => {});
  $("go").disabled = $("gt").disabled = false; $("pg").hidden = true; V.currentTime = A; daftar(); gambar();
};

/* kata -> baris subtitle: putus di akhir kalimat, jeda, atau saat baris sudah penuh */
function potong(K) {
  const R = []; let c = null; const n = s => s.length;
  K.forEach((w, i) => { const s = Math.max(0, w.start - .05), pj = c && c.t.length + 1 + n(w.text), jd = c && s - c.w[c.w.length - 1][2];
    if (c && (pj > 62 || s - c.a > 5.5 || jd > .9 || /[.?!؟۔…]["”')]*$/.test(c.t) && c.w.length > 1 || /[,،;:]$/.test(c.t) && c.t.length > 34)) c = null;
    if (!c) { c = { a: s, b: 0, t: "", w: [] }; R.push(c); }
    c.w.push([w.text, s, Math.max(w.end, s + .05)]); c.t += (c.t ? " " : "") + w.text; });
  /* satu kata tercecer digabung ke baris sebelumnya */
  for (let i = R.length - 1; i > 0; i--) { const p = R[i - 1], q = R[i]; if (q.w.length === 1 && q.a - p.w[p.w.length - 1][2] < .7 && p.t.length + q.t.length < 76) { p.w.push(...q.w); p.t += " " + q.t; R.splice(i, 1); } }
  R.forEach((c, i) => { const e = c.w[c.w.length - 1][2] + .5, nx = R[i + 1] ? R[i + 1].a : Infinity; c.b = nx - e < .35 ? nx : e; });
  return R;
}
/* teks diubah: waktu kata dipertahankan bila jumlah katanya sama, selain itu dibagi menurut panjang kata */
function ubah(c, t) { t = t.replace(/\s+/g, " ").trim(); const k = t ? t.split(" ") : [];
  if (k.length === c.w.length) k.forEach((x, i) => c.w[i][0] = x);
  else { const s = k.reduce((a, x) => a + x.length + 1, 0), d = c.b - c.a; let p = c.a; c.w = k.map(x => { const q = p + d * (x.length + 1) / s, r = [x, p, q]; p = q; return r; }); }
  c.t = t; }

/* ---------- daftar teks ---------- */
const tinggi = e => { e.style.height = "auto"; e.style.height = e.scrollHeight + 2 + "px"; };
function daftar() {
  const ada = C.length > 0; ["s2", "s3", "s4"].forEach(i => $(i).hidden = !ada); const L = $("li"); L.textContent = ""; if (!ada) return;
  const fr = document.createDocumentFragment();
  C.forEach((c, i) => { const q = document.createElement("div"); q.className = "q";
    const t = document.createElement("button"); t.type = "button"; t.textContent = jam(c.a); t.title = "Putar dari sini"; t.onclick = () => { V.currentTime = c.a + .01; V.play(); };
    const x = document.createElement("textarea"); x.rows = 1; x.value = c.t; x.dir = "auto"; x.setAttribute("aria-label", "Subtitle " + jam(c.a)); x.oninput = () => { ubah(c, x.value); tinggi(x); simpanC(); gambar(); }; x.onfocus = () => { if (V.paused) V.currentTime = c.a + .01; };
    x.onkeydown = e => { if (e.key !== "Enter") return; e.preventDefault(); belah(i, x.value.slice(0, x.selectionStart).trim(), x.value.slice(x.selectionStart).trim()); };
    const d = document.createElement("div"), tb = (s, n, f) => { const b = document.createElement("button"); b.type = "button"; b.textContent = s; b.title = n; b.setAttribute("aria-label", n); b.onclick = f; d.append(b); };
    if (i) tb("↑", "Gabung ke baris atas", () => { const p = C[i - 1]; p.w.push(...c.w); p.t = (p.t + " " + c.t).trim(); p.b = c.b; C.splice(i, 1); rapikan(); });
    tb("×", "Hapus baris", () => { C.splice(i, 1); rapikan(); });
    q.append(t, x, d); fr.append(q); });
  L.append(fr); requestAnimationFrame(() => L.querySelectorAll("textarea").forEach(tinggi));
}
const rapikan = () => { const y = $("li").scrollTop; simpanC(); daftar(); $("li").scrollTop = y; gambar(); };
function belah(i, a, b) { if (!a || !b) return; const c = C[i], n = a.split(/\s+/).length; ubah(c, a + " " + b); const w = c.w.splice(n), e = c.b; c.t = a; c.b = w[0][1]; C.splice(i + 1, 0, { a: w[0][1], b: e, t: b, w }); rapikan(); }
$("cb").onclick = () => { const a = $("ca").value, b = $("cg").value; if (!a.trim()) return; let n = 0; const r = new RegExp(a.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  C.forEach(c => { const t = c.t.replace(r, () => { n++; return b.trim(); }); if (t !== c.t) ubah(c, t); }); C = C.filter(c => c.t); rapikan(); $("cn").textContent = n ? n + " kata diganti." : "Kata itu tidak ditemukan."; };

/* ---------- gambar: fungsi yang sama untuk pratinjau dan hasil ---------- */
const arab = s => /[\u0600-\u06ff]/.test(s), cari = t => { let a = 0, b = C.length - 1; while (a <= b) { const m = a + b >> 1; if (t < C[m].a) b = m - 1; else if (t >= C[m].b) a = m + 1; else return C[m]; } return null; };
function ukuran(r) { const k = r === "1080" ? 1080 : 720; if (!VID || O.u !== "asli") return [k, k * 16 / 9]; const s = Math.min(1, k / Math.min(V.videoWidth, V.videoHeight)); return [V.videoWidth * s, V.videoHeight * s].map(x => Math.round(x / 2) * 2); }
const kecil = document.createElement("canvas");
function baris(x, kata, font, maks) { x.font = font; const sp = x.measureText(" ").width, R = []; let r = null; for (const k of kata) { const w = x.measureText(k[0]).width; if (!r || r.l + sp + w > maks) { r = { l: w, k: [[k, w]] }; R.push(r); } else { r.l += sp + w; r.k.push([k, w]); } } R.sp = sp; return R; }
function tulis(x, W, H, kata, sz, cy, g, t, tebal) {
  const ar = arab(kata.map(k => k[0]).join("")), font = (ar ? 700 : tebal || 700) + " " + (ar ? sz * 1.15 : sz) + 'px Poppins,"Noto Naskh Arabic",sans-serif', R = baris(x, kata, font, W * .86), lh = sz * (ar ? 1.75 : 1.34), th = lh * R.length; let y = cy - th / 2 + lh / 2;
  x.textBaseline = "middle"; x.textAlign = "left"; x.lineJoin = "round"; x.direction = ar ? "rtl" : "ltr"; if (ar) x.textAlign = "right";
  if (g === "kotak") { const m = Math.max(...R.map(r => r.l)) + sz * 1.1; x.fillStyle = "rgba(6,9,22,.78)"; x.beginPath(); x.roundRect((W - m) / 2, cy - th / 2 - sz * .35, m, th + sz * .7, sz * .4); x.fill(); }
  for (const r of R) { let p = ar ? (W + r.l) / 2 : (W - r.l) / 2; for (const [k, w] of r.k) { const nyala = g === "sorot" && t >= k[1] && t < k[2];
      if (g !== "kotak") { x.strokeStyle = "rgba(0,0,0,.9)"; x.lineWidth = sz * .2; x.strokeText(k[0], p, y); } x.fillStyle = nyala ? "#ffd24a" : "#fff"; x.fillText(k[0], p, y); p += (ar ? -1 : 1) * (w + R.sp); } y += lh; }
}
function lukis(x, W, H, D, sw, sh, t) {
  x.fillStyle = "#080c1d"; x.fillRect(0, 0, W, H);
  if (D) { const pas = O.u === "pas", s = (pas ? Math.min : Math.max)(W / sw, H / sh);
    if (pas && Math.abs(W / sw - H / sh) > .01) { kecil.width = 36; kecil.height = 64; const k = kecil.getContext("2d"), q = Math.max(36 / sw, 64 / sh); D(k, (36 - sw * q) / 2, (64 - sh * q) / 2, sw * q, sh * q); x.imageSmoothingQuality = "high"; x.drawImage(kecil, 0, 0, W, H); x.fillStyle = "rgba(6,9,22,.5)"; x.fillRect(0, 0, W, H); }
    D(x, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s); }
  else { const g = x.createRadialGradient(W / 2, H * .3, 0, W / 2, H * .4, H * .7); g.addColorStop(0, "#2d2f78"); g.addColorStop(1, "#080c1d"); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  const m = Math.min(W, H * 9 / 16 * 1.25), pj = s => s.trim().split(/\s+/).map(k => [k, 0, 0]);
  if (O.j.trim()) tulis(x, W, H, pj(O.j), m * .054, H * (D ? .12 : .3), "garis", 0); if (O.n.trim()) tulis(x, W, H, pj(O.n), m * .034, H * (D ? .12 : .3) + m * (O.j.trim().length > 26 ? .11 : .07), "garis", 0, 500);
  const c = cari(t); if (c && c.w.length) { const q = c.w.map((k, i) => [k[0], k[1], c.w[i + 1] ? c.w[i + 1][1] : c.b]); tulis(x, W, H, q, m * O.z / 100, H * O.p / 100, O.g, t); }
}
function gambar() { if (!F) return; const [W, H] = ukuran("720"), cv = $("cv"); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  lukis(cv.getContext("2d"), W, H, VID ? (x, a, b, c, d) => x.drawImage(V, a, b, c, d) : null, V.videoWidth, V.videoHeight, V.currentTime);
  if (document.activeElement !== $("sk")) $("sk").value = V.currentTime; $("tm").textContent = jam(V.currentTime) + " / " + jam(DUR); $("pb").textContent = V.paused ? "Putar" : "Jeda";
  const c = cari(V.currentTime), i = c ? C.indexOf(c) : -1, L = $("li").children; if (i !== gambar.i) { if (L[gambar.i]) L[gambar.i].classList.remove("on"); if (L[i]) { L[i].classList.add("on"); if (!V.paused && $("li").scrollHeight > $("li").clientHeight + 4) $("li").scrollTop = L[i].offsetTop - $("li").offsetTop - 120; } gambar.i = i; } }
const putar = () => { if (V.paused) return; gambar(); requestAnimationFrame(putar); };
V.onplay = putar; V.onpause = V.onseeked = gambar;
$("pb").onclick = () => { if (V.paused) V.play(); else V.pause(); }; $("sk").oninput = () => { V.currentTime = +$("sk").value; };
const pilih = (id, k, L) => { L.forEach(([v, n]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = n; const s = () => { b.classList.toggle("on", O[k] === v); b.setAttribute("aria-pressed", O[k] === v); }; s(); b.onclick = () => { O[k] = v; simpanO(); [...$(id).children].forEach(x => x.cek()); gambar(); }; b.cek = s; $(id).append(b); }); };
pilih("oU", "u", [["reels", "Reels penuh"], ["pas", "Reels, video utuh"], ["asli", "Ukuran asli"]]); pilih("oG", "g", [["garis", "Putih bergaris"], ["kotak", "Kotak gelap"], ["sorot", "Sorot per kata"]]); pilih("oR", "r", [["720", "720p (cepat)"], ["1080", "1080p"]]);
[["oZ", "z", 1], ["oP", "p", 1], ["oJ", "j"], ["oN", "n"]].forEach(([i, k, n]) => { $(i).value = O[k]; $(i).oninput = () => { O[k] = n ? +$(i).value : $(i).value; simpanO(); gambar(); }; });
if (document.fonts) Promise.all(['700 20px Poppins', '500 20px Poppins', '700 20px "Noto Naskh Arabic"'].map(f => document.fonts.load(f, f.includes("Naskh") ? "بسم" : "A"))).then(gambar, () => {});

/* ---------- simpan ---------- */
const unduh = (b, n) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = F.name.replace(/\.[^.]+$/, "") + n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
/* waktu di SRT dihitung dari awal file asli, supaya pas dipasang ke rekaman aslinya */
const srt = () => { const f = t => { const m = Math.round(t * 1000); return [m / 36e5, m / 6e4 % 60, m / 1e3 % 60].map(x => String(Math.floor(x)).padStart(2, "0")).join(":") + "," + String(m % 1000).padStart(3, "0"); }; return C.map((c, i) => (i + 1) + "\r\n" + f(c.a) + " --> " + f(c.b) + "\r\n" + c.t + "\r\n").join("\r\n"); };
$("xs").onclick = () => pro && unduh(new Blob(["\ufeff" + srt()], { type: "application/x-subrip" }), ".srt");
$("xt").onclick = () => pro && unduh(new Blob([C.map(c => c.t).join(" ")], { type: "text/plain;charset=utf-8" }), ".txt");

/* jeda singkat agar layar tidak macet; setTimeout diperlambat browser saat tab di belakang */
const napas = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
async function video(maju, ctl) {
  const M = await import("/js/kajian/mediabunny.min.mjs"), [W, H] = ukuran(O.r), cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d");
  const input = new M.Input({ source: new M.BlobSource(F), formats: M.ALL_FORMATS }), output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: "in-memory" }), target: new M.BufferTarget() }), bit = O.r === "1080" ? 6e6 : 3.5e6;
  if (VID) {
    const cn = await M.Conversion.init({ input, output, tracks: "primary", trim: { start: A, end: B }, video: { codec: "avc", bitrate: bit, forceTranscode: true, processedWidth: W, processedHeight: H, process: s => { lukis(x, W, H, (k, a, b, c, d) => s.draw(k, a, b, c, d), s.displayWidth, s.displayHeight, s.timestamp + A); return cv; } } });
    if (!cn.isValid || cn.discardedTracks.some(d => d.track.type === "audio")) throw new Error("trek tidak didukung: " + cn.discardedTracks.map(d => d.reason).join());
    cn.onProgress = maju; ctl.batal = () => cn.cancel(); await cn.execute();
  } else {
    const tr = await input.getPrimaryAudioTrack(), cd = await M.getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 2, sampleRate: 48000 }); if (!tr || !cd) throw new Error("suara tidak didukung");
    const vs = new M.CanvasSource(cv, { codec: "avc", bitrate: 1.5e6 }), as = new M.AudioSampleSource({ codec: cd, bitrate: 128e3, transform: { numberOfChannels: 2, sampleRate: 48000 } }), FPS = 24, n = Math.ceil((B - A) * FPS); output.addVideoTrack(vs, { frameRate: FPS }); output.addAudioTrack(as); await output.start(); let stop = false; ctl.batal = () => { stop = true; };
    const suara = (async () => { for await (const s of new M.AudioSampleSink(tr).samples(A, B)) { if (stop) break; s.setTimestamp(Math.max(0, s.timestamp - A)); await as.add(s); s.close(); } as.close(); })();
    for (let i = 0; i < n && !stop; i++) { lukis(x, W, H, null, 0, 0, A + i / FPS); await vs.add(i / FPS, 1 / FPS); if (i % 12 === 0) { maju(i / n); await napas(); } }
    vs.close(); await suara; if (stop) { await output.cancel(); return null; } await output.finalize();
  }
  return output.target.buffer && new Blob([output.target.buffer], { type: "video/mp4" });
}
$("xv").onclick = async () => {
  if (!pro || jalan) return; salah(""); if (B - A > MAKS_VIDEO) return salah("Video MP4 maksimal 15 menit. Buat subtitle untuk potongan yang lebih pendek, atau simpan file SRT.");
  if (typeof VideoEncoder === "undefined") return salah("Browser ini belum bisa menyimpan video. Buka halaman ini di Chrome, atau simpan file SRT.");
  V.pause(); jalan = true; const t0 = performance.now(), ctl = { stop: false }; let wl = null; ["xv", "go", "gt"].forEach(i => $(i).disabled = true); $("xg").hidden = false; $("xi").style.width = "0"; $("xp").textContent = "Menyiapkan video...";
  $("xb").onclick = () => { ctl.stop = true; if (ctl.batal) ctl.batal(); };
  try { wl = await navigator.wakeLock.request("screen"); } catch (e) {}
  try { const b = await video(p => { $("xi").style.width = p * 100 + "%"; const s = (performance.now() - t0) / 1000, r = p > .05 ? s / p - s : 0; $("xp").textContent = "Membuat video " + Math.round(p * 100) + "%" + (r > 3 ? ", sisa sekitar " + jam(r) : ""); }, ctl); if (b && !ctl.stop) unduh(b, " - subtitle.mp4"); }
  catch (e) { if (!ctl.stop) { console.warn("kajian mp4", e); salah("Video gagal dibuat. Coba 720p atau potongan lebih pendek, atau simpan file SRT."); } }
  if (wl) wl.release().catch(() => {}); jalan = false; $("xg").hidden = true; ["xv", "go", "gt"].forEach(i => $(i).disabled = false);
};
addEventListener("beforeunload", e => { if (jalan) e.preventDefault(); });
})();
