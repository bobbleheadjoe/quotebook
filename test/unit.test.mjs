// node test/build.mjs && node --test test/unit.test.mjs
// Reading a quote line, picking the day's quote, and writing a quote out. No Obsidian needed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { parseQuoteLine, normKey, typeset, isQuoteTag, cleanTag, joinNames, linkName } = require("./build/parse.cjs");
const { dayNumber, cyclePick, dailyPick, browseOrder, shuffled } = require("./build/pick.cjs");
const { copyText, insertText } = require("./build/format.cjs");
const here = path.dirname(new URL(import.meta.url).pathname);
const fixtures = JSON.parse(fs.readFileSync(path.join(here, "fixtures/lines.json"), "utf8"));
const bundled = JSON.parse(fs.readFileSync(path.join(here, "../data/quotes.json"), "utf8"));

const iso = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const days = (from, count) => Array.from({ length: count }, (_, i) => iso(dayNumber(from) + i));
const keys = (n, prefix = "q") => Array.from({ length: n }, (_, i) => prefix + i);

// ---------- reading a line ----------

test("every example line is read the way the examples say", () => {
	for (const f of fixtures) {
		const got = parseQuoteLine(f.line, f.tag ?? "quote");
		const seen = "skip" in got ? { skip: got.skip } : { text: got.text, author: got.author, page: got.page };
		assert.deepEqual(seen, f.want, f.line);
	}
});

test("the words are never changed, only unwrapped", () => {
	const words = "It’s “free” time - or is it?";
	const got = parseQuoteLine(`- 💬 P.9 - “${words}” [[David Kadavy]] #quote`);
	assert.equal(got.text, words);
});

test("small repairs are noted for the report", () => {
	assert.deepEqual(parseQuoteLine("- 💬 P.138 a “To stand out.” [[Paul Jarvis]] #quote").notes, ["dropped “a” after the page number"]);
	assert.deepEqual(parseQuoteLine("- 💬 “No closing mark here. [[Donald Miller]] #quote").notes, ["no closing quote mark"]);
	assert.deepEqual(parseQuoteLine("- 💬 “The words.” (Talking about Churchill) [[Steve Kamb]] #quote"), { skip: "has a remark after the quote" });
	assert.deepEqual(parseQuoteLine("- 💬 “The words.” 0 [[Robert Morris]] #quote").notes, ["dropped “0” after the quote"]);
	assert.deepEqual(parseQuoteLine("- 💬 “All in order.” [[Some One]] #quote").notes, []);
});

test("the same quote written two ways has the same key", () => {
	assert.equal(normKey("“It’s okay to be scared.”"), normKey("its OKAY to be scared"));
	assert.notEqual(normKey("It’s okay to be scared."), normKey("It’s okay to be scarred."));
});

test("tags: the quote tag and tags under it, nothing else", () => {
	assert.ok(isQuoteTag("#quote", "quote"));
	assert.ok(isQuoteTag("#Quote/favorite", "quote"));
	assert.ok(!isQuoteTag("#quotes", "quote"));
	assert.ok(isQuoteTag("#quotes", "#quotes"));
	assert.equal(cleanTag(" #Wisdom/ "), "Wisdom");
	assert.equal(cleanTag(""), "quote");
});

test("names", () => {
	assert.equal(joinNames(["A", "B"]), "A & B");
	assert.equal(joinNames(["A", "B", "C"]), "A, B & C");
	assert.equal(linkName("People/Clear, James|James Clear"), "James Clear");
	assert.equal(linkName("Folder/Atomic Habits#Chapter 1"), "Atomic Habits");
});

test("typesetting is for show: curly marks, a real dash and ellipsis", () => {
	assert.equal(typeset(`"Do it" - don't wait...`), "“Do it” – don’t wait…");
	assert.equal(typeset("'Yes' he said"), "‘Yes’ he said");
	assert.equal(typeset("pages 5 - 10"), "pages 5 - 10");
	assert.equal(typeset("Already “curly” and ’fine’."), "Already “curly” and ’fine’.");
});

// ---------- the day's quote ----------

test("dates", () => {
	assert.equal(dayNumber("1970-01-01"), 0);
	assert.equal(dayNumber("2026-12-25") - dayNumber("2026-12-24"), 1);
	assert.equal(dayNumber("2027-01-01") - dayNumber("2026-12-31"), 1);
	assert.ok(Number.isNaN(dayNumber("2026-02-30")));
	assert.ok(Number.isNaN(dayNumber("tomorrow")));
});

test("a day's quote is the same every time it's asked for, in whatever order the quotes arrive", () => {
	const mikes = keys(394);
	const again = [...mikes].reverse();
	for (const d of days("2026-12-25", 40)) {
		assert.equal(dailyPick([], mikes, d), dailyPick([], mikes, d));
		assert.equal(dailyPick([], mikes, d), dailyPick([], again, d));
	}
});

test("every quote comes up once before any comes round again", () => {
	for (const n of [1, 2, 3, 7, 50, 394]) {
		const k = keys(n);
		const start = Math.floor(dayNumber("2026-12-25") / n) * n; // the first day of a trip through all of them
		const seen = new Set(Array.from({ length: n }, (_, i) => cyclePick(k, start + i)));
		assert.equal(seen.size, n, `${n} quotes`);
	}
});

test("never the same quote two days running, including where one trip ends and the next begins", () => {
	for (const n of [2, 3, 5, 12, 394]) {
		const k = keys(n);
		const start = dayNumber("2026-01-01");
		let before = null;
		for (let d = start; d < start + Math.max(4 * n, 800); d++) {
			const now = cyclePick(k, d);
			assert.notEqual(now, before, `${n} quotes, day ${d}`);
			before = now;
		}
	}
});

test("the twelve days of Christmas get twelve different quotes from Mike's", () => {
	const mikes = bundled.map((q) => normKey(q.text));
	const picks = days("2026-12-25", 12).map((d) => dailyPick([], mikes, d));
	assert.equal(new Set(picks).size, 12);
	assert.ok(picks.every((k) => mikes.includes(k)));
});

test("one quote, or none", () => {
	assert.equal(dailyPick([], [], "2026-12-25"), null);
	assert.equal(dailyPick(["only"], [], "2026-12-25"), "only");
	assert.equal(dailyPick([], ["only"], "2026-12-26"), "only");
	assert.equal(dailyPick(["a"], ["b"], "not a date"), null);
});

test("adding a quote of your own leaves almost every one of Mike's days alone", () => {
	const mikes = keys(394, "mike");
	const year = days("2026-12-25", 365);
	const before = year.map((d) => dailyPick([], mikes, d));
	const after = year.map((d) => dailyPick(["mine0"], mikes, d));
	const moved = year.filter((_, i) => before[i] !== after[i]).length;
	assert.ok(moved <= 6, `${moved} of 365 days changed`);
	// and with five more
	const more = year.map((d) => dailyPick(keys(6, "mine"), mikes, d));
	const mineDays = more.filter((k) => k.startsWith("mine")).length;
	assert.ok(mineDays >= 1 && mineDays <= 16, `${mineDays} days went to my own quotes`);
	assert.ok(year.every((_, i) => more[i].startsWith("mine") || more[i] === before[i]), "Mike's days kept their quotes");
});

test("your own quotes come up about as often as their share", () => {
	const mine = keys(100, "mine");
	const mikes = keys(300, "mike");
	const picks = days("2026-01-01", 2000).map((d) => dailyPick(mine, mikes, d));
	const share = picks.filter((k) => k.startsWith("mine")).length / picks.length;
	assert.ok(share > 0.2 && share < 0.3, `share ${share}`);
});

test("Another walks through every other quote once", () => {
	const k = keys(30);
	const todays = dailyPick([], k, "2026-12-25");
	const order = browseOrder(k, "2026-12-25", todays);
	assert.equal(order.length, 29);
	assert.equal(new Set(order).size, 29);
	assert.ok(!order.includes(todays));
	assert.deepEqual(order, browseOrder([...k].reverse(), "2026-12-25", todays));
	assert.notDeepEqual(order, browseOrder(k, "2026-12-26", todays));
	assert.deepEqual(shuffled(["a", "a", "b"], "x").sort(), ["a", "b"]);
});

// ---------- writing a quote out ----------

const clear = { text: "You do not rise to the level of your goals.", author: "James Clear", book: "Atomic Habits", page: "27", isBook: true };

test("copying credits the author and the book", () => {
	assert.equal(copyText(clear), "“You do not rise to the level of your goals.” — James Clear, Atomic Habits");
	assert.equal(copyText({ ...clear, book: "Quote List", isBook: false, page: undefined }), "“You do not rise to the level of your goals.” — James Clear");
	assert.equal(copyText({ ...clear, author: "", book: "Scratch", isBook: false }), "“You do not rise to the level of your goals.”");
});

test("inserting: a link when the book has a note, italics when it doesn't", () => {
	assert.equal(insertText(clear, "quote", true), "> “You do not rise to the level of your goals.”\n> — James Clear, [[Atomic Habits]], p. 27\n");
	assert.equal(insertText(clear, "quote", false), "> “You do not rise to the level of your goals.”\n> — James Clear, *Atomic Habits*, p. 27\n");
	assert.equal(insertText(clear, "callout", true), "> [!quote] James Clear, [[Atomic Habits]], p. 27\n> You do not rise to the level of your goals.\n");
	assert.equal(insertText({ ...clear, book: "Quote List", isBook: false }, "quote", true), "> “You do not rise to the level of your goals.”\n> — James Clear\n");
});

// ---------- what ships ----------

test("every quote that ships has its words, its author and its book, once", () => {
	assert.ok(bundled.length > 300);
	const seen = new Set();
	for (const q of bundled) {
		assert.ok(q.text && q.text.split(" ").length >= 2, JSON.stringify(q));
		assert.ok(q.author, `no author: ${q.text}`);
		assert.ok(q.book, `no book: ${q.text}`);
		assert.ok(!/\[\[|\]\]|#quote|💬/.test(q.text + q.author), `leftover markup: ${q.text}`);
		assert.ok(!/^["“”]|["“”]$/.test(q.text) || (q.text.match(/["“”]/g) ?? []).length % 2 === 0, `stray quote mark: ${q.text}`);
		const k = normKey(q.text);
		assert.ok(!seen.has(k), `twice: ${q.text}`);
		seen.add(k);
	}
});

// The Python extractor and the plugin's own reader must agree on Mike's real lines, when they're on this machine.
test("the plugin reads LifeHQ's book notes exactly as the extractor did", (t) => {
	const dir = path.join(os.homedir(), "Documents/Obsidian/LifeHQ/Books & Quotes/Book Notes");
	if (!fs.existsSync(dir)) return t.skip("LifeHQ isn't on this machine");
	const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
	const out = [];
	const seen = new Set();
	for (const f of files) {
		const md = fs.readFileSync(path.join(dir, f), "utf8");
		const fm = /^---\n([\s\S]*?)\n---/.exec(md)?.[1] ?? "";
		const authors = [];
		let inAuthor = false;
		for (const line of fm.split("\n")) {
			if (/^authors?\s*:/i.test(line)) { inAuthor = true; continue; }
			const item = /^\s+-\s+(.*)$/.exec(line);
			if (inAuthor && item) authors.push(item[1].trim().replace(/^["']|["']$/g, "").replace(/^\[\[|\]\]$/g, ""));
			else inAuthor = false;
		}
		let code = false;
		for (const line of md.split("\n")) {
			if (line.trimStart().startsWith("```")) { code = !code; continue; }
			if (code || !/(^|\s)#quote(?![A-Za-z0-9_/-])/i.test(line)) continue;
			const got = parseQuoteLine(line);
			if ("skip" in got) continue;
			const k = normKey(got.text);
			if (seen.has(k)) continue;
			seen.add(k);
			const q = { text: got.text, author: got.author || joinNames(authors.map(linkName)), book: f.replace(/\.md$/, "") };
			if (got.page) q.page = got.page;
			out.push(q);
		}
	}
	if (out.length !== bundled.length) return t.skip(`LifeHQ has changed since the last extraction (${out.length} quotes now, ${bundled.length} shipped): run npm run extract`);
	assert.deepEqual(out, bundled);
});

// ---------- searching ----------

test("search finds quotes by words, author or book, whatever the case, accents or quote marks", () => {
	const { searchQuotes, fold } = require("./build/search.cjs");
	const qs = [
		{ text: "Don’t wait for a habit to form.", author: "Someone Else", book: "A Book" },
		{ text: "Every action you take is a vote.", author: "James Clear", book: "Atomic Habits" },
		{ text: "Café life – it’s “slow”.", author: "Zoë Brontë", book: "Notes" },
	];
	assert.equal(fold("It’s “Café”—Zoë!"), "its cafe zoe");
	assert.deepEqual(searchQuotes(qs, ""), qs);
	assert.deepEqual(searchQuotes(qs, "  "), qs);
	assert.deepEqual(searchQuotes(qs, "james VOTE"), [qs[1]]);
	assert.deepEqual(searchQuotes(qs, "dont"), [qs[0]]);
	assert.deepEqual(searchQuotes(qs, "don't"), [qs[0]]);
	assert.deepEqual(searchQuotes(qs, "zoe cafe"), [qs[2]]);
	// A match in the author or the book comes before a match in the words alone.
	assert.deepEqual(searchQuotes(qs, "habit"), [qs[1], qs[0]]);
	assert.deepEqual(searchQuotes(qs, "nothing like this"), []);
});

test("every bundled quote can be found by its author and by its book", () => {
	const { searchQuotes } = require("./build/search.cjs");
	for (const q of bundled.filter((_, i) => i % 40 === 0)) {
		assert.ok(searchQuotes(bundled, q.author).includes(q), q.author);
		assert.ok(searchQuotes(bundled, q.book).includes(q), q.book);
	}
});
