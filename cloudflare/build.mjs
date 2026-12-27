// Menyalin hanya file web yang memang untuk publik ke cloudflare/public (bukan SQL, catatan, atau kode server).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, ".."), out = path.join(here, "public");
const PUBLIC = /\.(html|png|jpg|jpeg|webp|svg|ico|xml|txt|webmanifest)$/i;

fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) fs.rmSync(path.join(out, f), { recursive: true });
const files = fs.readdirSync(root).filter(f => PUBLIC.test(f));
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const d of ["js", "fonts", ".well-known"]) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });
fs.copyFileSync(path.join(here, "_headers"), path.join(out, "_headers"));
console.log("Disalin: " + files.join(", ") + ", js/, fonts/");
