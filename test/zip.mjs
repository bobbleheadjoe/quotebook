// node test/zip.mjs : dist/quotebook-<version>.zip holding quotebook/main.js, manifest.json and styles.css.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const { version, id } = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "quotebook-zip-"));
fs.mkdirSync(path.join(tmp, id));
for (const f of ["main.js", "manifest.json", "styles.css"]) fs.copyFileSync(path.join(root, f), path.join(tmp, id, f));
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
const out = path.join(root, "dist", `${id}-${version}.zip`);
fs.rmSync(out, { force: true });
execFileSync("zip", ["-r", "-X", "-q", out, id], { cwd: tmp });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(out);
