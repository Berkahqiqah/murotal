/* Pembantu worker.js: satu inti prosesor tambahan. Diadaptasi dari contoh resmi tinyasr (web/index.html, Apache 2.0). */
onmessage = ev => {
  const w = ev.data, e = new WebAssembly.Instance(w.mod, { env: { memory: w.memory, now: () => performance.now() / 1000, parallel_for: () => { throw new Error("bersarang"); } } }).exports;
  e.__stack_pointer.value = w.top; e.__wasm_init_tls(w.tls); postMessage("siap");
  const ctl = w.ctl, kerja = e.tinyasr_web_task; let lihat = 0;
  for (;;) {
    for (let k = 0; Atomics.load(ctl, 0) === lihat; k++) if (k > 2000) Atomics.wait(ctl, 0, lihat);
    lihat = Atomics.load(ctl, 0); const n = ctl[1], t = ctl[4], c = ctl[5];
    for (;;) { const i = Atomics.add(ctl, 2, 1); if (i >= n) break; kerja(t, c, i); }
    Atomics.add(ctl, 3, 1); Atomics.notify(ctl, 3);
  }
};
