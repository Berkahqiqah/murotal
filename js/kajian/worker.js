/* Subtitle Kajian: mengubah suara jadi teks, di perangkat pengguna sendiri (rekaman tidak dikirim ke mana pun).
   Pesan masuk : {wasm, mt, inti, vad, model, lang, file, a, b} atau {..., pcm, t0} bila browser tidak punya AudioDecoder.
   Pesan keluar: {kata:[{text,start,end}]}, {maju:0..1}, {selesai:1}, {gagal:"kode", pesan}. */
import { Input, ALL_FORMATS, BlobSource, AudioSampleSink } from "./mediabunny.min.mjs";
const SR = 16000;
let x, MEM, H = 0;
const mem = () => new Uint8Array(MEM.buffer), now = () => performance.now() / 1000;
/* Beberapa inti sekaligus bila browser mengizinkan (diadaptasi dari contoh resmi tinyasr, Apache 2.0); kalau gagal, satu inti. */
async function mulai(m) {
  if (m.mt && m.inti > 1) {
    const P = []; let tm, u;
    try {
      MEM = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
      const ctl = new Int32Array(new SharedArrayBuffer(64)), mod = await WebAssembly.compile(m.mt); let kerja;
      const parallel_for = (n, t, c) => { ctl[1] = n; ctl[4] = t; ctl[5] = c; Atomics.store(ctl, 2, 0); Atomics.store(ctl, 3, 0); Atomics.add(ctl, 0, 1); Atomics.notify(ctl, 0);
        for (;;) { const i = Atomics.add(ctl, 2, 1); if (i >= n) break; kerja(t, c, i); }
        for (let k = 0, d; (d = Atomics.load(ctl, 3)) < H; k++) if (k > 2000) Atomics.wait(ctl, 3, d, 1); };
      const e = new WebAssembly.Instance(mod, { env: { memory: MEM, now, parallel_for } }).exports, ST = 1 << 20; kerja = e.tinyasr_web_task;
      u = URL.createObjectURL(new Blob([await (await fetch("./bantu.js?v=1")).text()], { type: "text/javascript" })); /* worker di dalam worker dari alamat biasa ditolak sebagian browser */
      await new Promise((ya, no) => { let n = 0; tm = setTimeout(() => no(new Error("lama")), 10000);
        for (let k = 1; k < m.inti; k++) { const w = new Worker(u); P.push(w); w.onerror = v => { v.preventDefault(); no(new Error("pembantu: " + v.message)); }; w.onmessage = () => { if (++n === m.inti - 1) ya(); };
          w.postMessage({ mod, memory: MEM, ctl, top: e.tinyasr_alloc(ST) + ST, tls: e.tinyasr_alloc(e.__tls_size.value) }); } });
      H = P.length; clearTimeout(tm); URL.revokeObjectURL(u); return e;
    } catch (er) { clearTimeout(tm); P.forEach(w => w.terminate()); H = 0; if (u) URL.revokeObjectURL(u); console.warn("kajian: satu inti", er); }
  }
  const e = (await WebAssembly.instantiate(m.wasm, { env: { now } })).instance.exports; MEM = e.memory; return e;
}
const put = b => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return p; };
const str = p => { const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };

/* ubah ke mono 16 kHz sedikit demi sedikit, supaya rekaman panjang tidak memenuhi memori */
function resampler(sr) {
  const r = sr / SR, c = Math.min(1, 1 / r) * .95, H = Math.ceil(12 * Math.max(1, r)), P = 160, T = [];
  for (let q = 0; q <= P; q++) { const t = new Float32Array(2 * H); let s = 0;
    for (let i = 0; i < 2 * H; i++) { const d = i - H + 1 - q / P, w = Math.abs(d) >= H ? 0 : .5 + .5 * Math.cos(Math.PI * d / H); t[i] = (d ? Math.sin(Math.PI * c * d) / (Math.PI * d) : c) * w; s += t[i]; }
    for (let i = 0; i < 2 * H; i++) t[i] /= s; T.push(t); }
  let buf = new Float32Array(H - 1), pos = H - 1;
  return a => {
    const n = new Float32Array(buf.length + a.length); n.set(buf); n.set(a, buf.length);
    const out = new Float32Array(Math.max(0, Math.ceil((n.length - H - pos) / r) + 1)); let k = 0;
    while (pos + H < n.length) { const i = Math.floor(pos), t = T[Math.round((pos - i) * P)], o = i - H + 1; let s = 0; for (let j = 0; j < t.length; j++) s += n[o + j] * t[j]; out[k++] = s; pos += r; }
    const cut = Math.max(0, Math.floor(pos) - H + 1); buf = n.slice(cut); pos -= cut;
    return out.subarray(0, k);
  };
}

/* dua kanal digabung; kalau keduanya berlawanan (saling menghapus), pakai kanal yang lebih keras */
function gabung([l, r]) {
  if (!r) return l; const m = new Float32Array(l.length); let el = 0, er = 0, em = 0;
  for (let i = 0; i < l.length; i++) { m[i] = (l[i] + r[i]) / 2; el += l[i] * l[i]; er += r[i] * r[i]; em += m[i] * m[i]; }
  return em < .12 * Math.max(el, er) ? (el > er ? l : r) : m;
}

onmessage = async ev => {
  const m = ev.data;
  try {
    x = await mulai(m);
    const err = x.tinyasr_alloc(512); mem()[err] = 0;
    const a = new Uint8Array(m.model), v = new Uint8Array(m.vad), pa = put(a), pv = put(v);
    const M = x.tinyasr_load(pa, a.length, pv, v.length, err, 512);
    if (!M) throw Object.assign(new Error(str(err)), { kode: "mesin" });
    if (H) x.tinyasr_set_parallel_for(M, x.tinyasr_web_parallel_for(), 0, H + 1);
    x.tinyasr_dealloc(pa, a.length); x.tinyasr_dealloc(pv, v.length); m.model = m.vad = m.wasm = m.mt = null;
    const F = x.tinyasr_file_new(M, put(new TextEncoder().encode(m.lang + "\0")), 0, err, 512);
    if (!F) throw Object.assign(new Error(str(err)), { kode: "mesin" });
    let t0 = m.t0 || 0;
    const tot = m.b - m.a;
    const ambil = () => { for (let r; (r = x.tinyasr_file_next(F));) { const kata = JSON.parse(str(r)).filter(w => w.text.trim()).map(w => ({ text: w.text.trim(), start: w.start + t0, end: w.end + t0 })); if (kata.length) postMessage({ kata }); }
      postMessage({ maju: Math.max(0, Math.min(1, x.tinyasr_file_position(F) / tot)) }); };
    let sisa = [], ns = 0;
    const kirim = (c, habis) => { if (c.length) { sisa.push(c); ns += c.length; }
      if (ns < SR * 2 && !habis || !ns) return;
      const p = x.tinyasr_alloc(ns * 4), f = new Float32Array(MEM.buffer, p, ns); let o = 0; for (const s of sisa) { f.set(s, o); o += s.length; }
      x.tinyasr_file_push(F, p, ns); x.tinyasr_dealloc(p, ns * 4); sisa = []; ns = 0; ambil(); };
    if (m.pcm) for (let o = 0; o < m.pcm.length; o += SR * 5) kirim(m.pcm.subarray(o, o + SR * 5));
    else {
      const inp = new Input({ source: new BlobSource(m.file), formats: ALL_FORMATS }), tr = await inp.getPrimaryAudioTrack();
      if (!tr) throw Object.assign(new Error("tanpa suara"), { kode: "bisu" });
      if (!await tr.canDecode()) throw Object.assign(new Error("format suara"), { kode: "format" });
      let rs, sr = 0, first = true;
      for await (const s of new AudioSampleSink(tr).samples(m.a, m.b)) {
        if (first) { t0 = s.timestamp; first = false; }
        if (s.sampleRate !== sr) { sr = s.sampleRate; rs = resampler(sr); }
        const n = s.numberOfFrames, K = [];
        for (let c = 0; c < Math.min(2, s.numberOfChannels); c++) { const t = new Float32Array(n); s.copyTo(t, { planeIndex: c, format: "f32-planar" }); K.push(t); }
        const mono = gabung(K);
        s.close(); kirim(rs(mono));
      }
      if (rs) kirim(rs(new Float32Array(400)));
    }
    kirim(new Float32Array(0), true);
    x.tinyasr_file_finish(F); ambil(); postMessage({ selesai: 1 });
  } catch (e) { postMessage({ gagal: e.kode || "lain", pesan: String(e && e.message || e).slice(0, 200) }); }
};
