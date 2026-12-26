// Setup for test/shot.mjs. ARGS: { theme, note, mode, left, right, where: "sidebar"|"tab", quote, browse, empty, hover, today }
if (ARGS.theme !== 'keep') app.changeTheme(ARGS.theme ?? 'obsidian');
const p = app.plugins.plugins['quotebook'];
if (ARGS.today) p.today = () => ARGS.today; // the pictures' own date
const { workspace } = app;
const roots = []; workspace.iterateRootLeaves((l) => roots.push(l));
let main = roots.find((l) => l.view.getViewType() !== 'quotebook') ?? workspace.getLeaf('tab');
for (const l of roots) if (l !== main) l.detach();
let q = workspace.getLeavesOfType('quotebook')[0];
if ((ARGS.where ?? 'sidebar') === 'tab') {
  if (q && q.getRoot() !== workspace.rootSplit) { q.detach(); q = null; }
  if (!q) { q = main; await q.setViewState({ type: 'quotebook', active: true }); }
} else {
  if (q && q.getRoot() !== workspace.rightSplit) { q.detach(); q = null; }
  if (!q) { q = workspace.getRightLeaf(false); await q.setViewState({ type: 'quotebook', active: true }); }
  if (main.view.getViewType() === 'quotebook') { main.detach(); main = workspace.getLeaf('tab'); }
  const f = app.vault.getAbstractFileByPath(ARGS.note ?? 'Home.md');
  if (f) await main.openFile(f, { state: { mode: ARGS.mode ?? 'preview' } });
  else await main.setViewState({ type: 'empty' });
}
(ARGS.left ?? true) ? workspace.leftSplit.expand() : workspace.leftSplit.collapse();
(ARGS.right ?? true) ? workspace.rightSplit.expand() : workspace.rightSplit.collapse();
if (q.getRoot() === workspace.rightSplit && (ARGS.right ?? true)) workspace.revealLeaf(q);
await new Promise((r) => setTimeout(r, 700));
// ARGS.quote pins a quote as the day's own (for screenshots); ARGS.browse shows it as one "Another" landed on.
const lib = p.library;
lib.__quoteFor ??= lib.quoteFor;
lib.quoteFor = lib.__quoteFor;
const all = [lib.quoteFor(p.today()), ...lib.others(p.today())];
const find = (words) => all.find((x) => x && x.text.includes(words));
if (ARGS.quote) { const hit = find(ARGS.quote); if (hit) lib.quoteFor = () => hit; }
if (ARGS.empty) lib.quoteFor = () => null;
let shown = null;
for (const card of p.cards) {
  card.browsing = ARGS.browse ? (find(ARGS.browse)?.key ?? null) : null;
  card.render();
  shown = card.current();
}
// ARGS.hover shows a note card as it is with the pointer on it (the hidden window has no pointer)
if (ARGS.hover) document.querySelectorAll('.qb-block .qb-actions').forEach((x) => { x.style.opacity = '1'; });
document.activeElement?.blur?.();
await new Promise((r) => setTimeout(r, 300));
return { shown: shown && [shown.text.length, shown.author, shown.book], cards: p.cards.size };
