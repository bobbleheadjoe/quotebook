for (let i = 0; i < 60 && !(window.app && app.workspace); i++) await new Promise((r) => setTimeout(r, 500));
await new Promise((r) => app.workspace.onLayoutReady(r));
if (!app.plugins.isEnabled()) await app.plugins.setEnable(true);
for (let i = 0; i < 60 && !app.plugins.plugins['quotebook']; i++) await new Promise((r) => setTimeout(r, 500));
document.querySelectorAll('.modal-container .modal-header-button, .modal-container .modal-close-button').forEach((b) => b.click());
await new Promise((r) => setTimeout(r, 300));
document.querySelectorAll('.modal-container').forEach((m) => m.remove());
const p = app.plugins.plugins['quotebook'];
for (let i = 0; i < 40 && !p?.library?.scanned; i++) await new Promise((r) => setTimeout(r, 250));
const leaf = app.workspace.getLeavesOfType('quotebook')[0];
return {
  vault: app.vault.getName(), version: window.require('electron').ipcRenderer.sendSync('version'), loaded: !!p,
  ribbon: !!document.querySelector('.side-dock-ribbon-action[aria-label="Quotebook"]'),
  commands: Object.keys(app.commands.commands).filter((c) => c.startsWith('quotebook:')),
  settings: p?.settings, scanned: p?.library.scanned, mine: p?.library.mineCount(), pool: p?.library.size(),
  viewOpen: !!leaf, viewInRightSidebar: leaf ? leaf.getRoot() === app.workspace.rightSplit : null, rightSidebarOpen: !app.workspace.rightSplit.collapsed,
  today: p?.today(), todays: p?.library.quoteFor(p.today()),
};
