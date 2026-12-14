// node test/flow.mjs <port> <flow.js> : run a flow (an async body that returns [{ name, ok, detail }]) in the
// hidden Obsidian window and print each check. Exits 1 if any check failed.
import fs from "node:fs";
const [port, file] = process.argv.slice(2);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find((t) => t.type === "page" && t.url.includes("index.html")) ?? targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
const prelude = `const out = []; const check = (name, ok, detail) => out.push({ name, ok: !!ok, detail: ok ? undefined : detail });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(60); } return false; };
const p = app.plugins.plugins['quotebook']; const lib = p.library;
const show = (s) => s.replace(/\\.\\.\\./g, '…').replace(/(^|[\\s([{—–-])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\\s([{—–“])'/g, '$1‘').replace(/'/g, '’').replace(/(\\D) - (?=\\D)/g, '$1 – ');
`;
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async () => { ${prelude}\n${fs.readFileSync(file, "utf8")}\nreturn out; })()`, awaitPromise: true, returnByValue: true } }));
const msg = await new Promise((r) => ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m); }));
ws.close();
const res = msg.result;
if (res.exceptionDetails) { console.log("EXCEPTION: " + (res.exceptionDetails.exception?.description ?? res.exceptionDetails.text)); process.exit(1); }
let bad = 0;
for (const c of res.result.value) { console.log((c.ok ? "✔ " : "✘ ") + c.name + (c.ok ? "" : "\n    " + JSON.stringify(c.detail))); if (!c.ok) bad++; }
console.log(`${res.result.value.length - bad} of ${res.result.value.length} checks passed`);
process.exit(bad ? 1 : 0);
