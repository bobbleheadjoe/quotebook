# Testing Quotebook

Everything below runs in a hidden, throwaway copy of Obsidian on port **9402**, on test vaults in a scratch folder.
Nothing in a real vault is touched, and the window never appears or takes the keyboard.

1. `npm test` checks, with no Obsidian needed:
   - how a quote line is read (`test/fixtures/lines.json`, 51 examples that the plugin's reader in `src/parse.ts`
     and the Python extractor must both agree with);
   - the day's quote (the same all day, every quote once before any repeats, never two days running, Mike's days
     unmoved by a new quote of your own);
   - the text written by Copy and Insert;
   - the extractor on a small folder of notes, including its report;
   - when LifeHQ is on this machine, that the plugin's own reader gives exactly what `data/quotes.json` holds for
     all of its book notes.
2. Build: `npm run build`.
3. Make the test vaults: `python3 test/make_vaults.py <scratch>`. It builds `<scratch>/vaults/Fresh` (an empty vault
   with only the plugin) and `<scratch>/vaults/Library` (a copy of LifeHQ's book notes and Quote List, `My Quotes.md`
   with quotes in every shape the reader accepts and a few lines it must ignore, two daily notes and a home note
   with a `quotebook` block).
4. Make `<scratch>/userdata/`, copy the newest `~/Library/Application Support/obsidian/obsidian-*.asar` into it, and
   write `userdata/obsidian.json` as `{"vaults":{"e1b2c3d4e5f60722":{"path":"<vault>","ts":0,"open":true}}}`.
5. Launch hidden:
   `open -n -g -j -a /Applications/Obsidian.app --args --user-data-dir=<scratch>/userdata --remote-debugging-port=9402`,
   then straight away `node test/cdp.mjs 9402 test/js/hide.js`, then `test/js/watch.js` (keeps every error the
   window logs), `test/js/enable.js`, `test/js/hide.js` again, and `test/js/guard.js` (refuses to go on if a test
   window could take real typing).
6. Run:
   - `node test/flow.mjs 9402 test/js/flow-library.js` on **Library** (70 checks): the reader's own quotes found
     in every shape; LifeHQ's quotes not counted twice; today's quote unchanged by adding a quote, by a setting
     tried and put back, and by a restart; Another, Copy and the way back; book and author links; blocks in reading
     view and Live Preview, with their `date` and `buttons` options; a daily note showing its own day; the three commands; every setting; the day turning
     over; the typeface setting; the page preview on a book's name; nothing logged as an error.
   - `node test/flow.mjs 9402 test/js/flow-fresh.js` on **Fresh**, straight after its first launch (23 checks): the
     Quotebook opens itself with a quote; no dead links; a block and Insert in a new note; "Only mine" with nothing
     tagged; the first quote of your own; closed stays closed.
   - `node test/flow.mjs 9402 test/js/flow-search.js` on a vault of made-up notes (27 checks; the notes it expects
     are named at the top of the file): **Search quotes** finds the reader's own quotes and Mike's by words, author
     or book; picking one shows it on the card, opening the sidebar if it was closed; the way back, Another and
     today's quote are unchanged; "Quotes from" decides what is searched.
   - `node test/fit.mjs 9402` shows every quote at 1204 x 642 in the sidebar and as a main tab, with no sidebars,
     the left one, and both. `bad` must be `none`: nothing may stick out of its pane, sit under the status bar, or
     use text under 13px. It also reports how many quotes needed the closed-up layout and how many scroll.
     Fix a failure by laying things out differently, never by making text smaller.
   - `sh test/shots.sh 9402 <outdir>` takes the screenshots in `screenshots/` (saved at the size they are on
     screen). `node test/shot.mjs 9402 <out.png> test/js/show.js` takes one;
     `ARGS='{"theme":"moonstone","where":"tab","left":false,"quote":"words from a quote"}'` picks what's shown.
   - The phone layout: evaluate `setTimeout(() => app.emulateMobile(true), 50)` (the window reloads, so run
     `hide.js` again), then `W=390 H=800 ARGS='{"part":"drawer"}' node test/shot.mjs 9402 <out.png> test/js/phone.js`
     (and `"part":"note"`). Turn it off again with `app.emulateMobile(false)`.
7. After changing code: `sh test/install.sh <vault>` (builds and copies the three files into a test vault; it
   refuses a path under `~/Documents/Obsidian`), then `node test/cdp.mjs 9402 test/js/reload.js`.
8. Quit: `node test/cdp.mjs 9402 test/js/quit.js`.

The flows stub `navigator.clipboard.writeText`, so the real clipboard is never written to.

Also looked at by hand in the Library vault (copies only, in the scratch folder): LifeHQ's Practical PKM theme with
all of LifeHQ's snippets, light and dark; the "Better Blockquotes" snippet with a 14px base font; base font sizes
14, 16 and 20; and a 210px sidebar with a 20px base font (`bad: none`, though most quotes scroll in a pane that small).

Not covered: a real phone or tablet (only Obsidian's phone emulation), Windows and Linux (the serif falls back to
Palatino Linotype or Georgia there), community themes, the real Settings window (the tab is drawn into its own
element and read), and vaults with tens of thousands of notes.
