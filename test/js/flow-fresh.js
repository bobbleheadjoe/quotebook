// The Fresh vault: nothing in it but the plugin. Run right after the first launch.
const { workspace, vault } = app;
navigator.clipboard.writeText = async (t) => { window.__copied = t; }; // never touch the real clipboard
const today = p.today();
await until(() => lib.scanned);
await wait(600);

// --- the moment it's turned on ---
let leaf = workspace.getLeavesOfType('quotebook')[0];
check('first run: the Quotebook opens itself', !!leaf);
check('in the right sidebar, with the sidebar open', !!leaf && leaf.getRoot() === workspace.rightSplit && !workspace.rightSplit.collapsed);
const card = () => workspace.getLeavesOfType('quotebook')[0]?.view.contentEl.querySelector('.qb-card');
const text = () => card()?.querySelector('.qb-text')?.textContent;
const q = lib.quoteFor(today);
check('with a quote on it, in an empty vault', !!text() && text() === show(q.text), text());
check('credited to its author and book', card().querySelector('.qb-author')?.textContent === show(q.author) && card().querySelector('.qb-source .qb-name')?.textContent === show(q.book), card().querySelector('.qb-foot')?.textContent);
check('all of Mike’s quotes are there, none of the reader’s own yet', lib.size() > 300 && lib.mineCount() === 0, [lib.size(), lib.mineCount()]);
check('the book has no note here, so its title is plain text, not a dead link', !card().querySelector('a'), card().querySelector('.qb-source')?.outerHTML);
check('the ribbon has its icon', !!document.querySelector('.side-dock-ribbon-action[aria-label="Quotebook"]'));
check('three commands', ['open', 'insert', 'copy'].every((c) => app.commands.commands['quotebook:' + c]), Object.keys(app.commands.commands).filter((c) => c.startsWith('quotebook:')));

// --- a block and the insert command in a brand new note ---
for (const name of ['First note.md', 'Quotes.md']) { const f = vault.getAbstractFileByPath(name); if (f) await vault.delete(f); }
const note = await vault.create('First note.md', '```quotebook\n```\n\n');
const main = workspace.getLeaf(false);
await main.openFile(note, { state: { mode: 'preview' } }); await wait(700);
const shown = [...main.view.containerEl.querySelectorAll('.qb-block .qb-text')].find((x) => x.offsetParent !== null);
check('a quotebook block works in a new note', shown?.textContent === show(q.text), shown?.textContent);
await main.openFile(note, { state: { mode: 'source' } }); workspace.setActiveLeaf(main, { focus: true }); await wait(400);
const ed = main.view.editor; ed.setCursor({ line: 3, ch: 0 });
app.commands.executeCommandById('quotebook:insert'); await wait(150);
check('insert: the book is in italics here, with no link to a note that doesn’t exist', ed.getValue().includes(`> “${q.text}”\n> — ${q.author}, *${q.book}*`) && !ed.getValue().includes('[['), ed.getValue());

// --- only mine, with none yet ---
p.settings.source = 'mine'; await p.saveSettings(); await wait(150);
check('Only mine, with none tagged yet: a friendly start, not an error', card().querySelector('.qb-empty-title')?.textContent === 'Your first quote goes here' && card().textContent.includes('#quote'), card().textContent);
check('it shows how to write one', card().querySelector('.qb-example')?.textContent === '- “The words you want to keep.” [[Who said it]] #quote', card().querySelector('.qb-example')?.textContent);
app.commands.executeCommandById('quotebook:copy'); await wait(100);
check('copying with no quotes says so and copies nothing', !window.__copied);
[...card().querySelectorAll('button')].find((b) => b.textContent.includes('Show Mike’s quotes too')).click(); await wait(200);
check('“Show Mike’s quotes too” brings them back', p.settings.source === 'both' && text() === show(q.text), [p.settings.source, text()]);

// --- the first quote of their own ---
await vault.create('Quotes.md', '- “My very first quote in this vault.” [[A Friend]] #quote\n');
check('the first #quote line is found', await until(() => lib.mineCount() === 1), lib.mineCount());
check('today’s quote stays as it was', text() === show(q.text), text());
p.settings.source = 'mine'; await p.saveSettings(); await wait(150);
check('Only mine now shows it', text() === 'My very first quote in this vault.' && card().querySelector('.qb-author').textContent === 'A Friend', card().textContent);
check('with one quote there’s no “Another” to press', ![...card().querySelectorAll('button')].some((b) => b.textContent.includes('Another')), card().querySelector('.qb-actions')?.textContent);
check('its source is the note it’s in, as a link', card().querySelector('.qb-source a.qb-link')?.dataset.href === 'Quotes.md', card().querySelector('.qb-source')?.outerHTML);
p.settings.source = 'both'; await p.saveSettings(); await wait(150);

// --- closing it stays closed ---
workspace.getLeavesOfType('quotebook').forEach((l) => l.detach()); await wait(1200);
await app.plugins.disablePlugin('quotebook'); await app.plugins.enablePlugin('quotebook');
const p2 = app.plugins.plugins['quotebook']; await until(() => p2.library.scanned); await wait(500);
check('closed by the reader, it doesn’t reopen itself next time', workspace.getLeavesOfType('quotebook').length === 0, workspace.getLeavesOfType('quotebook').length);
await p2.open(); await wait(400);
check('the command (or the ribbon icon) opens it again', workspace.getLeavesOfType('quotebook').length === 1 && text() === show(q.text), text());
await p2.open(); await wait(200);
check('and never a second copy', workspace.getLeavesOfType('quotebook').length === 1);
for (const name of ['First note.md', 'Quotes.md']) { const f = vault.getAbstractFileByPath(name); if (f) await vault.delete(f); }
check('nothing was logged as an error', (window.__qbErrors ?? ['watch.js was not run']).length === 0, window.__qbErrors);
