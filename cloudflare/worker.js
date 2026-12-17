// Versi Cloudflare dari ayatreels.biz.id.
// Halaman dan gambar dikirim langsung oleh Cloudflare (folder public, hasil build.mjs) tanpa lewat file ini.
// File ini hanya menjalankan /api/* memakai fungsi yang sama dengan Vercel, lewat req/res tiruan.
import get from "../api/get.js";
import promo from "../api/promo.js";
import daftar from "../api/daftar.js";
import admin from "../api/_admin.js";
import qris from "../api/qris.js";

const API = { "/api/get": get, "/api/promo": promo, "/api/daftar": daftar, "/api/admin": admin, "/api/qris": qris, "/api/qris-hook": qris };
const CACHED = ["/api/get", "/api/promo"]; // publik, boleh disimpan sementara sesuai s-maxage

const fail = (status, error) => Response.json({ error }, { status });

async function run(fn, request, url) {
  const headers = Object.fromEntries(request.headers);
  // Alamat IP asli pengunjung (dipakai untuk mencocokkan pendaftaran dengan iklan).
  headers["x-forwarded-for"] = request.headers.get("cf-connecting-ip") || "";
  const req = {
    method: request.method, headers, url: url.pathname + url.search,
    query: Object.fromEntries(url.searchParams),
    body: request.method === "POST" ? await request.text() : undefined
  };
  const h = new Headers();
  let status = 200, body = null;
  const res = {
    setHeader(k, v) { h.set(k, v); return res; },
    status(c) { status = c; return res; },
    json(o) { h.set("Content-Type", "application/json; charset=utf-8"); body = JSON.stringify(o); return res; },
    send(b) { if (!h.has("Content-Type")) h.set("Content-Type", "text/plain; charset=utf-8"); body = b; return res; }
  };
  await fn(req, res);
  if (!h.has("Cache-Control")) h.set("Cache-Control", "no-store");
  return new Response(body, { status, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const fn = Object.hasOwn(API, url.pathname) ? API[url.pathname] : null;
    if (!fn) return new Response("Halaman tidak ditemukan.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    if (Number(request.headers.get("content-length") || 0) > 1e6) return fail(413, "Data terlalu besar.");
    try {
      if (request.method !== "GET" || !CACHED.includes(url.pathname)) return await run(fn, request, url);
      // Kunci cache tanpa header login, supaya audio yang sama tidak diambil berulang.
      const key = new Request(url.toString());
      const hit = await caches.default.match(key);
      if (hit) return hit;
      const r = await run(fn, request, url);
      if (r.status === 200 && /s-maxage/.test(r.headers.get("Cache-Control"))) ctx.waitUntil(caches.default.put(key, r.clone()));
      return r;
    } catch (e) {
      console.error(url.pathname, e);
      return fail(500, "Kesalahan server.");
    }
  }
};
