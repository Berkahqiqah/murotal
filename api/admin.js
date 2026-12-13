// api/admin.js - pintu masuk Vercel. Logikanya ada di api/_admin.js (dipakai bersama versi Cloudflare).
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || "aditya.rizal.752@gmail.com";
module.exports = require("./_admin.js");
