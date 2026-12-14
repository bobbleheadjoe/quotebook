// node test/fit.mjs <port> : size the hidden window to 1204 x 642 (W, H change that) and run test/js/fit.js.
import fs from "node:fs";
const [port] = process.argv.slice(2);
const W = Number(process.env.W ?? 1204), H = Number(process.env.H ?? 642);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find((t) => t.type === "page" && t.url.includes("index.html")) ?? targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const ev = (expr) => new Promise((res) => { const my = ++id; const h = (e) => { const m = JSON.parse(e.data); if (m.id === my) { ws.removeEventListener("message", h); res(m.result); } }; ws.addEventListener("message", h); ws.send(JSON.stringify({ id: my, method: "Runtime.evaluate", params: { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true } })); });
await ev(`const w = window.require('@electron/remote').getCurrentWindow(); w.setSize(${W}, ${H}); w.setOpacity(0.01); await new Promise((r) => setTimeout(r, 400)); return 1;`);
const r = await ev(fs.readFileSync(new URL("./js/fit.js", import.meta.url), "utf8"));
await ev(`window.require('@electron/remote').getCurrentWindow().setOpacity(0); return 1;`);
ws.close();
if (r.exceptionDetails) { console.log("EXCEPTION: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)); process.exit(1); }
const v = r.result.value;
console.log(`window ${v.window.join(" x ")}, ${v.quotes} quotes`);
for (const l of v.layouts) console.log(`${l.where.padEnd(7)} left ${l.left ? "open  " : "closed"} right ${l.right ? "open  " : "closed"} pane ${l.pane.join("x").padEnd(8)} quote text ${l.textPx}px, smallest text ${l.smallestPx}px, tallest card ${l.tallest}px, ${l.tight} closed up, ${l.scroll} scroll (${l.scrollOver340} of them over 340 characters; longest that fits ${l.longestThatFits}, shortest that scrolls ${l.shortestThatScrolls === 9999 ? "none" : l.shortestThatScrolls})`);
console.log(v.bad.length ? "BAD:\n" + JSON.stringify(v.bad, null, 1) : "bad: none");
process.exit(v.bad.length ? 1 : 0);
