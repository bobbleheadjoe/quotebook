// "Search quotes" on a vault with made-up notes: My Quotes.md (zebra, xylophones) and Slow Rivers.md (a book note
// by Cora Lindqvist with two quotes). Run with: node test/flow.mjs 9402 test/js/flow-search.js
const errorsBefore = (window.__qbErrors ?? []).length;
const names = Object.fromEntries(Object.entries(app.commands.commands).filter(([id]) => id.startsWith('quotebook:')).map(([id, c]) => [id, c.name]));
check('the commands, with the old names untouched', JSON.stringify(names) === JSON.stringify({ 'quotebook:open': 'Quotebook: Open Quotebook', 'quotebook:insert': "Quotebook: Insert today's quote", 'quotebook:copy': "Quotebook: Copy today's quote", 'quotebook:search': 'Quotebook: Search quotes' }), names);

const today = p.today();
const todays = lib.quoteFor(today);
const card = () => document.querySelector('.workspace-leaf-content[data-type="quotebook"] .qb-card');
const cardText = () => card()?.querySelector('.qb-text')?.textContent ?? '';
const modal = () => document.querySelector('.prompt');
const openSearch = async () => { app.commands.executeCommandById('quotebook:search'); await until(() => modal()); return modal(); };
const type = async (q) => { const i = modal().querySelector('input.prompt-input'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(120); };
const items = () => [...(modal()?.querySelectorAll('.suggestion-item') ?? [])].map((el) => ({ el, title: el.querySelector('.suggestion-title')?.textContent, note: el.querySelector('.suggestion-note')?.textContent }));
const closeModal = async () => { modal()?.querySelector('input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(80); document.querySelectorAll('.modal-container').forEach((m) => m.remove()); };

check('the card starts on today’s quote', cardText() === show(todays.text), cardText());
await openSearch();
check('the command opens a picker', !!modal());
check('the box says what to type', modal().querySelector('input').placeholder === 'Search quotes by words, author or book');
await wait(120);
check('with nothing typed, quotes are listed', items().length > 0, items().length);

await type('zebra');
check('finds a quote of my own by a word', items().length === 1 && items()[0].title === show('The zebra crossing is a promise painted on the road.') && items()[0].note === 'Ada Testwell, My Quotes', items().map((i) => [i.title, i.note]));
await type('BRAM okonkwo');
check('finds a quote of my own by its author, any case', items().length === 1 && /Xylophones/.test(items()[0].title), items().map((i) => i.title));
await type('cora lindqvist');
check('finds by an author taken from the note’s properties', items().length === 2 && items().every((i) => i.note === 'Cora Lindqvist, Slow Rivers'), items().map((i) => [i.title, i.note]));
await type('slow rivers');
check('finds my own by the note (book) name', items().length >= 2 && items().slice(0, 2).every((i) => i.note === 'Cora Lindqvist, Slow Rivers'), items().map((i) => i.note));
await type("dont hurry cafe");
check('apostrophes and accents don’t matter', items().length === 1 && /café/.test(items()[0].title), items().map((i) => i.title));
await type('atomic habits');
const ah = items();
check('finds Mike’s by book', ah.length > 3 && ah[0].note === 'James Clear, Atomic Habits', ah.slice(0, 3).map((i) => i.note));
await type('james clear vote');
check('finds Mike’s by author plus a word', items().length >= 1 && items().every((i) => /vote/i.test(i.title) && /James Clear/.test(i.note)), items().map((i) => [i.title, i.note]));
await type('qqqzzzxxy');
check('nothing found says so', items().length === 0 && /No quotes match\./.test(modal().textContent), modal().textContent);

// pick one
await type('zebra');
items()[0].el.click();
await until(() => !modal() && /zebra/.test(cardText()));
check('picking closes the picker and shows the quote on the card', !modal() && cardText() === show('The zebra crossing is a promise painted on the road.'), cardText());
check('the card credits it', card().querySelector('.qb-author')?.textContent === 'Ada Testwell', card().querySelector('.qb-author')?.textContent);
const back = card().querySelector('.qb-back');
check('the way back to today’s quote is there', !!back && /Today’s quote/.test(back.textContent));
check('today’s quote itself has not changed', lib.quoteFor(today).key === todays.key);
back.click();
await until(() => cardText() === show(todays.text));
check('back goes to today’s quote', cardText() === show(todays.text) && !card().querySelector('.qb-back'), cardText());

// with the sidebar closed, picking opens it
app.workspace.rightSplit.collapse();
await wait(200);
await openSearch(); await type('xylophones'); items()[0].el.click();
await until(() => /Xylophones/.test(cardText()) && !app.workspace.rightSplit.collapsed);
check('picking opens the sidebar when it was closed', !app.workspace.rightSplit.collapsed && /Xylophones/.test(cardText()), [app.workspace.rightSplit.collapsed, cardText()]);
[...card().querySelectorAll('.qb-btn')].find((b) => /Another/.test(b.textContent)).click();
await until(() => !/Xylophones/.test(cardText()));
check('Another still works after a search', cardText() && !/Xylophones/.test(cardText()) && cardText() !== show(todays.text), cardText());

// picking today's own quote shows the day, not a way back
await openSearch(); await type(todays.text.slice(0, 40));
const mineToday = items().find((i) => i.title === show(todays.text));
check('today’s quote can be found', !!mineToday, items().map((i) => i.title));
mineToday?.el.click();
await until(() => cardText() === show(todays.text));
check('picking today’s quote shows the day', cardText() === show(todays.text) && !card().querySelector('.qb-back'));

// with the view closed altogether, picking opens it
app.workspace.getLeavesOfType('quotebook').forEach((l) => l.detach());
await wait(150);
await openSearch(); await type('river apologises'); items()[0].el.click();
await until(() => /river/.test(cardText()));
check('picking opens the Quotebook when it was closed', app.workspace.getLeavesOfType('quotebook').length === 1 && /A river never apologises/.test(cardText()), cardText());
card().querySelector('.qb-back')?.click();
await until(() => cardText() === show(todays.text));

// the "Quotes from" setting decides what is searched
p.settings.source = 'mine'; await p.saveSettings();
await openSearch(); await wait(120);
const onlyMine = items().length;
await type('atomic habits'); const noMikes = items().length;
await closeModal();
p.settings.source = 'mike'; await p.saveSettings();
await openSearch(); await type('zebra'); const noMine = items().length;
await closeModal();
p.settings.source = 'both'; await p.saveSettings();
check('“Only mine” searches only my 4', onlyMine === 4 && noMikes === 0, [onlyMine, noMikes]);
check('“Only Mike’s” leaves mine out', noMine === 0, noMine);
await until(() => cardText() === show(todays.text));
check('after all that, the card is on today’s quote and it is the same quote', cardText() === show(todays.text) && lib.quoteFor(today).key === todays.key, cardText());
check('nothing logged as an error', (window.__qbErrors ?? []).length === errorsBefore, (window.__qbErrors ?? []).slice(errorsBefore));
