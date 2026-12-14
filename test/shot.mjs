// node test/shot.mjs <port> <out.png> [setup.js] : run setup.js in Obsidian's window (an async body), then save
// a screenshot of the window at 1204 x 642 (a small screencast window). Writes <out>.png at the screen's own
// pixel density and <out>@1x.png at the size it is on screen; judge text size on the @1x one.
// ARGS='{"quote":"Foresee"}' is handed to setup.js as ARGS. W and H change the window size.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const [port, out, setup] = process.argv.slice(2);
const W = Number(process.env.W ?? 1204), H = Number(process.env.H ?? 642);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find((t) => t.type === "page" && t.url.includes("index.html")) ?? targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const call = (method, params) => new Promise((res) => { const my = ++id; const h = (e) => { const m = JSON.parse(e.data); if (m.id === my) { ws.removeEventListener("message", h); res(m.result); } }; ws.addEventListener("message", h); ws.send(JSON.stringify({ id: my, method, params })); });
const ev = async (expr) => { const r = await call("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
try {
  await ev(`const w = window.require('@electron/remote').getCurrentWindow(); w.setSize(${W}, ${H}); w.setOpacity(0.01); return 1;`);
  if (setup) { const got = await ev(`const ARGS = ${process.env.ARGS ?? "{}"};\n` + fs.readFileSync(setup, "utf8")); if (got !== undefined && got !== 1) console.log(JSON.stringify(got)); }
  await new Promise((r) => setTimeout(r, Number(process.env.WAIT ?? 600)));
  const s = await call("Page.captureScreenshot", { format: "png" });
  fs.mkdirSync(out.replace(/\/[^/]*$/, "") || ".", { recursive: true });
  const file = out.replace(/\.png$/, "") + ".png";
  fs.writeFileSync(file, Buffer.from(s.data, "base64"));
  const one = file.replace(/\.png$/, "@1x.png");
  execFileSync("sips", ["-z", String(H), String(W), file, "--out", one], { stdio: "ignore" });
  console.log(file);
} finally {
  await ev(`window.require('@electron/remote').getCurrentWindow().setOpacity(0); return 1;`);
  ws.close();
}
