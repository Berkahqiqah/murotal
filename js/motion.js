/* Ayat Reels: latar motion procedural.
   moDraw(c, id, t, w, h, a) menggambar satu frame dari waktu t (detik) saja, jadi hasil simpan = pratinjau.
   a = { i: indeks ayat, at: detik sejak ayat mulai, ad: durasi ayat, n: jumlah ayat, gp: progres video 0..1 }
   Semua latar tanpa makhluk bernyawa. */
(function () {
  "use strict";
  const R = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
  const E = (x) => { x = cl(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
  const IO = (x) => { x = cl(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const lerp = (a, b, k) => a + (b - a) * k;
  const hx = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const A = hx(a), B = hx(b); return "rgb(" + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(",") + ")"; };
  const CA = {};
  let caN = 0;
  function off(key, w, h, fn) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const k = key + "|" + w + "|" + h;
    let o = CA[k];
    if (!o) {
      if (++caN > 160) { for (const q in CA) delete CA[q]; caN = 1; }
      o = document.createElement("canvas"); o.width = w; o.height = h;
      fn(o.getContext("2d"), w, h); CA[k] = o;
    }
    return o;
  }
  function sky(c, w, h, st) { const g = c.createLinearGradient(0, 0, 0, h); st.forEach((s) => g.addColorStop(s[0], s[1])); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  function glow(c, x, y, r, rgb, a) {
    if (r <= 0 || a <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(" + rgb + "," + a + ")"); g.addColorStop(0.45, "rgba(" + rgb + "," + a * 0.35 + ")"); g.addColorStop(1, "rgba(" + rgb + ",0)");
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function stars(c, w, h, t, n, ym, sd, u, al) {
    c.fillStyle = "#fff";
    for (let i = 0; i < n; i++) {
      const a = (0.2 + 0.8 * Math.abs(Math.sin(t * (0.3 + R(i + sd)) + i * 1.9))) * (al == null ? 1 : al);
      if (a < 0.03) continue;
      c.globalAlpha = a;
      const r = (R(i + sd + 7) * 1.5 + 0.45) * u;
      c.beginPath(); c.arc(R(i + sd + 13) * w, R(i + sd + 29) * h * ym, r, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
  // garis punggung bukit/gunung: y(x) pada kanvas lebar w
  function ridgeY(x, base, amp, sd, sharp) {
    let y = Math.sin(x * 0.004 + sd) * 0.5 + Math.sin(x * 0.011 + sd * 2.3) * 0.3 + Math.sin(x * 0.027 + sd * 5.1) * 0.12;
    if (sharp) y = -Math.abs(Math.sin(x * 0.0055 + sd)) * 0.9 + Math.sin(x * 0.019 + sd * 3) * 0.18 + Math.sin(x * 0.05 + sd) * 0.05;
    return base - y * amp;
  }
  function ridge(c, w, h, base, amp, sd, fill, sharp) {
    c.fillStyle = fill; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, ridgeY(x, base, amp, sd, sharp));
    c.lineTo(w, h); c.closePath(); c.fill();
  }
  // geser kamera halus ke titik baru setiap ayat, -0.5..0.5
  function camv(a, sd) {
    const p = a.i > 0 ? R(a.i * 3 + sd) - 0.5 : 0, q = R((a.i + 1) * 3 + sd) - 0.5;
    return lerp(p, q, IO(a.at / 2.6));
  }
  const beat = (a, len) => (a.at < len ? Math.sin((Math.PI * a.at) / len) : 0);
  function cloudSprite(u, tint) {
    return off("cloud" + tint, 420 * u, 170 * u, (o, W, H) => {
      for (let i = 0; i < 9; i++) {
        const x = W * (0.18 + 0.64 * R(i + 3)), y = H * (0.45 + 0.25 * R(i + 9)), r = H * (0.22 + 0.2 * R(i + 5));
        const g = o.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(" + tint + ",.55)"); g.addColorStop(1, "rgba(" + tint + ",0)");
        o.fillStyle = g; o.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    });
  }
  function clouds(c, w, h, t, u, n, y0, y1, sp, tint, al, sd) {
    const cs = cloudSprite(u, tint);
    for (let j = 0; j < n; j++) {
      const s = 0.7 + 0.8 * R(j + sd), cw = cs.width * s, span = w + cw;
      const x = (((R(j + sd + 4) * span + t * sp * u * (0.6 + 0.6 * R(j + sd + 2))) % span) + span) % span - cw;
      c.globalAlpha = al * (0.6 + 0.4 * R(j + sd + 8));
      c.drawImage(cs, x, lerp(y0, y1, R(j + sd + 6)) * h, cw, cs.height * s);
    }
    c.globalAlpha = 1;
  }
  function dust(c, w, h, t, u, n, rgb, sd, up) {
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const sp = (8 + 22 * R(i + sd)) * u, span = h + 40;
      let y = (R(i + sd + 9) * span + t * sp * (up ? -1 : 1)) % span; if (y < 0) y += span; y -= 20;
      const x = R(i + sd + 3) * w + Math.sin(t * 0.4 + i) * 20 * u, a = 0.15 + 0.45 * Math.abs(Math.sin(t * 0.9 + i * 2.1));
      c.fillStyle = "rgba(" + rgb + "," + a.toFixed(3) + ")"; c.beginPath(); c.arc(x, y, (0.8 + 1.8 * R(i + sd + 5)) * u, 0, 7); c.fill();
    }
    c.restore();
  }
  function vign(c, w, h, a) {
    const g = c.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.35, w / 2, h * 0.48, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0," + a + ")"); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }
  // pola bintang delapan (rub el hizb) dalam satu ubin, dipakai beberapa latar
  function patternTile(u, col, lw) {
    const s = Math.round(120 * u);
    return off("tile" + col + lw, s, s, (o, W) => {
      o.strokeStyle = col; o.lineWidth = lw * u; o.lineJoin = "round";
      const cx = W / 2, r = W * 0.36;
      for (let k = 0; k < 2; k++) {
        o.beginPath();
        for (let j = 0; j < 4; j++) { const an = k * Math.PI / 4 + j * Math.PI / 2 + Math.PI / 4; const x = cx + Math.cos(an) * r * 1.0, y = cx + Math.sin(an) * r * 1.0; j ? o.lineTo(x, y) : o.moveTo(x, y); }
        o.closePath(); o.stroke();
      }
      o.beginPath(); o.arc(cx, cx, r * 0.42, 0, 7); o.stroke();
      [[0, 0], [W, 0], [0, W], [W, W]].forEach(([x, y]) => { o.beginPath(); o.moveTo(x, y); o.lineTo(cx + (x ? 1 : -1) * r * 0.7, cx + (y ? 1 : -1) * r * 0.7); o.stroke(); });
      o.beginPath(); o.moveTo(cx, 0); o.lineTo(cx, cx - r); o.moveTo(cx, W); o.lineTo(cx, cx + r); o.moveTo(0, cx); o.lineTo(cx - r, cx); o.moveTo(W, cx); o.lineTo(cx + r, cx); o.stroke();
    });
  }
  function patternSheet(u, col, lw, S) {
    return off("sheet" + col + lw, S, S, (o, W) => {
      const tl = patternTile(u, col, lw); o.fillStyle = o.createPattern(tl, "repeat");
      o.translate((W / 2) % tl.width, (W / 2) % tl.width); o.fillRect(-tl.width, -tl.width, W + 2 * tl.width, W + 2 * tl.width);
    });
  }
  function crescent(c, x, y, r, col, rot) {
    const cr = off("cres" + col, r * 2 + 6, r * 2 + 6, (o, W, H) => {
      o.fillStyle = col; o.beginPath(); o.arc(W / 2, H / 2, r, 0, 7); o.fill();
      o.globalCompositeOperation = "destination-out"; o.beginPath(); o.arc(W / 2 + r * 0.42, H / 2 - r * 0.2, r * 0.88, 0, 7); o.fill();
    });
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.drawImage(cr, -cr.width / 2, -cr.height / 2); c.restore();
  }

  /* ================= latar ================= */
  const S = {};

  S.bulan = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#02051a"], [0.55, "#0b1844"], [1, "#1c2f6c"]]);
    glow(c, w * 0.5, h * 1.02, Math.max(w, h) * 0.6, "80,110,220", 0.28);
    stars(c, w, h, t, 120, 0.8, 3, u);
    const mx = w * 0.72, my = h * (w > h ? 0.24 : 0.19), mr = 58 * u;
    glow(c, mx, my, mr * 5.5, "250,236,196", 0.2 + 0.06 * Math.sin(t * 0.5));
    crescent(c, mx, my + Math.sin(t * 0.3) * 4 * u, mr, "#f7efcf", -0.35);
    clouds(c, w, h, t, u, 4, 0.1, 0.42, 9, "150,170,230", 0.28, 11);
    const q = (a.at - 0.35) / 1.15;
    if (q > 0 && q < 1) {
      const sx = w * (0.12 + 0.45 * R(a.i * 5 + 1)) + q * w * 0.4, sy = h * (0.05 + 0.18 * R(a.i * 5 + 2)) + q * h * 0.13, L = 190 * u;
      const g = c.createLinearGradient(sx, sy, sx - L, sy - L * 0.32);
      g.addColorStop(0, "rgba(255,255,255," + Math.sin(q * Math.PI).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.strokeStyle = g; c.lineWidth = 2.6 * u; c.lineCap = "round"; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - L, sy - L * 0.32); c.stroke();
    }
    const hl = off("bulanHill", w, h * 0.3, (o, W, H) => { ridge(o, W, H, H * 0.55, H * 0.18, 2.1, "#0a1230"); ridge(o, W, H, H * 0.8, H * 0.12, 4.4, "#050918"); });
    c.drawImage(hl, 0, h * 0.7);
  };

  function fanous(c, s, lit, t, j) {
    // lentera Ramadan: titik gantung di 0,0, badan ke bawah
    const gold = "#c99a45", dark = "#3a2618";
    c.strokeStyle = gold; c.lineWidth = 2 * s / 40;
    c.beginPath(); c.arc(0, s * 0.08, s * 0.08, 0, 7); c.stroke();
    if (lit > 0) {
      const fl = 0.9 + 0.1 * Math.sin(t * 9 + j * 3) * Math.sin(t * 5.3 + j);
      c.save(); c.globalCompositeOperation = "lighter"; glow(c, 0, s * 0.95, s * 2.4, "255,178,80", 0.42 * lit * fl); c.restore();
    }
    c.fillStyle = gold; c.beginPath(); c.moveTo(-s * 0.12, s * 0.16); c.lineTo(s * 0.12, s * 0.16); c.lineTo(s * 0.46, s * 0.46); c.lineTo(-s * 0.46, s * 0.46); c.closePath(); c.fill();
    const gl = c.createLinearGradient(0, s * 0.46, 0, s * 1.4);
    gl.addColorStop(0, mix("#4a2c1c", "#ffe6a6", lit)); gl.addColorStop(0.5, mix("#3a2418", "#ffb44c", lit)); gl.addColorStop(1, mix("#2a1a12", "#e07a2a", lit));
    c.fillStyle = gl; c.beginPath(); c.moveTo(-s * 0.46, s * 0.46); c.lineTo(s * 0.46, s * 0.46); c.lineTo(s * 0.36, s * 1.4); c.lineTo(-s * 0.36, s * 1.4); c.closePath(); c.fill();
    c.strokeStyle = lit > 0.5 ? "#8a5a22" : dark; c.lineWidth = 2.2 * s / 40;
    c.beginPath(); [-0.15, 0.15].forEach((k) => { c.moveTo(s * k * 2.6, s * 0.46); c.lineTo(s * k * 2.1, s * 1.4); }); c.stroke();
    c.beginPath(); c.moveTo(-s * 0.42, s * 0.92); c.lineTo(s * 0.42, s * 0.92); c.stroke();
    c.strokeStyle = gold; c.lineWidth = 2.6 * s / 40; c.beginPath(); c.moveTo(-s * 0.46, s * 0.46); c.lineTo(s * 0.46, s * 0.46); c.lineTo(s * 0.36, s * 1.4); c.lineTo(-s * 0.36, s * 1.4); c.closePath(); c.stroke();
    c.fillStyle = gold; c.beginPath(); c.moveTo(-s * 0.36, s * 1.4); c.lineTo(s * 0.36, s * 1.4); c.lineTo(s * 0.14, s * 1.66); c.lineTo(-s * 0.14, s * 1.66); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-s * 0.05, s * 1.66); c.lineTo(s * 0.05, s * 1.66); c.lineTo(0, s * 1.9); c.closePath(); c.fill();
  }
  S.lentera = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#14061f"], [0.6, "#2a0e2a"], [1, "#3d1a18"]]);
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const x = R(i + 40) * w + Math.sin(t * 0.15 + i) * 30 * u, y = h * (0.35 + 0.6 * R(i + 50)) + Math.cos(t * 0.12 + i) * 24 * u;
      c.fillStyle = "rgba(255,170,90," + (0.04 + 0.03 * Math.sin(t * 0.5 + i)).toFixed(3) + ")"; c.beginPath(); c.arc(x, y, (30 + 60 * R(i + 60)) * u, 0, 7); c.fill();
    }
    c.restore();
    const N = w > h ? 9 : 6, ord = [3, 1, 5, 0, 6, 2, 4, 7, 8];
    for (let j = 0; j < N; j++) {
      const x = w * (0.08 + (0.84 * j) / (N - 1)), L = h * (0.04 + 0.22 * R(j + 2)), s = (52 + 30 * R(j + 5)) * u;
      const o = ord[j], step = a.i % (N + 2);
      const lit = o < step ? 1 : o === step ? E(a.at / 1.1) : 0;
      const sw = Math.sin(t * (0.6 + 0.2 * R(j)) + j * 1.3) * 0.045 + (o === step ? beat(a, 1.4) * 0.08 : 0);
      c.save(); c.translate(x, 0); c.rotate(sw);
      c.strokeStyle = "rgba(200,160,90,.55)"; c.lineWidth = 1.5 * u; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, L); c.stroke();
      c.translate(0, L); fanous(c, s, lit, t, j); c.restore();
    }
    dust(c, w, h, t, u, 40, "255,200,120", 7, true);
  };

  function mosque(o, W, H, u, col) {
    // siluet masjid: kubah besar, dua kubah kecil, dua menara; alas di y=H
    const cx = W / 2, gy = H;
    o.fillStyle = col;
    const dome = (x, by, r, hh) => {
      o.beginPath(); o.moveTo(x - r, by);
      o.bezierCurveTo(x - r * 1.12, by - hh * 0.55, x - r * 0.35, by - hh * 0.82, x, by - hh);
      o.bezierCurveTo(x + r * 0.35, by - hh * 0.82, x + r * 1.12, by - hh * 0.55, x + r, by);
      o.closePath(); o.fill();
      o.fillRect(x - 2.5 * u, by - hh - 26 * u, 5 * u, 26 * u);
      o.beginPath(); o.arc(x, by - hh - 30 * u, 7 * u, 0, 7); o.fill();
    };
    o.fillRect(cx - 230 * u, gy - 120 * u, 460 * u, 120 * u);
    o.fillRect(cx - 120 * u, gy - 170 * u, 240 * u, 52 * u);
    dome(cx, gy - 168 * u, 118 * u, 190 * u);
    [-1, 1].forEach((d) => {
      o.fillRect(cx + d * 175 * u - 60 * u, gy - 150 * u, 120 * u, 32 * u);
      dome(cx + d * 175 * u, gy - 148 * u, 52 * u, 82 * u);
      const mx = cx + d * 300 * u;
      o.fillRect(mx - 15 * u, gy - 420 * u, 30 * u, 420 * u);
      [0.42, 0.7].forEach((k) => o.fillRect(mx - 24 * u, gy - 420 * u * k - 10 * u, 48 * u, 12 * u));
      o.fillRect(mx - 11 * u, gy - 470 * u, 22 * u, 52 * u);
      o.beginPath(); o.moveTo(mx - 16 * u, gy - 468 * u); o.lineTo(mx, gy - 520 * u); o.lineTo(mx + 16 * u, gy - 468 * u); o.closePath(); o.fill();
      o.fillRect(mx - 1.5 * u, gy - 545 * u, 3 * u, 28 * u);
    });
    o.fillRect(0, gy - 24 * u, W, 24 * u);
  }
  function mosqueWin(o, W, H, u) {
    const cx = W / 2, gy = H;
    o.fillStyle = "#ffc86a";
    const win = (x, y, ww, hh) => { o.beginPath(); o.moveTo(x - ww / 2, y); o.lineTo(x - ww / 2, y - hh + ww / 2); o.arc(x, y - hh + ww / 2, ww / 2, Math.PI, 0); o.lineTo(x + ww / 2, y); o.closePath(); o.fill(); };
    for (let i = -3; i <= 3; i++) win(cx + i * 58 * u, gy - 34 * u, 20 * u, 56 * u);
    for (let i = -1; i <= 1; i++) win(cx + i * 56 * u, gy - 128 * u, 16 * u, 30 * u);
    [-1, 1].forEach((d) => [0.55, 0.85].forEach((k) => win(cx + d * 300 * u, gy - 420 * u * k + 30 * u, 8 * u, 22 * u)));
  }
  S.masjid = (c, t, w, h, a, u) => {
    const p = a.gp;
    sky(c, w, h, [[0, mix("#2a1b4d", "#060a22", p)], [0.5, mix("#c2587a", "#1b1d4a", p)], [0.82, mix("#ffb06a", "#3a2a5a", p)], [1, mix("#ffcf8a", "#2a2040", p)]]);
    const sy = h * (0.5 + 0.28 * p), sr = 78 * u;
    glow(c, w / 2, sy, sr * 6, "255,190,120", 0.45 * (1 - p * 0.8));
    c.fillStyle = "rgba(255,226,170," + (1 - p * 0.7).toFixed(3) + ")"; c.beginPath(); c.arc(w / 2, sy, sr, 0, 7); c.fill();
    stars(c, w, h, t, 80, 0.5, 21, u, cl((p - 0.15) * 1.6, 0, 1));
    clouds(c, w, h, t, u, 3, 0.2, 0.45, 6, "255,190,170", 0.25 * (1 - p), 5);
    const sc = w > h ? 0.75 : 0.88, mw = 720 * u, mh = 600 * u;
    const ms = off("mosque", mw, mh, (o, W, H) => mosque(o, W, H, u, "#120a22"));
    const mwn = off("mosqueW", mw, mh, (o, W, H) => mosqueWin(o, W, H, u));
    const gy = h * (w > h ? 1 : 0.86);
    c.drawImage(ms, w / 2 - (mw * sc) / 2, gy - mh * sc, mw * sc, mh * sc);
    c.fillStyle = "#120a22"; c.fillRect(0, gy - 2, w, h - gy + 2);
    const wl = cl((p - 0.1) * 2.5, 0, 1) * (0.85 + 0.15 * Math.sin(t * 2));
    if (wl > 0.01) { c.globalAlpha = wl; c.drawImage(mwn, w / 2 - (mw * sc) / 2, gy - mh * sc, mw * sc, mh * sc); c.globalAlpha = 1; }
  };

  S.geometri = (c, t, w, h, a, u) => {
    const g = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.75);
    g.addColorStop(0, "#14345a"); g.addColorStop(1, "#040a16"); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const Sz = Math.ceil(Math.hypot(w, h) * 1.3);
    const sh = patternSheet(u, "rgba(232,190,96,.3)", 2, Sz), shB = patternSheet(u, "rgba(255,222,140,.95)", 2.6, Sz);
    c.save(); c.translate(w / 2, h * 0.45); c.rotate(t * 0.018); c.drawImage(sh, -Sz / 2, -Sz / 2);
    const rr = E(a.at / 2.8) * Sz * 0.6, al = 1 - cl(a.at / 2.8, 0, 1);
    if (al > 0.02) {
      c.save(); c.beginPath(); c.arc(0, 0, rr + 50 * u, 0, 7); c.arc(0, 0, Math.max(0, rr - 50 * u), 0, 7, true); c.clip();
      c.globalAlpha = al; c.globalCompositeOperation = "lighter"; c.drawImage(shB, -Sz / 2, -Sz / 2); c.restore();
    }
    c.restore();
    glow(c, w / 2, h * 0.45, 340 * u, "240,200,110", 0.12 + 0.1 * beat(a, 1.6));
    vign(c, w, h, 0.75);
  };

  S.kubah = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#03201e"], [1, "#0b3a35"]]);
    const x0 = w * (w > h ? 0.25 : 0.09), x1 = w - x0, yb = h * 1.02, ys = h * (w > h ? 0.42 : 0.33), ya = h * (w > h ? 0.05 : 0.035), cx = w / 2;
    const arch = (cc, ins) => {
      const l = x0 + ins, r = x1 - ins, top = ya + ins * 1.4, sh = ys + ins * 0.3;
      cc.beginPath(); cc.moveTo(l, yb); cc.lineTo(l, sh);
      cc.bezierCurveTo(l, top + (sh - top) * 0.35, cx - (cx - l) * 0.35, top + (sh - top) * 0.1, cx, top);
      cc.bezierCurveTo(cx + (r - cx) * 0.35, top + (sh - top) * 0.1, r, top + (sh - top) * 0.35, r, sh);
      cc.lineTo(r, yb);
    };
    // area di luar lengkung: gelap + pola samar
    const Sz = Math.ceil(Math.hypot(w, h));
    c.save(); c.beginPath(); c.rect(0, 0, w, h); arch(c, 0); c.closePath(); c.clip("evenodd");
    c.fillStyle = "#021512"; c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.8; c.drawImage(patternSheet(u, "rgba(214,176,92,.35)", 1.6, Sz), (w - Sz) / 2, (h - Sz) / 2); c.globalAlpha = 1; c.restore();
    glow(c, cx, h * 0.45, 420 * u, "120,220,190", 0.1);
    const len = 2 * (yb - ys) + 2.4 * (x1 - x0), d = E(t / 3);
    c.save(); c.lineCap = "round"; c.strokeStyle = "#e6bb5e"; c.shadowColor = "rgba(255,210,120,.6)"; c.shadowBlur = 8 * u;
    [0, 22 * u].forEach((ins, k) => { arch(c, ins); c.lineWidth = (k ? 1.6 : 3.2) * u; c.setLineDash([len * d, len]); c.stroke(); });
    c.restore();
    // bintang delapan di puncak lengkung, berdenyut tiap ayat
    const pulse = 0.7 + 0.2 * Math.sin(t * 1.7) + 0.6 * beat(a, 1.4), sx = cx, sy = ya + 2 * u;
    c.save(); c.globalCompositeOperation = "lighter"; glow(c, sx, sy, 120 * u, "255,205,120", 0.3 * pulse); c.restore();
    c.save(); c.translate(sx, sy); c.rotate(t * 0.15); c.fillStyle = "#f0c66a";
    for (let k = 0; k < 2; k++) { c.rotate(Math.PI / 4); c.fillRect(-11 * u, -11 * u, 22 * u, 22 * u); }
    c.fillStyle = "#04201e"; c.beginPath(); c.arc(0, 0, 5 * u, 0, 7); c.fill(); c.restore();
    dust(c, w, h, t, u, 30, "255,220,150", 3, true);
  };

  S.ombak = (c, t, w, h, a, u) => {
    const hz = h * (w > h ? 0.55 : 0.5);
    sky(c, w, hz, [[0, "#040a20"], [1, "#22346a"]]);
    stars(c, w, hz, t, 70, 0.85, 31, u);
    const mx = w / 2, my = hz * 0.45;
    glow(c, mx, my, 300 * u, "240,235,210", 0.25);
    c.fillStyle = "#f4eed8"; c.beginPath(); c.arc(mx, my, 46 * u, 0, 7); c.fill();
    const sg = c.createLinearGradient(0, hz, 0, h); sg.addColorStop(0, "#14275a"); sg.addColorStop(1, "#02060f"); c.fillStyle = sg; c.fillRect(0, hz, w, h - hz);
    glow(c, mx, hz, 260 * u, "200,210,255", 0.16);
    c.lineWidth = 1.4 * u;
    for (let j = 0; j < 22; j++) {
      const k = j / 21, y = hz + k * k * (h - hz), amp = (2 + 14 * k) * u;
      c.strokeStyle = "rgba(150,180,255," + (0.05 + 0.16 * k).toFixed(3) + ")"; c.beginPath();
      for (let x = 0; x <= w + 12; x += 12) { const yy = y + Math.sin(x * (0.02 - 0.012 * k) / u + t * (0.9 + j * 0.05) + j * 1.7) * amp; x ? c.lineTo(x, yy) : c.moveTo(x, yy); }
      c.stroke();
    }
    c.save(); c.globalCompositeOperation = "lighter";
    const bb = 0.7 + 0.5 * beat(a, 1.5);
    for (let k = 0; k < 34; k++) {
      const f = k / 33, y = hz + 6 * u + f * f * (h - hz) * 0.9, wd = (12 + 70 * f) * u * (0.5 + 0.5 * Math.abs(Math.sin(t * 2.2 + k * 1.3)));
      c.fillStyle = "rgba(255,244,210," + ((0.55 - 0.4 * f) * bb).toFixed(3) + ")"; c.fillRect(mx - wd / 2 + Math.sin(t + k) * 6 * u, y, wd, (1.5 + 3 * f) * u);
    }
    c.restore();
  };

  S.hujan = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#0a1420"], [0.7, "#1d3044"], [1, "#2a3d50"]]);
    const hl = off("hujanHill", w, h * 0.4, (o, W, H) => { ridge(o, W, H, H * 0.45, H * 0.15, 1.3, "#152434"); ridge(o, W, H, H * 0.7, H * 0.1, 3.9, "#0d1824"); });
    c.drawImage(hl, 0, h * 0.5);
    const fy = h * 0.86; c.fillStyle = "#0a131d"; c.fillRect(0, fy, w, h - fy);
    if (R(a.i * 7 + 3) > 0.45) {
      const f = a.at < 0.25 ? a.at / 0.25 : a.at < 0.32 ? 1 - (a.at - 0.25) / 0.07 * 0.7 : a.at < 0.42 ? 0.3 + (a.at - 0.32) / 0.1 * 0.5 : 0.8 - (a.at - 0.42) / 0.8;
      if (f > 0) { c.fillStyle = "rgba(190,210,255," + (cl(f, 0, 1) * 0.22).toFixed(3) + ")"; c.fillRect(0, 0, w, h); }
    }
    c.lineCap = "round";
    [[0.18, 1.1, 90, 700, 9], [0.32, 1.8, 60, 1100, 2]].forEach(([al, lw, n, sp, sd]) => {
      c.strokeStyle = "rgba(200,220,255," + al + ")"; c.lineWidth = lw * u; c.beginPath();
      for (let i = 0; i < n; i++) {
        const L = (18 + 26 * R(i + sd)) * u, span = fy + 60, y = ((R(i + sd + 9) * span + t * sp * u * (0.8 + 0.4 * R(i + sd + 1))) % span) - 30, x = R(i + sd + 3) * w * 1.1 - y * 0.08;
        c.moveTo(x, y); c.lineTo(x - L * 0.08, y + L);
      }
      c.stroke();
    });
    c.strokeStyle = "rgba(190,210,240,.35)"; c.lineWidth = 1.2 * u;
    for (let i = 0; i < 16; i++) {
      const per = 1.2 + R(i + 4), q = ((t + R(i) * per) % per) / per, x = R(i + 30) * w, y = fy + 14 * u + R(i + 50) * (h - fy - 20 * u), r = (6 + 34 * q) * u;
      c.globalAlpha = 1 - q; c.beginPath(); c.ellipse(x, y, r, r * 0.28, 0, 0, 7); c.stroke();
    }
    c.globalAlpha = 1;
    clouds(c, w, h, t, u, 4, 0.0, 0.25, 5, "120,140,170", 0.35, 17);
  };

  S.gurun = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#02030c"], [0.55, "#121637"], [1, "#3a2e48"]]);
    const B = Math.ceil(Math.hypot(w, h));
    const mw = off("milky", B, B * 0.42, (o, W, H) => {
      const g = o.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(160,150,230,0)"); g.addColorStop(0.5, "rgba(190,170,240,.22)"); g.addColorStop(1, "rgba(160,150,230,0)");
      o.fillStyle = g; o.fillRect(0, 0, W, H);
      for (let i = 0; i < 900; i++) { const y = H * (0.5 + (R(i + 3) - 0.5) * (R(i + 8) * 0.9 + 0.1)); o.fillStyle = "rgba(255,255,255," + (0.15 + 0.6 * R(i + 5)).toFixed(2) + ")"; o.fillRect(R(i) * W, y, 1.3 * u, 1.3 * u); }
      for (let i = 0; i < 26; i++) { const x = R(i + 70) * W, y = H * (0.42 + 0.16 * R(i + 71)), r = (30 + 60 * R(i + 72)) * u; const gg = o.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, "rgba(" + (R(i) > 0.5 ? "255,200,220" : "190,200,255") + ",.12)"); gg.addColorStop(1, "rgba(0,0,0,0)"); o.fillStyle = gg; o.fillRect(x - r, y - r, 2 * r, 2 * r); }
    });
    c.save(); c.translate(w / 2, h * 0.35); c.rotate(-0.55 + t * 0.004); c.drawImage(mw, -B / 2, -mw.height / 2); c.restore();
    stars(c, w, h, t, 70, 0.6, 41, u);
    const cm = camv(a, 2) + Math.sin(t * 0.05) * 0.2;
    [[0.68, 0.06, 2.2, "#2c2236", "#5a4660", 0.3], [0.78, 0.07, 4.8, "#20172a", "#4a3650", 0.6], [0.9, 0.06, 7.1, "#120c18", "#3a2838", 1]].forEach(([base, amp, sd, col, edge, dp], j) => {
      const lw = w + 160 * u;
      const L = off("dune" + j, lw, h, (o, W, H) => {
        ridge(o, W, H, H * base, H * amp, sd, col);
        o.strokeStyle = edge; o.lineWidth = 2 * u; o.beginPath();
        for (let x = 0; x <= W + 8; x += 8) { const y = ridgeY(x, H * base, H * amp, sd); x ? o.lineTo(x, y) : o.moveTo(x, y); }
        o.stroke();
      });
      c.drawImage(L, -80 * u + cm * dp * 120 * u, 0);
    });
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) { const x = ((t * 18 * u + R(i) * w * 1.5) % (w * 1.5)) - w * 0.25, y = h * (0.72 + 0.14 * R(i + 4)); glow(c, x, y, 140 * u, "200,160,190", 0.05); }
    c.restore();
  };

  S.fajar = (c, t, w, h, a, u) => {
    const p = IO(a.gp);
    sky(c, w, h, [[0, mix("#0a0f2e", "#2f5c9c", p)], [0.5, mix("#3b2a5a", "#e9906e", p)], [0.75, mix("#6a3a5a", "#ffc58a", p)], [1, mix("#8a4a5a", "#ffe0a8", p)]]);
    const sy = h * lerp(0.9, 0.6, p), sr = 64 * u;
    glow(c, w / 2, sy, 620 * u, "255,200,130", 0.2 + 0.35 * p);
    c.save(); c.translate(w / 2, sy); c.rotate(t * 0.02); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 14; i++) { c.rotate(Math.PI / 7); c.fillStyle = "rgba(255,220,170," + ((0.025 + 0.02 * Math.sin(t * 0.6 + i)) * (0.3 + p)).toFixed(3) + ")"; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.max(w, h), -50 * u); c.lineTo(Math.max(w, h), 50 * u); c.closePath(); c.fill(); }
    c.restore();
    c.fillStyle = "rgba(255,236,200," + (0.6 + 0.4 * p).toFixed(3) + ")"; c.beginPath(); c.arc(w / 2, sy, sr, 0, 7); c.fill();
    stars(c, w, h, t, 60, 0.45, 51, u, 1 - p * 1.3);
    clouds(c, w, h, t, u, 4, 0.18, 0.5, 7, "255,200,180", 0.2 + 0.2 * p, 23);
    [[0.74, 0.08, 1.7, "#3a2a48", "#9a6a7a", 0.3], [0.82, 0.07, 3.4, "#24192e", "#6a4a5a", 0.6], [0.92, 0.05, 5.9, "#130c18", "#3a2a30", 1]].forEach(([base, amp, sd, c1, c2, dp], j) => {
      c.save(); c.translate(-60 * u + camv(a, 5) * dp * 80 * u, 0); ridge(c, w + 120 * u, h, h * base, h * amp, sd, mix(c1, c2, p * 0.7)); c.restore();
    });
  };

  S.gunung = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#1b2744"], [0.55, "#6a6a8a"], [1, "#c99a86"]]);
    glow(c, w * 0.66, h * 0.36, 400 * u, "255,214,170", 0.3);
    const cm = camv(a, 9) + Math.sin(t * 0.04) * 0.25;
    const L = [[0.5, 0.16, "#7a7d9a"], [0.58, 0.15, "#5d6282"], [0.67, 0.13, "#434a68"], [0.77, 0.11, "#2c3350"], [0.88, 0.08, "#161c30"]];
    L.forEach(([base, amp, col], j) => {
      const lw = w + 200 * u, ly = off("mt" + j, lw, h, (o, W, H) => ridge(o, W, H, H * base, H * amp, 1.3 + j * 2.7, col, j < 3));
      c.drawImage(ly, -100 * u + cm * (j + 1) * 30 * u, 0);
      const my = h * (base + 0.02);
      const mg = c.createLinearGradient(0, my - 60 * u, 0, my + 70 * u);
      mg.addColorStop(0, "rgba(220,210,225,0)"); mg.addColorStop(0.5, "rgba(220,210,225," + (0.16 + 0.05 * Math.sin(t * 0.3 + j)).toFixed(3) + ")"); mg.addColorStop(1, "rgba(220,210,225,0)");
      c.fillStyle = mg; c.fillRect(0, my - 60 * u, w, 130 * u);
    });
    clouds(c, w, h, t, u, 3, 0.45, 0.75, 10, "230,220,235", 0.2, 31);
  };

  function pines(o, W, H, base, sc, col, sd, n) {
    o.fillStyle = col; o.fillRect(0, base, W, H - base);
    for (let i = 0; i < n; i++) {
      const x = (i / n) * W + R(i + sd) * (W / n), th = (110 + 140 * R(i + sd + 3)) * sc, tw = th * 0.36, b = base + 12 * sc * R(i + sd + 6);
      o.fillRect(x - 2 * sc, b - th * 0.2, 4 * sc, th * 0.25);
      for (let k = 0; k < 4; k++) { const y = b - th * 0.15 - k * th * 0.22, ww = tw * (1 - k * 0.2); o.beginPath(); o.moveTo(x - ww, y); o.lineTo(x, y - th * 0.4); o.lineTo(x + ww, y); o.closePath(); o.fill(); }
    }
  }
  S.hutan = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#0d1f22"], [0.6, "#3b5a52"], [1, "#6a8a78"]]);
    glow(c, w * 0.2, h * 0.05, 700 * u, "240,240,200", 0.3);
    const cm = camv(a, 13) + Math.sin(t * 0.05) * 0.2;
    [[0.6, 0.7, "#4b6a62", 3, 22], [0.7, 0.95, "#2f4a44", 8, 16], [0.82, 1.3, "#1a2e2a", 14, 11], [0.95, 1.8, "#0b1614", 21, 8]].forEach(([b, sc, col, sd, n], j) => {
      const lw = w + 160 * u, ly = off("pine" + j, lw, h, (o, W, H) => pines(o, W, H, H * b, sc * u, col, sd, n));
      c.drawImage(ly, -80 * u + cm * (j + 1) * 34 * u, 0);
      if (j < 3) { const my = h * (b - 0.02), mg = c.createLinearGradient(0, my - 80 * u, 0, my + 40 * u); mg.addColorStop(0, "rgba(200,220,210,0)"); mg.addColorStop(1, "rgba(200,220,210,.22)"); c.fillStyle = mg; c.fillRect(0, my - 80 * u, w, 120 * u); }
    });
    c.save(); c.globalCompositeOperation = "lighter"; const pb = 1 + 0.6 * beat(a, 2);
    for (let i = 0; i < 6; i++) {
      const x = w * (0.05 + 0.13 * i) + Math.sin(t * 0.2 + i) * 20 * u, wd = (30 + 40 * R(i + 3)) * u, al = (0.035 + 0.025 * Math.sin(t * 0.5 + i * 2)) * pb;
      const g = c.createLinearGradient(x, 0, x + h * 0.45, h); g.addColorStop(0, "rgba(255,250,210," + al.toFixed(3) + ")"); g.addColorStop(1, "rgba(255,250,210,0)");
      c.fillStyle = g; c.beginPath(); c.moveTo(x, -10); c.lineTo(x + wd, -10); c.lineTo(x + wd + h * 0.45, h); c.lineTo(x + h * 0.45, h); c.closePath(); c.fill();
    }
    c.restore();
    dust(c, w, h, t, u, 30, "240,255,210", 5, true);
  };

  S.awan = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#2b2350"], [0.45, "#9a5f78"], [0.75, "#e9a46e"], [1, "#f5c98e"]]);
    glow(c, w * 0.5, h * 0.62, 520 * u, "255,220,160", 0.45 + 0.15 * beat(a, 2));
    c.fillStyle = "rgba(255,236,200,.9)"; c.beginPath(); c.arc(w * 0.5, h * 0.62, 52 * u, 0, 7); c.fill();
    clouds(c, w, h, t, u, 4, 0.12, 0.4, 5, "255,210,200", 0.35, 41);
    clouds(c, w, h, t, u, 6, 0.6, 0.78, 9, "255,226,210", 0.55, 51);
    const fg = c.createLinearGradient(0, h * 0.74, 0, h); fg.addColorStop(0, "rgba(255,230,215,0)"); fg.addColorStop(1, "rgba(250,225,215,.85)"); c.fillStyle = fg; c.fillRect(0, h * 0.74, w, h * 0.26);
    clouds(c, w, h, t, u, 5, 0.78, 0.92, 14, "255,240,232", 0.8, 61);
    vign(c, w, h, 0.35);
  };

  function auroraStrip(u, rgb) {
    return off("aur" + rgb, 4, 320 * u, (o, W, H) => { const g = o.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(" + rgb + ",0)"); g.addColorStop(0.35, "rgba(" + rgb + ",.5)"); g.addColorStop(0.55, "rgba(" + rgb + ",.22)"); g.addColorStop(1, "rgba(" + rgb + ",0)"); o.fillStyle = g; o.fillRect(0, 0, W, H); });
  }
  S.aurora = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#01050f"], [0.7, "#061a30"], [1, "#0a2a3a"]]);
    stars(c, w, h, t, 100, 0.75, 61, u);
    c.save(); c.globalCompositeOperation = "lighter"; const ib = 0.75 + 0.35 * beat(a, 2.2);
    [["70,255,170", 0.22, 0], ["120,120,255", 0.32, 2], ["60,210,255", 0.14, 4]].forEach(([rgb, yb, sd]) => {
      const sp = auroraStrip(u, rgb), st = Math.max(3, Math.round(4 * u));
      for (let x = 0; x < w; x += st) {
        const y = h * yb + Math.sin(x * 0.006 / u + t * 0.35 + sd) * 70 * u + Math.sin(x * 0.017 / u + t * 0.6 + sd) * 22 * u;
        const hh = sp.height * (0.7 + 0.35 * Math.sin(x * 0.01 / u + t * 0.25 + sd)), al = (0.45 + 0.4 * Math.sin(x * 0.004 / u - t * 0.4 + sd)) * ib;
        if (al <= 0.02) continue; c.globalAlpha = cl(al, 0, 1); c.drawImage(sp, x, y, st, hh);
      }
    });
    c.restore();
    const hl = off("auHill", w, h * 0.3, (o, W, H) => { ridge(o, W, H, H * 0.5, H * 0.2, 2.8, "#0d2236", true); ridge(o, W, H, H * 0.78, H * 0.1, 6.2, "#06121d"); o.strokeStyle = "rgba(200,230,255,.25)"; o.lineWidth = 2 * u; o.beginPath(); for (let x = 0; x <= W; x += 8) { const y = ridgeY(x, H * 0.5, H * 0.2, 2.8, true); x ? o.lineTo(x, y) : o.moveTo(x, y); } o.stroke(); });
    c.drawImage(hl, 0, h * 0.7);
  };

  S.galaksi = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#020210"], [1, "#0c0a2a"]]);
    const G = Math.round(Math.max(w, h) * 1.05);
    const gs = off("galaxy", G, G, (o, W) => {
      const cx = W / 2;
      for (let i = 0; i < 2200; i++) {
        const arm = i % 3, r = Math.pow(R(i + 1), 0.75) * W * 0.47, an = arm * (Math.PI * 2 / 3) + r / (W * 0.1) + (R(i + 2) - 0.5) * (0.9 - r / W);
        const x = cx + Math.cos(an) * r + (R(i + 3) - 0.5) * 18 * u, y = cx + Math.sin(an) * r + (R(i + 4) - 0.5) * 18 * u, f = r / (W * 0.47);
        o.fillStyle = "rgba(" + Math.round(lerp(255, 150, f)) + "," + Math.round(lerp(235, 160, f)) + "," + Math.round(lerp(210, 255, f)) + "," + (0.25 + 0.6 * R(i + 5)).toFixed(2) + ")";
        const s = (0.6 + 1.6 * R(i + 6)) * u; o.fillRect(x, y, s, s);
      }
      const g = o.createRadialGradient(cx, cx, 0, cx, cx, W * 0.18); g.addColorStop(0, "rgba(255,236,200,.85)"); g.addColorStop(0.4, "rgba(255,200,170,.25)"); g.addColorStop(1, "rgba(255,200,170,0)"); o.fillStyle = g; o.fillRect(0, 0, W, W);
      for (let i = 0; i < 18; i++) { const r = W * 0.4 * R(i + 90), an = R(i + 91) * 7, x = cx + Math.cos(an) * r, y = cx + Math.sin(an) * r, rr = (40 + 80 * R(i + 92)) * u, gg = o.createRadialGradient(x, y, 0, x, y, rr); gg.addColorStop(0, "rgba(" + (i % 2 ? "160,120,255" : "255,140,200") + ",.1)"); gg.addColorStop(1, "rgba(0,0,0,0)"); o.fillStyle = gg; o.fillRect(x - rr, y - rr, 2 * rr, 2 * rr); }
    });
    c.save(); c.translate(w / 2, h * 0.42); c.scale(1, 0.55); c.rotate(t * 0.025); c.globalCompositeOperation = "lighter"; c.drawImage(gs, -G / 2, -G / 2); c.restore();
    glow(c, w / 2, h * 0.42, 220 * u, "255,230,190", 0.12 + 0.22 * beat(a, 1.8));
    stars(c, w, h, t, 90, 1, 71, u);
    vign(c, w, h, 0.6);
  };

  S.nur = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#0b0820"], [1, "#1c1234"]]);
    const ox = w / 2, oy = -h * 0.08, pb = 1 + 0.8 * beat(a, 2.2);
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 11; i++) {
      const an = Math.PI / 2 + (i - 5) * 0.1 + Math.sin(t * 0.18 + i * 1.7) * 0.03, wd = 0.03 + 0.03 * R(i + 4), al = (0.04 + 0.035 * Math.sin(t * 0.5 + i * 2.3)) * pb, L = h * 1.25;
      const ex = ox + Math.cos(an) * L, ey = oy + Math.sin(an) * L, g = c.createLinearGradient(ox, oy, ex, ey);
      g.addColorStop(0, "rgba(255,240,200," + cl(al * 2.2, 0, 1).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,240,200,0)");
      c.fillStyle = g; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(an - wd) * L, oy + Math.sin(an - wd) * L); c.lineTo(ox + Math.cos(an + wd) * L, oy + Math.sin(an + wd) * L); c.closePath(); c.fill();
    }
    glow(c, ox, 0, 360 * u, "255,236,190", 0.35 * pb);
    c.restore();
    dust(c, w, h, t, u, 70, "255,236,190", 11, true);
    vign(c, w, h, 0.5);
  };

  S.pelita = (c, t, w, h, a, u) => {
    u *= 0.72;
    sky(c, w, h, [[0, "#0c0805"], [1, "#2a1a0c"]]);
    const cx = w > h ? w * 0.84 : w / 2, ly = h * (w > h ? 0.45 : 0.72), nw = 170 * u, nt = ly - 150 * u, nb = ly + 140 * u;
    c.fillStyle = "#1c1209"; c.beginPath(); c.moveTo(cx - nw, nb); c.lineTo(cx - nw, nt + 60 * u); c.quadraticCurveTo(cx - nw, nt - 40 * u, cx, nt - 70 * u); c.quadraticCurveTo(cx + nw, nt - 40 * u, cx + nw, nt + 60 * u); c.lineTo(cx + nw, nb); c.closePath(); c.fill();
    c.strokeStyle = "rgba(200,150,80,.35)"; c.lineWidth = 2 * u; c.stroke();
    const fl = Math.sin(t * 11) * 0.5 + Math.sin(t * 7.3 + 1) * 0.3 + Math.sin(t * 17.1) * 0.2, pb = 1 + 0.7 * beat(a, 1.8);
    c.save(); c.globalCompositeOperation = "lighter";
    glow(c, cx, ly, (520 + 20 * fl) * u * (0.9 + 0.15 * pb), "255,190,100", 0.3 * pb);
    glow(c, cx, ly, 200 * u, "255,230,170", 0.5);
    c.restore();
    c.strokeStyle = "rgba(210,170,90,.8)"; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(cx, nt - 70 * u); c.lineTo(cx, ly - 70 * u); c.stroke();
    c.fillStyle = "#b8863a"; c.beginPath(); c.moveTo(cx - 26 * u, ly - 70 * u); c.lineTo(cx + 26 * u, ly - 70 * u); c.lineTo(cx + 16 * u, ly - 56 * u); c.lineTo(cx - 16 * u, ly - 56 * u); c.closePath(); c.fill();
    const gg = c.createRadialGradient(cx, ly, 0, cx, ly, 60 * u); gg.addColorStop(0, "rgba(255,250,225,.95)"); gg.addColorStop(0.5, "rgba(255,210,130,.55)"); gg.addColorStop(1, "rgba(255,190,100,.12)");
    c.fillStyle = gg; c.beginPath(); c.ellipse(cx, ly - 4 * u, 50 * u, 54 * u, 0, 0, 7); c.fill();
    c.strokeStyle = "rgba(255,240,210,.5)"; c.lineWidth = 1.5 * u; c.stroke();
    const fh = (36 + 5 * fl) * u; c.fillStyle = "#fff6dc"; c.beginPath(); c.moveTo(cx, ly - fh * 0.75); c.quadraticCurveTo(cx + 13 * u, ly + 2 * u, cx, ly + 10 * u); c.quadraticCurveTo(cx - 13 * u, ly + 2 * u, cx, ly - fh * 0.75); c.fill();
    c.fillStyle = "#b8863a"; c.beginPath(); c.moveTo(cx - 58 * u, ly + 44 * u); c.quadraticCurveTo(cx, ly + 100 * u, cx + 58 * u, ly + 44 * u); c.closePath(); c.fill();
    c.fillRect(cx - 8 * u, ly + 70 * u, 16 * u, 30 * u); c.fillRect(cx - 34 * u, ly + 98 * u, 68 * u, 10 * u);
    dust(c, w, h, t, u, 34, "255,210,140", 13, true);
  };

  S.jampasir = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#120c06"], [1, "#3a2610"]]);
    const cx = w > h ? w * 0.84 : w / 2, cy = h * (w > h ? 0.5 : 0.705), H2 = 64 * u, W2 = 38 * u;
    c.globalAlpha = 0.35; c.drawImage(patternSheet(u, "rgba(214,170,90,.25)", 1.4, Math.ceil(Math.hypot(w, h))), (w - Math.ceil(Math.hypot(w, h))) / 2, (h - Math.ceil(Math.hypot(w, h))) / 2); c.globalAlpha = 1;
    const prog = a.n ? cl(a.at / Math.max(1, a.ad), 0, 1) : (a.at / a.ad);
    c.strokeStyle = "rgba(230,190,110,.25)"; c.lineWidth = 2 * u;
    for (let i = 0; i < 60; i++) { const an = (i / 60) * Math.PI * 2, r1 = 96 * u, r2 = (i % 5 ? 102 : 108) * u; c.beginPath(); c.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); c.lineTo(cx + Math.cos(an) * r2, cy + Math.sin(an) * r2); c.stroke(); }
    c.strokeStyle = "#f2c64e"; c.lineWidth = 3 * u; c.lineCap = "round"; c.beginPath(); c.arc(cx, cy, 91 * u, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); c.stroke();
    glow(c, cx, cy, 220 * u, "255,190,100", 0.15);
    const flipT = 0.8, flipping = a.i > 0 && a.at < flipT, rot = flipping ? Math.PI * E(a.at / flipT) : 0;
    const f = flipping ? 1 : a.i > 0 ? cl((a.at - flipT) / Math.max(0.5, a.ad - flipT - 0.3), 0, 1) : cl(a.at / Math.max(0.5, a.ad - 0.3), 0, 1);
    const top = flipping ? 0 : 1 - f, bot = flipping ? 1 : f;
    c.save(); c.translate(cx, cy); c.rotate(rot);
    const bulb = (dir) => { c.beginPath(); c.moveTo(-W2, dir * H2); c.bezierCurveTo(-W2, dir * H2 * 0.4, -8 * u, dir * 14 * u, -6 * u, 0); c.lineTo(6 * u, 0); c.bezierCurveTo(8 * u, dir * 14 * u, W2, dir * H2 * 0.4, W2, dir * H2); c.closePath(); };
    c.fillStyle = "rgba(255,255,255,.06)"; bulb(-1); c.fill(); bulb(1); c.fill();
    c.save(); bulb(-1); c.clip(); c.fillStyle = "#e7b45a"; const ty = -H2 * top * 0.92; c.fillRect(-W2, ty, 2 * W2, -ty + 2); c.restore();
    c.save(); bulb(1); c.clip(); c.fillStyle = "#e7b45a"; const ph = H2 * bot * 0.92; c.beginPath(); c.moveTo(-W2, H2); c.lineTo(-W2, H2 - ph * 0.7); c.quadraticCurveTo(0, H2 - ph * 1.3, W2, H2 - ph * 0.7); c.lineTo(W2, H2); c.closePath(); c.fill(); c.restore();
    if (!flipping && top > 0.01) { c.strokeStyle = "#f0c46a"; c.lineWidth = 2.2 * u; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, H2 - H2 * bot * 0.85); c.stroke(); for (let i = 0; i < 5; i++) { const q = (t * 2.5 + i / 5) % 1; c.fillStyle = "#ffd98a"; c.fillRect(-1.2 * u + Math.sin(i * 3) * 1.5 * u, q * (H2 - H2 * bot * 0.85), 2.4 * u, 2.4 * u); } }
    c.strokeStyle = "rgba(255,240,210,.45)"; c.lineWidth = 2 * u; bulb(-1); c.stroke(); bulb(1); c.stroke();
    c.fillStyle = "#6b4423"; c.fillRect(-W2 - 18 * u, -H2 - 16 * u, 2 * W2 + 36 * u, 16 * u); c.fillRect(-W2 - 18 * u, H2, 2 * W2 + 36 * u, 16 * u);
    c.fillStyle = "#d8a84a"; c.fillRect(-W2 - 18 * u, -H2 - 2 * u, 2 * W2 + 36 * u, 3 * u); c.fillRect(-W2 - 18 * u, H2 - 1 * u, 2 * W2 + 36 * u, 3 * u);
    c.fillStyle = "#5a381c"; [-1, 1].forEach((d) => c.fillRect(d * (W2 + 8 * u) - 4 * u, -H2, 8 * u, 2 * H2));
    c.restore();
    dust(c, w, h, t, u, 26, "255,210,140", 17, false);
  };

  function leaf(c, s, col) { c.fillStyle = col; c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.75, -s * 0.2, 0, s); c.quadraticCurveTo(-s * 0.75, -s * 0.2, 0, -s); c.fill(); c.strokeStyle = "rgba(60,20,0,.35)"; c.lineWidth = s * 0.08; c.beginPath(); c.moveTo(0, -s * 0.9); c.lineTo(0, s * 1.15); c.stroke(); }
  S.daun = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#26110a"], [0.55, "#6e3018"], [1, "#c8702e"]]);
    glow(c, w * 0.7, h * 0.78, 520 * u, "255,180,100", 0.35);
    const hl = off("daunHill", w, h * 0.25, (o, W, H) => { ridge(o, W, H, H * 0.5, H * 0.18, 3.3, "#3a1a0e"); ridge(o, W, H, H * 0.8, H * 0.1, 5.5, "#1e0c06"); });
    c.drawImage(hl, 0, h * 0.75);
    const br = off("branch", 560 * u, 460 * u, (o, W, H) => {
      o.strokeStyle = "#1a0b05"; o.lineCap = "round";
      const seg = (x, y, an, len, wd, d) => {
        if (d > 5 || len < 10 * u) return;
        const x2 = x + Math.cos(an) * len, y2 = y + Math.sin(an) * len;
        o.lineWidth = wd; o.beginPath(); o.moveTo(x, y); o.quadraticCurveTo((x + x2) / 2, (y + y2) / 2 + len * 0.08, x2, y2); o.stroke();
        const ab = an + (0.3 - an) * 0.6;
        seg(x2, y2, ab - 0.45 + 0.2 * R(d * 7 + 1), len * 0.72, wd * 0.66, d + 1);
        seg(x2, y2, ab + 0.4 + 0.2 * R(d * 5 + 2), len * 0.62, wd * 0.6, d + 1);
        if (d >= 2) for (let k = 0; k < 3; k++) { o.save(); o.translate(x + (x2 - x) * (0.3 + 0.3 * k), y + (y2 - y) * (0.3 + 0.3 * k)); o.rotate(an + (k % 2 ? 1.1 : -1.1) + R(d * 13 + k + x) * 0.5); o.translate(0, 14 * u); leaf(o, 15 * u, ["#a8361a", "#c8582a", "#d88a2a", "#8a2a12"][(d + k) % 4]); o.restore(); }
      };
      seg(-10 * u, 40 * u, 0.28, 170 * u, 22 * u, 0);
    });
    c.save(); c.translate(0, 0); c.rotate(Math.sin(t * 0.5) * 0.01); c.drawImage(br, 0, 0); c.restore();
    const gust = E(a.at / 1.5) * 1;
    for (let i = 0; i < 26; i++) {
      const sp = (40 + 50 * R(i + 3)) * u, span = h + 120 * u, y = ((R(i + 9) * span + t * sp) % span) - 60 * u;
      const x = R(i) * w + Math.sin(t * (0.6 + R(i + 2)) + i) * 50 * u + gust * 90 * u * R(i + 11) + (y / h) * 40 * u;
      c.save(); c.translate(((x % (w + 40)) + w + 40) % (w + 40) - 20, y); c.rotate(t * (0.8 + R(i + 4)) * (i % 2 ? 1 : -1) + i); c.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(t * 1.4 + i)));
      leaf(c, (16 + 12 * R(i + 6)) * u, ["#b8401c", "#d8682a", "#e8a23a", "#9a2e14"][i % 4]); c.restore();
    }
  };

  S.sungai = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#1d3550"], [0.5, "#7a8aa0"], [0.62, "#e7b98a"], [1, "#e7b98a"]]);
    const hz = h * 0.56;
    glow(c, w * 0.5, hz - 20 * u, 420 * u, "255,220,170", 0.45);
    clouds(c, w, h, t, u, 3, 0.15, 0.4, 5, "255,230,220", 0.35, 71);
    const hl = off("sgHill", w, h - hz + 40 * u, (o, W, H) => { ridge(o, W, H, 50 * u, 30 * u, 1.9, "#4a6a4a"); ridge(o, W, H, 90 * u, 36 * u, 4.1, "#2e5236"); o.fillStyle = "#2e5236"; o.fillRect(0, 90 * u, W, H); });
    c.drawImage(hl, 0, hz - 40 * u);
    const pt = (s) => { const y = hz + 20 * u + s * s * (h - hz), x = w * 0.5 + Math.sin(s * 5.2 + 0.6) * w * 0.22 * s; return [x, y, (8 + 260 * s * s) * u]; };
    c.fillStyle = "#7fb2c8"; c.beginPath();
    for (let i = 0; i <= 40; i++) { const [x, y, r] = pt(i / 40); i ? c.lineTo(x - r, y) : c.moveTo(x - r, y); }
    for (let i = 40; i >= 0; i--) { const [x, y, r] = pt(i / 40); c.lineTo(x + r, y); }
    c.closePath(); const rg = c.createLinearGradient(0, hz, 0, h); rg.addColorStop(0, "#f2d6b0"); rg.addColorStop(0.3, "#8fb8c8"); rg.addColorStop(1, "#2f6f8a"); c.fillStyle = rg; c.fill();
    c.save(); c.clip(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 40; i++) { const s = ((R(i) + t * 0.035 * (0.7 + 0.6 * R(i + 1))) % 1), [x, y, r] = pt(s), dx = (R(i + 2) - 0.5) * 1.6 * r; c.fillStyle = "rgba(255,245,220," + (0.18 + 0.25 * Math.abs(Math.sin(t * 2 + i))).toFixed(3) + ")"; c.fillRect(x + dx - r * 0.12, y, r * 0.24, (1 + 3 * s) * u); }
    c.restore();
    const tr = off("trees", w, h, (o, W, H) => {
      for (let i = 0; i < 16; i++) {
        const s = 0.05 + 0.9 * R(i + 3), side = i % 2 ? 1 : -1, y = hz + 20 * u + s * s * (H - hz), x0 = W * 0.5 + Math.sin(s * 5.2 + 0.6) * W * 0.22 * s, r0 = (8 + 260 * s * s) * u, x = x0 + side * (r0 + (30 + 120 * R(i + 5)) * u * (0.4 + s)), sc = (0.25 + 1.1 * s) * u;
        o.fillStyle = "#3a2414"; o.fillRect(x - 4 * sc, y - 40 * sc, 8 * sc, 40 * sc);
        o.fillStyle = s > 0.5 ? "#1e3e26" : "#2e5a36"; [[0, -70], [-26, -52], [26, -52], [-12, -92], [14, -90]].forEach(([dx, dy]) => { o.beginPath(); o.arc(x + dx * sc, y + dy * sc, 30 * sc, 0, 7); o.fill(); });
      }
    });
    c.drawImage(tr, 0, 0);
    c.save(); c.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) glow(c, R(i + 80) * w, hz + R(i + 81) * (h - hz), 90 * u, "255,240,200", 0.05 + 0.08 * beat(a, 2)); c.restore();
  };

  const PAL = [["#0b1a3a", "#1d4e89", "#f2c64e", "#e76f51"], ["#140a2a", "#5b2a86", "#ff8fab", "#ffd6a5"], ["#04201e", "#0f6e62", "#9be7c4", "#f2e3b3"], ["#1a0e05", "#7a3b12", "#f2a65a", "#ffe8c2"], ["#0a0f1f", "#2a3d7a", "#8fb3ff", "#f6f1ff"]];
  S.sutra = (c, t, w, h, a, u) => {
    const pi = a.i % PAL.length, pj = (a.i + PAL.length - 1) % PAL.length, k = a.i > 0 ? IO(a.at / 2.4) : 1;
    const col = (n) => mix(PAL[pj][n], PAL[pi][n], k);
    sky(c, w, h, [[0, col(0)], [1, col(1)]]);
    c.save(); c.globalCompositeOperation = "lighter";
    for (let j = 0; j < 5; j++) {
      const yb = h * (0.25 + j * 0.16), th = (60 + 50 * R(j + 3)) * u, ph = j * 1.3;
      const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, j % 2 ? col(2) : col(3)); g.addColorStop(1, "rgba(255,255,255,0)");
      c.globalAlpha = 0.12 + 0.05 * Math.sin(t * 0.4 + j);
      c.fillStyle = g; c.beginPath();
      for (let x = 0; x <= w + 10; x += 10) { const y = yb + Math.sin(x * 0.004 / u + t * 0.35 + ph) * 90 * u + Math.sin(x * 0.011 / u - t * 0.25 + ph) * 30 * u; x ? c.lineTo(x, y) : c.moveTo(x, y); }
      for (let x = w + 10; x >= 0; x -= 10) { const y = yb + th + Math.sin(x * 0.0045 / u + t * 0.3 + ph + 0.8) * 90 * u + Math.sin(x * 0.012 / u - t * 0.2 + ph) * 26 * u; c.lineTo(x, y); }
      c.closePath(); c.fill();
    }
    c.restore();
    dust(c, w, h, t, u, 24, "255,255,255", 19, true);
    vign(c, w, h, 0.45);
  };

  S.rasi = (c, t, w, h, a, u) => {
    sky(c, w, h, [[0, "#030714"], [1, "#0c1838"]]);
    stars(c, w, h, t, 130, 1, 81, u, 0.8);
    const con = (i) => { const n = 6 + Math.floor(R(i * 11 + 1) * 3), P = []; for (let j = 0; j < n; j++) { const an = (j / n) * Math.PI * 2 + R(i * 11 + j + 2) * 0.8, r = (0.2 + 0.25 * R(i * 11 + j + 5)) * Math.min(w, h); P.push([w / 2 + Math.cos(an) * r * 1.05, h * 0.45 + Math.sin(an) * r * (w > h ? 0.75 : 1.25)]); } P.sort((p, q) => p[0] - q[0]); return P; };
    const draw = (P, d, al) => {
      if (al <= 0.01) return;
      c.strokeStyle = "rgba(242,210,140," + (0.55 * al).toFixed(3) + ")"; c.lineWidth = 1.6 * u; c.lineCap = "round";
      for (let j = 0; j < P.length - 1; j++) { const q = cl(d * (P.length - 1) - j, 0, 1); if (q <= 0) break; c.beginPath(); c.moveTo(P[j][0], P[j][1]); c.lineTo(lerp(P[j][0], P[j + 1][0], q), lerp(P[j][1], P[j + 1][1], q)); c.stroke(); }
      P.forEach((p, j) => { const q = E(d * (P.length - 1) - j + 1); if (q <= 0) return; c.save(); c.globalCompositeOperation = "lighter"; glow(c, p[0], p[1], 26 * u * q, "255,230,170", 0.5 * al); c.restore(); c.fillStyle = "rgba(255,250,230," + al.toFixed(3) + ")"; c.beginPath(); c.arc(p[0], p[1], 3.2 * u * q, 0, 7); c.fill(); });
    };
    if (a.i > 0) draw(con(a.i - 1), 1, 1 - E(a.at / 0.9));
    draw(con(a.i), E(a.at / 3), 1);
  };

  /* ================= daftar ================= */
  const MOT = [
    ["bulan", "Bulan sabit", "malam", "Bintang jatuh tiap ayat"],
    ["lentera", "Lentera", "malam cahaya", "Satu lentera menyala tiap ayat"],
    ["masjid", "Siluet masjid", "masjid", "Senja berganti malam"],
    ["kubah", "Mihrab", "masjid cahaya", "Lengkung emas dan lampu gantung"],
    ["geometri", "Pola bintang", "geometri", "Kilau menyebar tiap ayat"],
    ["pelita", "Pelita", "cahaya", "Cahaya di atas cahaya"],
    ["nur", "Cahaya turun", "cahaya", "Berkas cahaya dari langit"],
    ["jampasir", "Jam pasir", "waktu", "Berbalik tiap ayat"],
    ["fajar", "Fajar", "alam cahaya", "Matahari terbit sepanjang video"],
    ["ombak", "Laut malam", "alam malam", "Pantulan bulan di ombak"],
    ["hujan", "Hujan teduh", "alam", "Rintik dan riak air"],
    ["gurun", "Gurun berbintang", "alam malam", "Bima Sakti di atas bukit pasir"],
    ["gunung", "Gunung berkabut", "alam", "Kabut di lapisan gunung"],
    ["hutan", "Hutan pinus", "alam", "Sinar pagi di sela pohon"],
    ["awan", "Di atas awan", "alam cahaya", "Lautan awan keemasan"],
    ["sungai", "Sungai", "alam", "Air mengalir di lembah"],
    ["daun", "Daun gugur", "alam", "Angin berembus tiap ayat"],
    ["aurora", "Aurora", "malam", "Tirai cahaya di langit kutub"],
    ["galaksi", "Galaksi", "malam", "Pusaran bintang perlahan"],
    ["rasi", "Rasi bintang", "malam geometri", "Rasi baru tiap ayat"],
    ["sutra", "Gelombang sutra", "geometri", "Warna berganti tiap ayat"],
  ].map(([id, n, tg, d]) => ({ id, n, tg, d }));
  const MOF = [["", "Semua"], ["malam", "Malam"], ["cahaya", "Cahaya"], ["alam", "Alam"], ["masjid", "Masjid"], ["geometri", "Geometri"]];
  // saran latar per surah (tema yang terkait isi atau nama surah)
  const SUG = { 1: "geometri", 2: "kubah", 3: "kubah", 6: "daun", 10: "ombak", 11: "ombak", 12: "gurun", 13: "hujan", 14: "pelita", 15: "galaksi", 16: "sungai", 17: "bulan", 18: "gurun", 19: "fajar", 20: "gunung", 21: "galaksi", 24: "pelita", 25: "hujan", 30: "hujan", 32: "nur", 36: "bulan", 41: "galaksi", 47: "sungai", 50: "hujan", 51: "awan", 52: "gunung", 53: "rasi", 54: "bulan", 55: "sungai", 56: "galaksi", 57: "nur", 67: "galaksi", 71: "hujan", 73: "lentera", 76: "sungai", 77: "awan", 78: "gunung", 79: "galaksi", 81: "galaksi", 82: "rasi", 84: "masjid", 85: "rasi", 86: "rasi", 87: "fajar", 88: "gunung", 89: "fajar", 91: "fajar", 92: "bulan", 93: "fajar", 94: "fajar", 95: "gunung", 96: "nur", 97: "lentera", 99: "gurun", 100: "gurun", 101: "gurun", 103: "jampasir", 105: "gurun", 106: "kubah", 108: "sungai", 110: "masjid", 112: "geometri", 113: "fajar", 114: "lentera" };
  const ROT = ["bulan", "masjid", "lentera", "nur", "geometri", "kubah", "pelita", "rasi"];
  function moSug(n) { return SUG[n] || ROT[(n || 1) % ROT.length]; }
  function moDraw(c, id, t, w, h, a) {
    const f = S[id]; if (!f) return false;
    const u = Math.min(w, h) / 720;
    a = a || { i: 0, at: t, ad: 8, n: 0, gp: 0.5 };
    c.save(); try { f(c, t, w, h, a, u); } catch (e) { c.restore(); c.save(); c.fillStyle = "#0b1020"; c.fillRect(0, 0, w, h); } c.restore();
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.setLineDash([]);
    return true;
  }
  window.MOT = MOT; window.MOF = MOF; window.moDraw = moDraw; window.moSug = moSug;
})();
