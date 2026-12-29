// Finding quotes by their words, their author or their book. No Obsidian imports here.

export interface Searchable {
	text: string;
	author: string;
	book: string;
}

/** Lower case, no accents, no apostrophes, and everything that isn't a letter or digit turned into one space. */
export function fold(s: string): string {
	return s
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/['‘’ʼ]/g, "")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

const folded = new WeakMap<Searchable, { names: string; all: string }>();

function foldedOf(q: Searchable): { names: string; all: string } {
	let f = folded.get(q);
	if (!f) {
		const names = fold(q.author) + " | " + fold(q.book);
		f = { names, all: names + " | " + fold(q.text) };
		folded.set(q, f);
	}
	return f;
}

/**
 * The quotes that have every word of the query somewhere in their words, author or book, in the order given,
 * with those whose author or book holds the whole query first. An empty query gives every quote.
 */
export function searchQuotes<T extends Searchable>(quotes: T[], query: string): T[] {
	const terms = fold(query).split(" ").filter(Boolean);
	if (!terms.length) return [...quotes];
	const byName: T[] = [];
	const rest: T[] = [];
	for (const q of quotes) {
		const f = foldedOf(q);
		if (!terms.every((t) => f.all.includes(t))) continue;
		(terms.every((t) => f.names.includes(t)) ? byName : rest).push(q);
	}
	return [...byName, ...rest];
}
