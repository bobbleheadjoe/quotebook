# Quotebook

A quote a day in Obsidian, from the books Mike Schmitz has read, on a card worth looking at. Any line you tag
`#quote` in your own notes joins the mix.

![Today's quote in the sidebar, beside a note](screenshots/sidebar-dark.png)

## What it does

- **Today's quote, in the sidebar.** One quote a day with its author and its book, set like a page from a book.
  It's the same quote all day, and tomorrow there's a new one.
- **Another.** In the mood for more? **Another** turns to a different quote, and the line above the quote takes
  you back to today's. **Copy** puts the quote, author and book on your clipboard.
- **In a note.** Put a `quotebook` block in your daily note or home note and the card sits right there.
- **In your own words.** **Insert today's quote** writes the quote into the note you're in, credited.
- **Your quotes too.** Any line in your vault tagged `#quote` joins the quotes that come with the plugin.

![The card in a daily note](screenshots/note-hover-dark.png)

It follows your theme, light or dark:

![The same card in the light theme](screenshots/sidebar-light.png)

## It works the moment you turn it on

There's nothing to set up, tag or create first, even in a brand new vault. The first time it's turned on, the
Quotebook opens in the right sidebar with today's quote. After that it stays where you put it. If you close it,
the quote-mark icon in the ribbon, or the command **Quotebook: Open Quotebook**, brings it back.

The plugin comes with 779 quotes from 200 of the books Mike has taken notes on, each with its author, its book
and (where he noted it) the page.

## In a note

````markdown
```quotebook
```
````

That's the whole block. It shows today's quote, with **Another** and **Copy** when you point at the card.

- **In a daily note** (any note with a date like `2026-12-25` in its name, or named the way your Daily notes
  settings name them) the block shows *that day's* quote, so last Tuesday's note still shows last Tuesday's quote.
- `date: 2026-12-25` shows the quote for a day you choose. `date: today` always shows today's, even in a daily note.
- `buttons: no` leaves the buttons off.

Opened as a tab of its own, the card has room to spread out:

![The Quotebook as a main tab](screenshots/tab-dark.png)

## Commands

- **Open Quotebook**: shows the Quotebook in the right sidebar.
- **Insert today's quote**: writes today's quote where your cursor is (on an empty line), or just below the line
  you're on. It never lands in the middle of a sentence.

  ```markdown
  > “You do not rise to the level of your goals. You fall to the level of your systems.”
  > — James Clear, [[Atomic Habits]], p. 27
  ```

  The book is a link when your vault has a note with that name, and plain italics when it doesn't, so it never
  leaves an empty link behind.
- **Copy today's quote**: `“…” — James Clear, Atomic Habits` on your clipboard.

## Your own quotes

Write a quote on its own line, and tag it:

```markdown
- “The words you want to keep.” [[Who said it]] #quote
```

It's in the Quotebook a moment later. The plugin reads these the way people actually write them:

- a bullet, a numbered line, a checkbox, a `>` quote, or no bullet at all
- curly or straight quote marks, or none
- the author as a `[[link]]`, or as plain text after a dash (`“…” - Grace Hopper`)
- a page first, if you like: `- 💬 P.38 - “…” [[James Clear]] #quote`
- tags under the tag count too (`#quote/favorite`)
- a line with a remark of your own after the closing quote mark, like `“…” (I disagree) [[Author]] #quote`, is
  left out: it's a quote plus a comment, not a quote for the card. Put the remark on its own line to bring it back.
- a line with no author takes the `author` property of the note it's in, which is how a book note works

Lines in code blocks and template lines (anything with `{{…}}` or `<% … %>`) are left alone.

**Where the credit comes from.** Under the quote you'll always see who said it and where it's from. For a quote in
a book note (a note with an `author` property, or a line with a page number) that's the book, in italics. For a
quote kept anywhere else, like a quote list or a daily note, it's that note's name. If your vault has a note for
the book, or for the author, the name is a link to it.

## Settings

- **Quotes from**: Mike's and mine (the default), only Mike's, or only mine. The setting also tells you how many
  of your own it has found.
- **Your quote tag**: `quote` unless you use another.
- **Typeface**: a book serif, or the same font as your notes.
- **Insert as**: a quote (`>`) or a quote callout (`> [!quote]`).

## Good to know

- **The text never shrinks.** A quote is the same size whether it's five words or five hundred characters: a
  little larger than your notes' text, and never under 19px. A long one gets a wider card where there's room. In a
  narrow sidebar the card closes up first (less padding, the buttons become icons beside the credit), and for the
  few that still don't fit, the words scroll while the author and book stay in view.

  ![A long quote in the sidebar, closed up](screenshots/sidebar-long-dark.png)
- **One quote a day, and no repeats for a long time.** Mike's quotes go round once, in a shuffled order, before any
  comes back, which takes more than two years. Your own quotes take their turns in proportion to how many you have.
  Adding a quote doesn't change today's quote, or reshuffle the days that belong to Mike's.
- **A day keeps its quote.** The day's quote is worked out from the date and the quotes in the vault, so two
  devices with the same vault show the same one. Once it has been shown, the plugin remembers it, so it's still
  that day's quote after you add more or restart Obsidian. (That record is the only thing it saves besides your
  settings.)
- Light and dark themes, phones and tablets. If your system asks for less motion, quotes change without the fade.
  Every button and link can be reached with the keyboard, and a card that's printed or exported to PDF leaves its
  buttons off.
- The words on the card are plain text in the card's own style, so a theme or snippet that restyles quotes
  (borders, extra quote marks) doesn't touch it.
- Nothing leaves your vault, and your notes are only ever read. The one thing the plugin writes is the quote you
  ask it to insert.

## Made to match LifeHQ

[LifeHQ](https://lifehq.practicalpkm.com) keeps quotes as lines tagged `#quote` in its book notes and Quote List,
and gathers them in its **Quotebook** note. This plugin reads exactly those lines, in exactly that format. So if
you use LifeHQ, every quote you've saved is on the card from day one, each book's name opens your note on that
book, and quotes you add with LifeHQ's **QuickAdd: Quote** command show up here a moment later. The quotes that come
with the plugin are taken from Mike's own LifeHQ book notes.

## Where Mike's quotes come from

`tools/extract_quotes.py` reads a folder of book notes and writes `data/quotes.json`, which is built into the
plugin. Each quote keeps its words exactly as written; only the wrapping comes off (the bullet, the 💬, the page
marker, the outer quote marks, the author link and the tag).

```bash
npm run extract
```

It prints a report, also saved as `data/extract-report.txt`, of everything it skipped, every duplicate it
dropped, every small repair it made, and every quote it credited from a note's `author` property because the line
itself named no one, and every line it left out because it carries a remark of Mike's own after the quote. As of the
last run (2026-12-11): 798 tagged lines in 274 notes, 779 kept from 200 books, three duplicates dropped (the same
quote in two books' notes), 16 left out for a remark, two small repairs, none needing the note's author (every line
now names one). `data/quote-fixes-2026-12-11.md` lists the 56 typos and attributions corrected in the notes that day.

To add or correct a quote, change it in the book note and run the extractor again, then `npm run build`.

## Building and testing

```bash
npm run build     # type-check and build main.js
npm test          # reading quote lines, the daily pick, the output formats, the extractor
npm run zip       # build, then dist/quotebook-<version>.zip
```

`test/README.md` has the recipe for running it in a hidden copy of Obsidian.
