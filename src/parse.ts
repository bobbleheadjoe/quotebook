// Reads one "#quote" line the way LifeHQ writes them:
//
//   - 💬 P.38 - “Every action you take is a vote for the type of person you wish to become.” [[James Clear]] #quote
//
// The words are kept exactly as written. Only the wrapping comes off: the bullet, the 💬, the page marker, the
// outer quote marks, the author and the tag. tools/extract_quotes.py follows the same rules for the quotes that
// ship with the plugin; test/fixtures/lines.json holds the examples both must agree on. No Obsidian imports here.

export interface ParsedQuote {
	text: string;
	author: string;
	page: string;
	/** Small repairs made on the way, for the extraction report. */
	notes: string[];
}

export type ParseResult = ParsedQuote | { skip: string };

const DQ = "\"“”„«»";
const SQ = "'‘’";
const PARTICLES = new Set(["de", "del", "della", "der", "di", "da", "du", "la", "le", "van", "von", "of", "the", "bin", "ibn", "al", "y", "e", "and", "&"]);

// an optional quote/callout ">" and an optional bullet, number or checkbox
const LINE_RE = /^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?)?(.*)$/;
const NOT_PROSE_RE = /^(?:#{1,6}\s|\||<!--|```)/;
const PAGE_RE = /^(?:pp?|pg|page)\.?\s*(\d+(?:[-–]\d+)?)(?![A-Za-z0-9])\s*(?:[-–—:,.]\s*)?/i;
const LINK_RE = /\[\[([^[\]]+)\]\]/g;
const LINKS_END_RE = /(?:\s*[-–—~]\s*)?((?:\[\[[^[\]]+\]\](?:\s*(?:,|&|and)\s*|\s*))+)$/;
const OTHER_TAGS_END_RE = /(?:\s+#[A-Za-z0-9_/-]+)+\s*$/;
const QUOTED_THEN_NAME_RE = /^(["“”„«»].*["“”„«»])\s*(?:[-–—~]\s*)?(.+)$/;
const DASH_THEN_NAME_RE = /^(.*\S)\s+(?:[—–]|--)\s*(.+)$/;
const MARKERS_RE = /^[\s️‍\p{So}\p{Sk}]+/u;

function escapeRe(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Matches the tag (and tags under it, like #quote/favorite) as a whole word. Group 1 is the space before it. */
export function tagRe(tag: string): RegExp {
	return new RegExp("(^|\\s)#" + escapeRe(cleanTag(tag)) + "(?:/[A-Za-z0-9_/-]+)?(?![A-Za-z0-9_/-])", "gi");
}

/** "#Quote " -> "Quote"; empty falls back to "quote". */
export function cleanTag(tag: string): string {
	return tag.trim().replace(/^#+/, "").replace(/\/+$/, "") || "quote";
}

/** True when a tag from Obsidian's cache ("#quote", "#Quote/favorite") is the quote tag or under it. */
export function isQuoteTag(found: string, tag: string): boolean {
	const a = found.replace(/^#/, "").toLowerCase();
	const b = cleanTag(tag).toLowerCase();
	return a === b || a.startsWith(b + "/");
}

/** What makes two quotes the same quote: their letters and digits, nothing else. */
export function normKey(text: string): string {
	return text
		.normalize("NFKD")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, "");
}

/** [[Folder/Name#Heading|Alias]] -> Alias, or Name. */
export function linkName(inner: string): string {
	const bar = inner.indexOf("|");
	if (bar >= 0) return inner.slice(bar + 1).trim();
	return (inner.split("#")[0].split("/").pop() ?? "").trim();
}

export function joinNames(names: string[]): string {
	const n = names.filter(Boolean);
	if (n.length <= 2) return n.join(" & ");
	return n.slice(0, -1).join(", ") + " & " + n[n.length - 1];
}

function isUpper(ch: string): boolean {
	return ch.toLowerCase() !== ch;
}

function looksLikeName(s: string): boolean {
	const words = s.trim().split(/\s+/).filter(Boolean);
	if (words.length < 1 || words.length > 6 || s.length > 60) return false;
	if ([...s].some((c) => DQ.includes(c))) return false;
	if (!(isUpper(words[0][0]) || /\d/.test(words[0][0]))) return false;
	return words.every((w) => isUpper(w[0]) || PARTICLES.has(w.toLowerCase()));
}

function trimName(s: string): string {
	return s
		.trim()
		.replace(/^[*_]+|[*_]+$/g, "")
		.trim();
}

function countDQ(s: string): number {
	let n = 0;
	for (const c of s) if (DQ.includes(c)) n++;
	return n;
}

export function parseQuoteLine(line: string, tag = "quote"): ParseResult {
	let rest = LINE_RE.exec(line)?.[1] ?? "";
	const tre = tagRe(tag);
	if (!tre.test(rest)) return { skip: "no tag" };
	if (NOT_PROSE_RE.test(rest)) return { skip: "a heading, table or code, not a quote" };
	if (rest.includes("{{") || rest.includes("<%")) return { skip: "a template, not a quote" };
	const notes: string[] = [];
	rest = rest.replace(tagRe(tag), "$1");
	rest = rest.replace(OTHER_TAGS_END_RE, "");
	rest = rest.replace(MARKERS_RE, "").trim();

	let page = "";
	const pm = PAGE_RE.exec(rest);
	if (pm) {
		page = pm[1].replace("–", "-");
		rest = rest.slice(pm[0].length).trimStart();
		// "P.138 a “To stand out…": a stray character or two between the page and the quote
		if (rest && !DQ.includes(rest[0])) {
			for (let i = 1; i < 4; i++) {
				if (i < rest.length && DQ.includes(rest[i])) {
					notes.push(`dropped “${rest.slice(0, i).trim()}” after the page number`);
					rest = rest.slice(i);
					break;
				}
			}
		}
	}

	let author = "";
	const lm = LINKS_END_RE.exec(rest);
	if (lm && lm.index > 0) {
		author = joinNames([...lm[1].matchAll(LINK_RE)].map((x) => linkName(x[1])));
		rest = rest.slice(0, lm.index).trimEnd();
	} else {
		const qm = QUOTED_THEN_NAME_RE.exec(rest);
		const dm = DASH_THEN_NAME_RE.exec(rest);
		if (qm && looksLikeName(trimName(qm[2]))) {
			author = trimName(qm[2]);
			rest = qm[1];
		} else if (dm && looksLikeName(trimName(dm[2]))) {
			author = trimName(dm[2]);
			rest = dm[1];
		}
	}

	// links inside the quote read as their words
	rest = rest.replace(LINK_RE, (_m, inner: string) => linkName(inner));
	let text = rest.trim();
	if (text && DQ.includes(text[0])) {
		text = text.slice(1);
		// Something after the closing mark. A stray character is dropped. Anything more (words, brackets, an emoji)
		// is the note-taker's own remark on the quote, often a disagreement, so the line isn't one for the card.
		let last = -1;
		for (let i = 0; i < text.length; i++) if (DQ.includes(text[i])) last = i;
		const tail = last >= 0 ? text.slice(last + 1).trim() : "";
		if (tail && countDQ(text.slice(0, last + 1)) % 2 === 1) {
			if (tail.length <= 3 && !/[\p{L}\p{So}\p{Sk}]/u.test(tail)) {
				notes.push(`dropped “${tail}” after the quote`);
				text = text.slice(0, last + 1);
			} else {
				return { skip: "has a remark after the quote" };
			}
		}
		if (text && DQ.includes(text[text.length - 1])) text = text.slice(0, -1);
		else if (countDQ(text) % 2 === 0) notes.push("no closing quote mark");
	} else if (text && DQ.includes(text[text.length - 1]) && countDQ(text) % 2 === 1) {
		text = text.slice(0, -1);
		notes.push("no opening quote mark");
	} else if (text.length > 2 && SQ.includes(text[0]) && SQ.includes(text[text.length - 1])) {
		text = text.slice(1, -1);
	}
	text = text.replace(/\s+/g, " ").trim();

	if (!text) return { skip: "no words" };
	if (text.split(" ").length < 2) return { skip: "only one word" };
	return { text, author, page, notes };
}

/**
 * The same words set a little more carefully for the card: curly quote marks, a real dash and ellipsis.
 * Display only. Copying or inserting a quote uses the words as written.
 */
export function typeset(text: string): string {
	return text
		.replace(/\.\.\./g, "…")
		.replace(/(^|[\s([{—–-])"/g, "$1“")
		.replace(/"/g, "”")
		.replace(/(^|[\s([{—–“])'/g, "$1‘")
		.replace(/'/g, "’")
		.replace(/(\D) - (?=\D)/g, "$1 – ");
}
