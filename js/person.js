/* Ayat Reels: tokoh tanpa wajah (stickman, ikhwan, akhwat, anak) dengan beberapa pose.
   ARP() mengembalikan { draw, group, TYPES, POSES }. Murni menggambar dari t, jadi aman dipakai di Web Worker.
   draw(c, x, y, s, o, t, a): (x, y) = titik tanah di antara kaki, s = tinggi tokoh saat berdiri (px).
   o = { type: "ikhwan"|"akhwat"|"anak"|"anakp"|"stick", style: "siluet"|"flat", pose, flip, seed } */
function ARP() {
  "use strict";
  const PI = Math.PI, cl = (x, a, b) => (x < a ? a : x > b ? b : x), E = (x) => { x = cl(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
  const sn = Math.sin, cs = Math.cos;
  // sudut: 0 = lurus ke bawah, positif = ke depan (arah hadap). Tubuh: 0 = tegak, positif = condong ke depan.
  const POSES = {
    sholat: { hip: 0.5, sp: 0.02, hd: 0.12, ln: [0.02, 0], lf: [-0.02, 0], an: [0.35, 2.93], af: [0.3, 2.9], fk: 0.55 },
    berdoa: { hip: 0.11, sp: 0.05, hd: 0.3, ln: [1.3, -1.57], lf: [1.25, -1.57], an: [0.5, 2.25], af: [0.45, 2.3], sit: 1 },
    mengaji: { hip: 0.11, sp: 0.14, hd: 0.45, ln: [1.3, -1.57], lf: [1.25, -1.57], an: [0.35, 1.75], af: [0.3, 1.8], sit: 1, book: 1 },
    merenung: { hip: 0.05, sp: 0.38, hd: 0.55, ln: [2.35, 0.12], lf: [2.25, 0.18], an: [0.55, 1.45], af: [0.5, 1.5], sit: 1 },
    jalan: { hip: 0.5, sp: 0.06, hd: 0.05, ln: [0, 0], lf: [0, 0], an: [0, 0.2], af: [0, 0.2] },
  };
  const TYPES = ["stick", "ikhwan", "akhwat", "anak", "anakp"];
  const L = { T: 0.3, th: 0.25, sh: 0.25, ua: 0.165, fa: 0.16, hr: 0.068 };

  function pose(o, t, a) {
    const p = Object.assign({}, POSES[o.pose] || POSES.sholat);
    p.ln = p.ln.slice(); p.lf = p.lf.slice(); p.an = p.an.slice(); p.af = p.af.slice();
    const br = sn(t * 1.6 + (o.seed || 0)) * 0.5 + 0.5; // napas
    const at = a ? a.at : 99, bt = at < 1.6 ? sn((PI * at) / 1.6) : 0;
    if (o.pose === "jalan") {
      const ph = t * 4.2 + (o.seed || 0);
      p.ln = [0.42 * sn(ph), 0]; p.lf = [-0.42 * sn(ph), 0];
      p.ln[1] = p.ln[0] - 0.75 * Math.max(0, -cs(ph)); p.lf[1] = p.lf[0] - 0.75 * Math.max(0, cs(ph));
      p.an = [-0.38 * sn(ph), -0.38 * sn(ph) + 0.35]; p.af = [0.38 * sn(ph), 0.38 * sn(ph) + 0.35];
      p.hip = 0.5 - 0.012 * Math.abs(cs(ph));
    } else if (o.pose === "berdoa") {
      p.an[0] += 0.05 * br + 0.12 * bt; p.af[0] += 0.05 * br + 0.12 * bt; p.hd -= 0.12 * bt;
    } else if (o.pose === "merenung") {
      p.hd -= 0.45 * bt; p.sp -= 0.1 * bt;
    } else if (o.pose === "mengaji") {
      p.hd += 0.03 * br;
    } else { p.sp += 0.01 * br; }
    p.bt = bt; p.at = at;
    return p;
  }
  function kin(p, s) {
    const H = [0, -p.hip * s], dT = [sn(p.sp), -cs(p.sp)];
    const N = [H[0] + dT[0] * L.T * s, H[1] + dT[1] * L.T * s], Sh = [H[0] + dT[0] * (L.T - 0.035) * s, H[1] + dT[1] * (L.T - 0.035) * s];
    const ha = p.sp + p.hd, hc = [N[0] + sn(ha) * L.hr * 1.15 * s, N[1] - cs(ha) * L.hr * 1.15 * s];
    const limb = (o, a1, a2, l1, l2) => { const k = [o[0] + sn(a1) * l1 * s, o[1] + cs(a1) * l1 * s]; return [o, k, [k[0] + sn(a2) * l2 * s, k[1] + cs(a2) * l2 * s]]; };
    return { H, N, Sh, hc, ha, dT, ln: limb(H, p.ln[0], p.ln[1], L.th, L.sh), lf: limb(H, p.lf[0], p.lf[1], L.th, L.sh), an: limb(Sh, p.an[0], p.an[1], L.ua, L.fa * (p.fk || 1)), af: limb(Sh, p.af[0], p.af[1], L.ua, L.fa * (p.fk || 1)) };
  }
  function cap(c, pts, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.lineJoin = "round"; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
  function dot(c, p, r, col) { c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); }
  function foot(c, l, s, col) { const a = l[1], b = l[2]; if (cs(Math.atan2(b[0] - a[0], b[1] - a[1])) < 0.55) return; c.fillStyle = col; c.beginPath(); c.ellipse(b[0] + 0.022 * s, b[1] - 0.008 * s, 0.042 * s, 0.017 * s, 0, 0, 7); c.fill(); }
  function poly(c, pts, col) { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); }
  const KH = ["#4f5d80", "#7a5468", "#4d6b5b", "#3a3c55", "#8a6a4a"], KD = ["#38435f", "#5a3c4d", "#36503f", "#262838", "#6a4f36"];
  function palette(o) {
    const sd = o.seed || 0, kh = KH[sd % KH.length];
    if (o.style === "siluet") { const d = o.dark || "#0a0d18"; return { sil: 1, skin: d, robe: d, robeB: d, far: d, cap: d, kh: d, dress: d, foot: d, book: o.bookc || "#f3e6c4", page: "#fff6dc" }; }
    const ik = o.type === "ikhwan" || o.type === "anak";
    return { skin: o.skin || "#e3b48c", robe: ik ? ["#f2eee4", "#e9e2d0", "#d9e3e6"][sd % 3] : KD[sd % KD.length], robeB: ik ? "#cfc7b4" : "#1f2230", far: ik ? "#d8d0bd" : KD[(sd + 1) % KD.length], cap: "#1e2330", kh, dress: KD[sd % KD.length], foot: "#3a2c22", book: "#2f5a46", page: "#fbf3df" };
  }
  function book(c, k, s, p, pal) {
    const hp = [(k.an[2][0] + k.af[2][0]) / 2, (k.an[2][1] + k.af[2][1]) / 2 - 0.01 * s], bw = 0.085 * s, bh = 0.06 * s;
    c.save(); c.translate(hp[0] + 0.02 * s, hp[1]); c.rotate(-0.35);
    poly(c, [[-bw, -bh * 0.1], [0, 0.04 * bh], [bw, -bh * 0.1], [bw, bh * 0.9], [0, bh], [-bw, bh * 0.9]], pal.book);
    poly(c, [[-bw * 0.92, -bh * 0.05], [0, 0.08 * bh], [0, bh * 0.88], [-bw * 0.92, bh * 0.8]], pal.page);
    poly(c, [[bw * 0.92, -bh * 0.05], [0, 0.08 * bh], [0, bh * 0.88], [bw * 0.92, bh * 0.8]], pal.page);
    if (p.at < 0.7) { const q = E(p.at / 0.7), x = bw * 0.92 * cs(q * PI); poly(c, [[x, -bh * 0.05 - sn(q * PI) * bh * 0.25], [0, 0.08 * bh], [0, bh * 0.88], [x, bh * 0.8 - sn(q * PI) * bh * 0.25]], "#efe4c6"); }
    c.restore();
  }
  function drawOne(c, x, y, s, o, t, a) {
    const p = pose(o, t, a), k = kin(p, s), pal = palette(o), ty = o.type || "ikhwan";
    c.save(); c.translate(x, y); if (o.flip) c.scale(-1, 1);
    if (ty === "stick") {
      const col = o.color || "#f4efe2", w = 0.032 * s;
      c.globalAlpha *= 0.55; cap(c, k.lf, w, col); cap(c, k.af, w, col); c.globalAlpha /= 0.55;
      cap(c, [k.H, k.N], w, col); cap(c, k.ln, w, col); cap(c, k.an, w, col);
      c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(k.hc[0], k.hc[1], L.hr * s, 0, 7); c.stroke();
      if (p.book) book(c, k, s, p, { book: "#c9a45a", page: "#fff6dc" });
      c.restore(); return;
    }
    const fem = ty === "akhwat" || ty === "anakp", lw = 0.064 * s, aw = 0.05 * s, rw = fem ? 0.1 * s : 0.088 * s;
    // anggota belakang
    cap(c, k.af.slice(0, 2), aw, pal.far); cap(c, k.af.slice(1), aw * 0.92, pal.far); dot(c, k.af[2], aw * 0.55, pal.sil ? pal.skin : pal.skin);
    cap(c, k.lf, rw, pal.sil ? pal.robe : pal.far); foot(c, k.lf, s, pal.foot);
    // badan dan rok gamis
    const pr = [-k.dT[1], k.dT[0]], tw = 0.07 * s, hw = 0.066 * s;
    poly(c, [[k.H[0] - pr[0] * hw, k.H[1] - pr[1] * hw], [k.H[0] + pr[0] * hw, k.H[1] + pr[1] * hw], [k.Sh[0] + pr[0] * tw, k.Sh[1] + pr[1] * tw], [k.N[0], k.N[1]], [k.Sh[0] - pr[0] * tw, k.Sh[1] - pr[1] * tw]], fem ? pal.dress : pal.robe);
    dot(c, k.Sh, tw, fem ? pal.dress : pal.robe); dot(c, k.H, hw * 1.05, fem ? pal.dress : pal.robe);
    if (!p.sit) {
      const ax = Math.min(k.ln[2][0], k.lf[2][0]), bx = Math.max(k.ln[2][0], k.lf[2][0]), fy = Math.max(k.ln[2][1], k.lf[2][1]) - 0.035 * s, fl = fem ? 0.07 * s : 0.045 * s;
      poly(c, [[k.H[0] - hw, k.H[1]], [k.H[0] + hw, k.H[1]], [bx + fl, fy], [ax - fl, fy]], fem ? pal.dress : pal.robe);
    }
    cap(c, k.ln, rw, fem ? pal.dress : pal.robe); foot(c, k.ln, s, pal.foot);
    if (!p.sit) foot(c, k.lf, s, pal.foot);
    // kepala
    dot(c, k.hc, L.hr * s, pal.skin);
    if (fem) {
      const hr = L.hr * s, ha = k.ha, fw = [sn(ha + PI / 2), -cs(ha + PI / 2)], up = [sn(ha), -cs(ha)];
      const C = [k.hc[0] - fw[0] * hr * 0.18 + up[0] * hr * 0.05, k.hc[1] - fw[1] * hr * 0.18 + up[1] * hr * 0.05];
      const chest = [k.N[0] - k.dT[0] * 0.13 * s, k.N[1] - k.dT[1] * 0.13 * s];
      poly(c, [[C[0] - fw[0] * hr * 1.25, C[1] - fw[1] * hr * 1.25], [k.Sh[0] - pr[0] * 0.095 * s - k.dT[0] * 0.09 * s, k.Sh[1] - pr[1] * 0.095 * s - k.dT[1] * 0.09 * s], [chest[0] + pr[0] * 0.085 * s, chest[1] + pr[1] * 0.085 * s], [C[0] + fw[0] * hr * 0.9 - up[0] * hr * 0.6, C[1] + fw[1] * hr * 0.9 - up[1] * hr * 0.6]], pal.kh);
      dot(c, C, hr * 1.28, pal.kh);
      if (!pal.sil) { c.fillStyle = pal.skin; c.beginPath(); c.ellipse(k.hc[0] + fw[0] * hr * 0.42, k.hc[1] + fw[1] * hr * 0.42, hr * 0.56, hr * 0.8, ha, 0, 7); c.fill(); }
    } else {
      const hr = L.hr * s, ha = k.ha, up = [sn(ha), -cs(ha)], fw = [sn(ha + PI / 2), -cs(ha + PI / 2)], cp = [k.hc[0] + up[0] * hr * 0.62, k.hc[1] + up[1] * hr * 0.62];
      c.save(); c.translate(cp[0], cp[1]); c.rotate(ha); c.fillStyle = pal.cap; c.beginPath(); c.roundRect ? c.roundRect(-hr * 0.98, -hr * 0.42, hr * 1.96, hr * 0.62, hr * 0.18) : c.rect(-hr * 0.98, -hr * 0.42, hr * 1.96, hr * 0.62); c.fill(); c.restore();
      if (!pal.sil) { c.fillStyle = "rgba(0,0,0,.08)"; c.beginPath(); c.arc(k.hc[0] - fw[0] * hr * 0.35, k.hc[1] - fw[1] * hr * 0.35, hr * 0.62, 0, 7); c.fill(); }
    }
    if (p.book) book(c, k, s, p, pal);
    // lengan depan
    cap(c, k.an.slice(0, 2), aw, fem ? pal.dress : pal.robe); cap(c, k.an.slice(1), aw * 0.92, fem ? pal.dress : pal.robe); dot(c, k.an[2], aw * 0.55, pal.skin);
    c.restore();
  }
  function draw(c, x, y, s, o, t, a) {
    o = o || {};
    if (o.style === "siluet" && o.rim !== false) {
      // tepi bercahaya tipis: gambar dulu versi terang sedikit bergeser
      c.save(); c.globalAlpha *= 0.55; drawOne(c, x - s * 0.006, y - s * 0.006, s, Object.assign({}, o, { dark: o.rimc || "#ffd9a0" }), t, a); c.restore();
    }
    drawOne(c, x, y, s, o, t, a);
  }
  // kelompok: "pasangan", "keluarga", atau satu tipe
  function group(c, x, y, s, o, t, a) {
    o = o || {}; const f = o.flip ? -1 : 1, base = Object.assign({}, o);
    const M = o.type === "pasangan" ? [["ikhwan", -0.17, 1, 1], ["akhwat", 0.17, 0.94, 2]]
      : o.type === "keluarga" ? [["ikhwan", -0.3, 1, 1], ["akhwat", 0.04, 0.94, 2], ["anak", 0.33, 0.64, 3]]
      : o.type === "anak" || o.type === "anakp" ? [[o.type, 0, 0.66, o.seed || 0]] : [[o.type || "ikhwan", 0, 1, o.seed || 0]];
    M.forEach(([ty, dx, sc, sd]) => {
      const oo = Object.assign({}, base, { type: ty, seed: (o.seed || 0) + sd });
      const ss = s * sc;
      draw(c, x + f * dx * s * (o.pose === "jalan" ? 1.15 : 1), y, ss, oo, t, a);
    });
  }
  return { draw, group, POSES: Object.keys(POSES), TYPES };
}
