// The Library vault: a copy of LifeHQ's book notes and Quote List, plus My Quotes.md, two daily notes and Home.
const { workspace, vault } = app;
if (lib.__quoteFor) lib.quoteFor = lib.__quoteFor; // a screenshot run may have pinned a quote
window.__copied = null;
navigator.clipboard.writeText = async (t) => { window.__copied = t; }; // never touch the real clipboard
p.settings.source = 'both'; p.settings.tag = 'quote'; p.settings.insertAs = 'quote'; await p.saveSettings(); await lib.scanAll();
for (const name of ['Scratch.md', 'Test Person.md', 'Scratch Renamed.md', 'Scratch Blocks.md', 'Daily Notes/2026-12-02.md']) { const f = vault.getAbstractFileByPath(name); if (f) await vault.delete(f); }
await wait(500);
const today = p.today();

// --- the reader's own quotes ---
const mine = lib.mineByFile.get('My Quotes.md') ?? [];
check('My Quotes.md: six quotes found, in every shape', mine.length === 6, mine.map((q) => q.text));
check('My Quotes.md: authors read from links, a dash, and a tag-first line', JSON.stringify(mine.map((q) => q.author)) === JSON.stringify(['Ada Lovelace', 'Grace Hopper', 'Mary Oliver', 'Annie Dillard', 'Wendell Berry', 'E. B. White']), mine.map((q) => q.author));
check('My Quotes.md: “#quoted”, the template line and the code block are left out', !mine.some((q) => /quoted|VALUE|code block/.test(q.text)), mine.map((q) => q.text));
check('My Quotes.md isn’t a book, so its name isn’t shown as a title', mine.every((q) => q.isBook === !!q.page), mine.map((q) => [q.isBook, q.page]));
const habits = lib.mineByFile.get('Books & Quotes/Book Notes/Atomic Habits.md') ?? [];
check('book notes: quotes found with page, book and author', habits.length >= 10 && habits.every((q) => q.book === 'Atomic Habits' && q.isBook && q.author), habits.length);
check('book notes: a line with no author link is credited to the note’s author', habits.some((q) => q.text.startsWith('It is the anticipation of a reward') && q.author === 'James Clear'));
const list = lib.mineByFile.get('Books & Quotes/Quote List.md') ?? [];
check('Quote List: found, and not treated as a book', list.length > 100 && list.every((q) => !q.isBook), list.length);
check('the Quotebook query note itself adds nothing', !lib.mineByFile.has('Books & Quotes/Quotebook.md'));
const pool = lib.getPool();
check('every quote that ships is already in this vault, and none is counted twice', pool.byKey.size === lib.mineCount() && pool.mikes.length + pool.mine.length === lib.mineCount(), [pool.mine.length, pool.mikes.length, lib.mineCount()]);
check('Mike’s quotes keep their own turn, shown from this vault’s copy so the book links to its note', pool.mikes.length > 300 && pool.mikes.every((k) => pool.byKey.get(k).mine && pool.byKey.get(k).path), pool.mikes.length);

// --- the day's quote stays put ---
const first = lib.quoteFor(today);
check('today has a quote', !!first && !!first.text && !!first.author, first);
check('asked again, it’s the same', lib.quoteFor(today).key === first.key);
const before = lib.mineCount();
await vault.create('Scratch.md', '# Scratch\n\n- “A brand new quote added today by the test.” [[Test Person]] #quote\n\n');
check('a new #quote line joins within a moment', await until(() => lib.mineCount() === before + 1), [before, lib.mineCount()]);
check('today’s quote didn’t change when one was added', lib.quoteFor(today).key === first.key);
const scratch = vault.getAbstractFileByPath('Scratch.md');
await vault.modify(scratch, '# Scratch\n\n- “A brand new quote added today by the test.” [[Test Person]]\n\n');
check('taking the tag off removes it', await until(() => lib.mineCount() === before), [before, lib.mineCount()]);
await vault.modify(scratch, '# Scratch\n\n- “A brand new quote added today by the test.” [[Test Person]] #quote\n\n');
await until(() => lib.mineCount() === before + 1);
await app.fileManager.renameFile(scratch, 'Scratch Renamed.md');
check('renaming the note keeps the quote, under the new name', await until(() => lib.mineByFile.has('Scratch Renamed.md') && !lib.mineByFile.has('Scratch.md') && lib.mineCount() === before + 1), [...lib.mineByFile.keys()].filter((k) => k.startsWith('Scratch')));
await app.fileManager.renameFile(vault.getAbstractFileByPath('Scratch Renamed.md'), 'Scratch.md');
await until(() => lib.mineByFile.has('Scratch.md'));

// --- the sidebar view ---
for (const l of workspace.getLeavesOfType('quotebook')) if (l.getRoot() !== workspace.rightSplit) l.detach(); // fit.js may have left it as a tab
await p.open();
let leaf = workspace.getLeavesOfType('quotebook')[0];
workspace.rightSplit.expand(); workspace.revealLeaf(leaf); await wait(400);
const view = leaf.view.contentEl;
const card = () => view.querySelector('.qb-card');
const text = () => card().querySelector('.qb-text')?.textContent;
check('the view is in the right sidebar', leaf.getRoot() === workspace.rightSplit);
check('the card shows today’s quote', text() === show(first.text), [text(), first.text]);
check('with the author', card().querySelector('.qb-author')?.textContent === show(first.author), card().querySelector('.qb-author')?.textContent);
check('and the book', card().querySelector('.qb-source .qb-name')?.textContent === show(first.book), card().querySelector('.qb-source')?.textContent);
check('the day is written above it', card().querySelector('.qb-day-long')?.textContent === window.moment(today).format('dddd, MMMM D'), card().querySelector('.qb-day-long')?.textContent);
const btn = (label) => [...card().querySelectorAll('button')].find((b) => b.textContent.includes(label));
const seen = new Set([text()]);
for (let i = 0; i < 12; i++) { btn('Another').click(); await wait(220); seen.add(text()); }
check('Another gives a different quote every time', seen.size === 13, seen.size);
check('each one still has its author or book', !!card().querySelector('.qb-author, .qb-source'));
btn('Copy').click(); await wait(120);
const cur = [...p.cards].find((c) => c.el === card()).current();
check('Copy puts the quote, author and book on the clipboard', window.__copied === `“${cur.text}”` + ([cur.author, cur.isBook ? cur.book : ''].filter(Boolean).length ? ' — ' + [cur.author, cur.isBook ? cur.book : ''].filter(Boolean).join(', ') : ''), window.__copied);
check('and says so', btn('Copied') !== undefined);
btn('Today').click(); await wait(260);
check('“Today’s quote” goes back to it', text() === show(first.text), text());

// --- the book links to its note ---
const link = card().querySelector('.qb-source a.qb-link');
check('the book’s name is a link when the vault has its note', !!link && !!vault.getAbstractFileByPath(link.dataset.href), card().querySelector('.qb-source')?.outerHTML);
if (link) { link.click(); await until(() => workspace.getActiveFile()?.path === link.dataset.href); }
check('clicking it opens that note', !!link && workspace.getActiveFile()?.path === link.dataset.href, workspace.getActiveFile()?.path);
const hover = card().querySelector('.qb-source a.qb-link') ?? link;
let hovered = null; const ref = workspace.on('hover-link', (e) => { hovered = e; });
hover?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await wait(100); workspace.offref(ref);
check('pointing at the book’s name offers a page preview of its note', hovered?.linktext === hover?.dataset.href && hovered?.source === 'quotebook', hovered && [hovered.linktext, hovered.source]);
check('an author with no note is plain text', !card().querySelector('.qb-author a') || !!app.metadataCache.getFirstLinkpathDest(first.author, ''), card().querySelector('.qb-author')?.outerHTML);

// --- blocks in notes ---
const main = workspace.getLeaf(false);
const open = async (path, mode = 'preview') => { await main.openFile(vault.getAbstractFileByPath(path), { state: { mode } }); workspace.revealLeaf(main); await wait(700); return main.view.containerEl; };
const blockText = (el) => { const shown = [...el.querySelectorAll('.qb-block .qb-text')].find((x) => x.offsetParent !== null); return shown?.textContent; };
let el = await open('Home.md');
check('a quotebook block in a note shows today’s quote', blockText(el) === show(first.text), blockText(el));
check('the block has no date line of its own', !el.querySelector('.qb-block .qb-eyebrow'));
el = await open('Daily Notes/2026-12-01.md');
const dec1 = lib.quoteFor('2026-12-01');
check('in a daily note for another day, the block shows that day’s quote', blockText(el) === show(dec1.text) && dec1.key !== first.key, [blockText(el), dec1.text]);
el = await open('Home.md', 'source');
check('the block also draws in Live Preview', blockText(el) === show(first.text), blockText(el));

// --- what a block can be told ---
const xmas = lib.quoteFor('2026-12-25');
await vault.create('Scratch Blocks.md', '```quotebook\ndate: 2026-12-25\nbuttons: no\n```\n\n```quotebook\ndate: sometime\n```\n');
el = await open('Scratch Blocks.md');
const blocks = [...el.querySelectorAll('.qb-block')].filter((b) => b.offsetParent !== null);
check('date: 2026-12-25 shows that day’s quote', blocks[0]?.querySelector('.qb-text')?.textContent === show(xmas.text) && xmas.key !== first.key, blocks[0]?.textContent);
check('buttons: no leaves the buttons off', blocks.length === 2 && !blocks[0].querySelector('.qb-btn') && !!blocks[1].querySelector('.qb-btn'), blocks.map((b) => b.querySelectorAll('.qb-btn').length));
check('a date it can’t read: today’s quote, and a line saying so', blocks[1]?.querySelector('.qb-text')?.textContent === show(first.text) && /“sometime” isn’t a date Quotebook can read/.test(blocks[1]?.querySelector('.qb-note')?.textContent ?? ''), blocks[1]?.textContent);
await vault.create('Daily Notes/2026-12-02.md', '```quotebook\ndate: today\n```\n');
el = await open('Daily Notes/2026-12-02.md');
check('date: today shows today’s quote even in another day’s note', blockText(el) === show(first.text), blockText(el));
await open('Home.md'); // a note that's open closes its tab when it's deleted, so step off these two first
await vault.delete(vault.getAbstractFileByPath('Scratch Blocks.md'));
await vault.delete(vault.getAbstractFileByPath('Daily Notes/2026-12-02.md'));
check('a note’s day is read from a date anywhere in its name', p.dateOfNote('Journal/2026-12-25 Christmas.md') === '2026-12-25' && p.dateOfNote('Home.md') === null && p.dateOfNote('2026-13-45.md') === null, [p.dateOfNote('Journal/2026-12-25 Christmas.md'), p.dateOfNote('Home.md'), p.dateOfNote('2026-13-45.md')]);
const dn = app.internalPlugins.getPluginById('daily-notes')?.instance;
if (dn) { const was = dn.options.format; dn.options.format = 'MMMM D, YYYY';
  check('or from the way Daily notes names them', p.dateOfNote('Daily/December 25, 2026.md') === '2026-12-25', p.dateOfNote('Daily/December 25, 2026.md'));
  dn.options.format = was; }

// --- insert today's quote ---
await main.openFile(vault.getAbstractFileByPath('Scratch.md'), { state: { mode: 'source' } }); workspace.setActiveLeaf(main, { focus: true }); await wait(500);
const ed = main.view.editor;
check('(the test is typing in Scratch.md)', main.view.file?.path === 'Scratch.md', main.view.file?.path);
ed.setCursor({ line: 3, ch: 0 });
app.commands.executeCommandById('quotebook:insert'); await wait(150);
const linked = first.isBook && !!app.metadataCache.getFirstLinkpathDest(first.path ?? first.book, 'Scratch.md');
const by = [first.author, first.isBook ? (linked ? `[[${first.book}]]` : `*${first.book}*`) : ''].filter(Boolean).join(', ') + (first.isBook && first.page ? `, p. ${first.page}` : '');
const want = `> “${first.text}”\n> — ${by}\n`;
check('“Insert today’s quote” writes it on the empty line, credited, with the book linked', ed.getValue() === `# Scratch\n\n- “A brand new quote added today by the test.” [[Test Person]] #quote\n${want}\n`, ed.getValue());
ed.setValue('Some words I was typing'); ed.setCursor({ line: 0, ch: 5 });
app.commands.executeCommandById('quotebook:insert'); await wait(150);
check('on a line with words, it goes below, never in the middle', ed.getValue() === `Some words I was typing\n\n${want}`, ed.getValue());
p.settings.insertAs = 'callout'; ed.setValue(''); ed.setCursor({ line: 0, ch: 0 });
app.commands.executeCommandById('quotebook:insert'); await wait(150);
check('as a callout when that’s the setting', ed.getValue() === `> [!quote] ${by}\n> ${first.text}\n`, ed.getValue());
p.settings.insertAs = 'quote';
app.commands.executeCommandById('quotebook:copy'); await wait(150);
check('“Copy today’s quote” copies it', (window.__copied ?? '').startsWith(`“${first.text}”`), window.__copied);
ed.setValue('- “A brand new quote added today by the test.” [[Test Person]] #quote\n'); await wait(400);

// --- an author's note makes the author a link ---
await vault.create('Test Person.md', 'A person.\n'); await wait(700);
const tp = [...lib.mineByFile.get('Scratch.md') ?? []][0];
const realQuoteFor = lib.quoteFor.bind(lib);
lib.quoteFor = () => tp; p.refresh(); await wait(100);
check('an author with a note of their own becomes a link too', card().querySelector('.qb-author a.qb-link')?.dataset.href === 'Test Person.md', card().querySelector('.qb-author')?.outerHTML);
check('a quote from a note that isn’t a book shows the note’s name plainly', card().querySelector('.qb-source') && !card().querySelector('.qb-source.qb-is-book') && card().querySelector('.qb-source .qb-name').textContent === 'Scratch', card().querySelector('.qb-source')?.outerHTML);
lib.quoteFor = realQuoteFor; p.refresh();

// --- whose quotes ---
p.settings.source = 'mike'; await p.saveSettings(); await wait(100);
const mikes = lib.size();
check('Only Mike’s: just the quotes that ship', mikes > 300 && lib.getPool().mine.length === 0, [mikes, lib.getPool().mine.length]);
check('and the card shows one of them', !!text() && text() === show(lib.quoteFor(today).text));
p.settings.source = 'mine'; await p.saveSettings(); await wait(100);
check('Only mine: just the vault’s own', lib.size() === lib.mineCount() && lib.getPool().mikes.length === 0, [lib.size(), lib.mineCount()]);
check('the quote shown is one of the vault’s own', lib.quoteFor(today).mine === true && text() === show(lib.quoteFor(today).text), text());
p.settings.source = 'both'; await p.saveSettings(); await wait(100);

// --- typeface ---
const fam = () => getComputedStyle(card().querySelector('.qb-text')).fontFamily;
check('the quote is set in a book serif', /Iowan|Palatino|Georgia/.test(fam()), fam());
p.settings.font = 'theme'; await p.saveSettings(); await wait(100);
const probe = document.body.createDiv(); probe.style.fontFamily = 'var(--font-text)'; const notesFont = getComputedStyle(probe).fontFamily; probe.remove();
check('“Same as my notes” uses the notes’ font instead', !/Iowan|Palatino|Georgia/.test(fam()) && fam() === notesFont, [fam(), notesFont]);
p.settings.font = 'serif'; await p.saveSettings(); await wait(100);
check('the words are not a <blockquote>, so no theme or snippet restyles them', card().querySelector('.qb-text').tagName === 'DIV' && !card().querySelector('blockquote'));

// --- a different tag ---
p.settings.tag = 'wisdom'; await p.saveSettings(); await lib.scanAll();
check('another tag: nothing in this vault carries it, so only Mike’s remain', lib.mineCount() === 0 && lib.size() === mikes, [lib.mineCount(), lib.size()]);
p.settings.tag = 'quote'; await p.saveSettings(); await lib.scanAll();
check('back to #quote: all found again', lib.mineCount() === before + 1, [lib.mineCount(), before + 1]);

// --- the day turns over ---
const realToday = p.today.bind(p);
el = await open('Daily Notes/2026-12-11.md');
const fixedBefore = blockText(el);
btn('Another').click(); await wait(220);
p.today = () => window.moment(today).add(1, 'day').format('YYYY-MM-DD'); p.tick(); await wait(150);
const next = lib.quoteFor(p.today());
check('after midnight the sidebar moves to the new day’s quote', text() === show(next.text) && card().querySelector('.qb-day-long').textContent === window.moment(p.today()).format('dddd, MMMM D'), [text(), card().querySelector('.qb-day-long').textContent]);
check('and it’s a different quote from yesterday’s', next.key !== first.key);
check('the daily note keeps its own day’s quote', blockText(el) === fixedBefore, [blockText(el), fixedBefore]);
p.today = realToday; p.day = ''; p.tick(); await wait(150);
check('back on today, the quote is the one from this morning', text() === show(first.text), text());

// --- settings ---
const tab = app.setting.pluginTabs.find((t) => t.id === 'quotebook'); tab.display();
const names = [...tab.containerEl.querySelectorAll('.setting-item-name')].map((x) => x.textContent);
check('settings: four, plainly named', JSON.stringify(names) === JSON.stringify(['Quotes from', 'Your quote tag', 'Typeface', 'Insert as']), names);
check('settings: says how many quotes are Mike’s and how many are yours', /Mike’s are \d+ quotes/.test(tab.containerEl.textContent) && tab.containerEl.textContent.includes(`${lib.mineCount()} so far`), tab.containerEl.querySelector('.setting-item-description')?.textContent);

// --- tidy up ---
check('no leftover cards from closed notes', [...p.cards].every((c) => c.el.isConnected), [...p.cards].map((c) => c.el.isConnected));
await vault.delete(vault.getAbstractFileByPath('Test Person.md'));

// --- a restart: the vault now has one more quote than this morning, and today is still today's quote ---
await wait(1200); // the day's quote is saved a moment after it's first shown
const data = JSON.parse(await vault.adapter.read('.obsidian/plugins/quotebook/data.json'));
check('the day’s quote is kept in the plugin’s data', typeof data.shown?.[today] === 'string' && data.shown[today].length < 16, data.shown);
await app.plugins.disablePlugin('quotebook'); await app.plugins.enablePlugin('quotebook');
const p2 = app.plugins.plugins['quotebook'];
await until(() => p2.library.scanned);
check('the vault has one more quote than this morning', p2.library.mineCount() === before + 1, [p2.library.mineCount(), before + 1]);
check('after a restart, today still has this morning’s quote', p2.library.quoteFor(today).key === first.key, p2.library.quoteFor(today).text);
check('and so does the day whose daily note was opened', p2.library.quoteFor('2026-12-01').key === dec1.key);
await wait(300);
const view2 = workspace.getLeavesOfType('quotebook')[0]?.view.contentEl;
check('the sidebar card is back after the restart, showing it', view2?.querySelector('.qb-text')?.textContent === show(first.text), view2?.querySelector('.qb-text')?.textContent);
await vault.delete(vault.getAbstractFileByPath('Scratch.md'));
check('deleting the note removes its quote', await until(() => p2.library.mineCount() === before), [p2.library.mineCount(), before]);
check('nothing was logged as an error', (window.__qbErrors ?? ['watch.js was not run']).length === 0, window.__qbErrors);
