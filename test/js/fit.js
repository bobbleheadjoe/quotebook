// Every quote, in the sidebar and as a main tab, with no sidebars, the left one, and both, at the window's
// current size (shot.mjs and fit.mjs set 1204 x 642). Nothing may stick out of its pane, sit under the status bar,
// or use text under 13px. A quote is always shown whole: when the pane is too short for the card, the pane
// scrolls as a whole, and scrolled to the bottom the credit is clear of the status bar. The day on the top line
// must fit beside the buttons on one line.
const p = app.plugins.plugins['quotebook']; const lib = p.library; const { workspace } = app;
if (lib.__quoteFor) lib.quoteFor = lib.__quoteFor;
const real = lib.quoteFor.bind(lib);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const today = p.today();
const all = [real(today), ...lib.others(today)];
const out = { window: [window.innerWidth, window.innerHeight], quotes: all.length, layouts: [], bad: [] };
const status = document.querySelector('.status-bar')?.getBoundingClientRect();
const place = async (where, left, right) => {
  const roots = []; workspace.iterateRootLeaves((l) => roots.push(l));
  let main = roots.find((l) => l.view.getViewType() !== 'quotebook') ?? roots[0] ?? workspace.getLeaf('tab');
  for (const l of roots) if (l !== main) l.detach();
  let q = workspace.getLeavesOfType('quotebook')[0];
  if (where === 'tab') {
    if (q && q.getRoot() !== workspace.rootSplit) { q.detach(); q = null; }
    if (!q) { q = main; await q.setViewState({ type: 'quotebook', active: true }); }
  } else {
    if (q && q.getRoot() !== workspace.rightSplit) { q.detach(); q = null; }
    if (!q) { q = workspace.getRightLeaf(false); await q.setViewState({ type: 'quotebook', active: true }); }
    if (main.view.getViewType() === 'quotebook') await main.setViewState({ type: 'empty' });
  }
  left ? workspace.leftSplit.expand() : workspace.leftSplit.collapse();
  right || where === 'sidebar' ? workspace.rightSplit.expand() : workspace.rightSplit.collapse();
  workspace.revealLeaf(q); await wait(600);
  return q;
};
for (const [where, left, right] of [['sidebar', false, true], ['sidebar', true, true], ['tab', false, false], ['tab', true, false], ['tab', true, true]]) {
  const leaf = await place(where, left, right);
  const view = leaf.view.contentEl; const pane = view.getBoundingClientRect();
  const card = [...p.cards].find((c) => view.contains(c.el));
  const row = { where, left, right, pane: [Math.round(pane.width), Math.round(pane.height)], tight: 0, scroll: 0, scrollOver340: 0, longestThatFits: 0, shortestThatScrolls: 9999, textPx: null, smallestPx: 99, tallest: 0 };
  for (const q of all) {
    lib.quoteFor = () => q; card.browsing = null; card.render();
    view.scrollTop = 0;
    const el = card.el; const r = el.getBoundingClientRect(); const foot = el.querySelector('.qb-foot').getBoundingClientRect();
    const scrolls = view.scrollHeight - view.clientHeight > 1;
    const sizes = [...el.querySelectorAll('.qb-eyebrow, .qb-text, .qb-author, .qb-source .qb-name, .qb-page, .qb-btn')].filter((x) => x.offsetParent !== null).map((x) => parseFloat(getComputedStyle(x).fontSize));
    row.textPx = parseFloat(getComputedStyle(el.querySelector('.qb-text')).fontSize);
    row.smallestPx = Math.min(row.smallestPx, ...sizes);
    row.tallest = Math.max(row.tallest, Math.round(r.height));
    if (scrolls) { row.scroll++; if (q.text.length > 340) row.scrollOver340++; row.shortestThatScrolls = Math.min(row.shortestThatScrolls, q.text.length); } else row.longestThatFits = Math.max(row.longestThatFits, q.text.length);
    const problems = [];
    if (r.left < pane.left - 0.5 || r.right > pane.right + 0.5 || r.top < pane.top - 0.5) problems.push('card sticks out of its pane');
    if (!scrolls && r.bottom > pane.bottom + 0.5) problems.push('card cut off with no way to scroll');
    if (foot.bottom > r.bottom + 0.5 || foot.top < r.top) problems.push('credit or buttons outside the card');
    const head = el.querySelector('.qb-head'), eb = el.querySelector('.qb-eyebrow');
    if (head && head.getBoundingClientRect().height > 34) problems.push('top line wraps');
    if (eb && eb.scrollWidth > eb.clientWidth + 1) problems.push('the day is cut off');
    view.scrollTop = view.scrollHeight;
    const footEnd = el.querySelector('.qb-foot').getBoundingClientRect();
    if (status && footEnd.bottom > status.top && footEnd.right > status.left && pane.bottom > status.top) problems.push('under the status bar');
    view.scrollTop = 0;
    if (el.scrollWidth > el.clientWidth + 1 || view.scrollWidth > view.clientWidth + 1) problems.push('sideways overflow');
    if (Math.min(...sizes) < 13) problems.push('text under 13px');
    for (const b of el.querySelectorAll('.qb-btn')) { const br = b.getBoundingClientRect(); if (br.right > r.right + 0.5 || br.bottom > r.bottom + 0.5) problems.push('a button sticks out'); }
    if (problems.length) out.bad.push({ where, left, right, chars: q.text.length, problems: [...new Set(problems)] });
  }
  out.layouts.push(row);
}
await place('sidebar', true, true); // leave the Quotebook where it lives
lib.quoteFor = real; for (const c of p.cards) c.render();
out.bad = out.bad.slice(0, 12).concat(out.bad.length > 12 ? [{ more: out.bad.length - 12 }] : []);
return out;
