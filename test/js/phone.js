// Run after app.emulateMobile(true) and hide.js, with the window at 390 x 800 (W=390 H=800 node test/shot.mjs …).
// ARGS: { part: "drawer" | "note", quote }
const p = app.plugins.plugins['quotebook']; const lib = p.library; const { workspace, vault } = app;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await new Promise((r) => workspace.onLayoutReady(r)); // right after the reload the drawers can't be opened yet
for (let i = 0; i < 40 && !lib.scanned; i++) await wait(250);
lib.__quoteFor ??= lib.quoteFor; lib.quoteFor = lib.__quoteFor;
const all = [lib.quoteFor(p.today()), ...lib.others(p.today())];
if (ARGS.quote) { const hit = all.find((x) => x.text.includes(ARGS.quote)); if (hit) lib.quoteFor = () => hit; }
const main = workspace.getLeaf(false);
await main.openFile(vault.getAbstractFileByPath('Home.md'), { state: { mode: 'preview' } });
if (ARGS.part === 'drawer') { await p.open(); await wait(700); } else { workspace.rightSplit.collapse(); workspace.leftSplit.collapse(); await wait(500); }
for (const c of p.cards) c.render();
await wait(300);
const out = { isMobile: app.isMobile, body: document.body.className.match(/is-(mobile|phone|tablet)/g), window: [innerWidth, innerHeight], cards: [] , errors: window.__qbErrors ?? null };
for (const c of p.cards) {
  const el = c.el; if (el.offsetParent === null) continue;
  const r = el.getBoundingClientRect(); const pane = (el.closest('.qb-view') ?? el.closest('.markdown-preview-view') ?? document.body).getBoundingClientRect();
  const sizes = [...el.querySelectorAll('.qb-eyebrow, .qb-text, .qb-author, .qb-source .qb-name, .qb-page, .qb-btn-label')].filter((x) => x.offsetParent !== null).map((x) => parseFloat(getComputedStyle(x).fontSize));
  const actions = el.querySelector('.qb-actions');
  out.cards.push({ where: el.closest('.qb-view') ? 'view' : 'note', width: Math.round(r.width), height: Math.round(r.height), insidePane: r.left >= pane.left - 0.5 && r.right <= pane.right + 0.5, sideways: el.scrollWidth > el.clientWidth + 1, tight: el.classList.contains('qb-tight'), textPx: parseFloat(getComputedStyle(el.querySelector('.qb-text')).fontSize), smallestPx: Math.min(...sizes), buttonsVisible: actions ? getComputedStyle(actions).opacity : null, buttons: [...el.querySelectorAll('.qb-btn')].map((b) => [b.getAttribute('aria-label'), Math.round(b.getBoundingClientRect().height)]) });
}
return out;
