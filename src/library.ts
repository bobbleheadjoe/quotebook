// The quotes on hand: Mike's (shipped with the plugin) and the reader's own (any line tagged #quote in the vault).
import { App, CachedMetadata, TFile, debounce } from "obsidian";
import bundled from "../data/quotes.json";
import { isQuoteTag, joinNames, linkName, normKey, parseQuoteLine } from "./parse";
import { browseOrder, dailyPick, hash } from "./pick";

export type Source = "both" | "mike" | "mine";

export interface Quote {
	/** Its letters and digits: two quotes with the same key are the same quote. */
	key: string;
	text: string;
	author: string;
	/** The book, or for one of the reader's own quotes the note it was found in. */
	book: string;
	page?: string;
	/** The note a quote of the reader's own lives in. */
	path?: string;
	mine: boolean;
	/** False when a quote of the reader's own sits in a note that isn't about a book (a quote list, a daily note). */
	isBook: boolean;
}

interface Raw {
	text: string;
	author: string;
	book: string;
	page?: string;
}

export const MIKES: Quote[] = (bundled as Raw[]).map((q) => ({ ...q, key: normKey(q.text), mine: false, isBook: true }));

interface Pool {
	byKey: Map<string, Quote>;
	/** Short name -> key, for the record of which quote each day got. */
	byId: Map<string, string>;
	/** The reader's own quotes that didn't come with the plugin. */
	mine: string[];
	/** The quotes that came with the plugin. */
	mikes: string[];
}

/** A short, stable name for a quote, so the record of past days stays small. */
function idOf(key: string): string {
	return hash(key).toString(36);
}

/** How many days of "which quote was shown" are remembered. */
const REMEMBERED_DAYS = 800;

function names(value: unknown): string {
	const list = Array.isArray(value) ? value : value == null ? [] : [value];
	return joinNames(
		list
			.map((v) => String(v).trim())
			.map((v) => {
				const m = /^\[\[([^[\]]+)\]\]$/.exec(v);
				return m ? linkName(m[1]) : v;
			}),
	);
}

function frontmatterTags(cache: CachedMetadata): string[] {
	const t: unknown = cache.frontmatter?.tags ?? cache.frontmatter?.tag;
	const list = Array.isArray(t) ? t : typeof t === "string" ? t.split(/[,\s]+/) : [];
	return list.map((x) => String(x).replace(/^#/, "").toLowerCase());
}

export class Library {
	private mineByFile = new Map<string, Quote[]>();
	private pool: Pool | null = null;
	/** True once the vault has been read for the reader's own quotes. */
	scanned = false;
	private changedSoon: () => void;

	/**
	 * @param shown which quote each day got ("2026-12-25" -> a quote's short name). Once a day's quote has been
	 *   shown it stays that day's quote, even after quotes are added or Obsidian restarts.
	 * @param remember called when `shown` gains a day, so it can be saved.
	 */
	constructor(
		private app: App,
		private settings: () => { source: Source; tag: string },
		private shown: Record<string, string>,
		private remember: () => void,
		onChange: () => void,
	) {
		this.changedSoon = debounce(onChange, 250, true);
	}

	/** Reads every note that carries the quote tag. Notes without it are never opened. */
	async scanAll(): Promise<void> {
		const seen = new Set<string>();
		for (const file of this.app.vault.getMarkdownFiles()) {
			seen.add(file.path);
			await this.scanFile(file, undefined, undefined, true);
		}
		for (const path of [...this.mineByFile.keys()]) if (!seen.has(path)) this.mineByFile.delete(path);
		this.scanned = true;
		this.pool = null;
		this.changedSoon();
	}

	async scanFile(file: TFile, data?: string, cache?: CachedMetadata | null, quiet = false): Promise<void> {
		if (file.extension !== "md") return;
		const tag = this.settings().tag;
		cache = cache ?? this.app.metadataCache.getFileCache(file);
		const lines = new Set<number>();
		for (const t of cache?.tags ?? []) if (isQuoteTag(t.tag, tag)) lines.add(t.position.start.line);
		let found: Quote[] = [];
		if (lines.size) {
			const text = data ?? (await this.app.vault.cachedRead(file));
			const all = text.split("\n");
			const noteAuthor = names(cache?.frontmatter?.author ?? cache?.frontmatter?.authors);
			const bookish = !!noteAuthor || frontmatterTags(cache ?? {}).some((t) => /^book/.test(t));
			for (const n of [...lines].sort((a, b) => a - b)) {
				const got = parseQuoteLine(all[n] ?? "", tag);
				if ("skip" in got) continue;
				found.push({
					key: normKey(got.text),
					text: got.text,
					author: got.author || noteAuthor,
					book: file.basename,
					page: got.page || undefined,
					path: file.path,
					mine: true,
					isBook: bookish || !!got.page,
				});
			}
			found = found.filter((q, i) => q.key && found.findIndex((x) => x.key === q.key) === i);
		}
		const before = JSON.stringify(this.mineByFile.get(file.path) ?? []);
		if (found.length) this.mineByFile.set(file.path, found);
		else this.mineByFile.delete(file.path);
		if (before !== JSON.stringify(found)) {
			this.pool = null;
			if (!quiet) this.changedSoon();
		}
	}

	forget(path: string): void {
		if (this.mineByFile.delete(path)) {
			this.pool = null;
			this.changedSoon();
		}
	}

	/** Call when the source or the tag changes. */
	reset(): void {
		this.pool = null;
	}

	/**
	 * Mike's quotes are always taken in the same turn, whether or not this vault also has them in its own notes
	 * (LifeHQ does), so a "Mike day" shows the same quote in every vault. Where the vault has its own copy, that
	 * copy is the one shown, so the book links to the reader's own note.
	 */
	private getPool(): Pool {
		if (this.pool) return this.pool;
		const src = this.settings().source;
		const own = new Map<string, Quote>();
		for (const path of [...this.mineByFile.keys()].sort()) {
			for (const q of this.mineByFile.get(path) ?? []) if (!own.has(q.key)) own.set(q.key, q);
		}
		const byKey = new Map<string, Quote>();
		const mine: string[] = [];
		const mikes: string[] = [];
		if (src !== "mine") {
			for (const q of MIKES) {
				if (byKey.has(q.key)) continue;
				byKey.set(q.key, (src === "both" && own.get(q.key)) || q);
				mikes.push(q.key);
			}
		}
		if (src !== "mike") {
			for (const [key, q] of own) {
				if (byKey.has(key)) continue;
				byKey.set(key, q);
				mine.push(key);
			}
		}
		const byId = new Map<string, string>();
		for (const key of byKey.keys()) byId.set(idOf(key), key);
		return (this.pool = { byKey, byId, mine, mikes });
	}

	/** How many quotes of the reader's own were found, whatever the source setting. */
	mineCount(): number {
		const keys = new Set<string>();
		for (const list of this.mineByFile.values()) for (const q of list) keys.add(q.key);
		return keys.size;
	}

	size(): number {
		return this.getPool().byKey.size;
	}

	/** Every quote on hand, Mike's first. */
	all(): Quote[] {
		return [...this.getPool().byKey.values()];
	}

	get(key: string): Quote | null {
		return this.getPool().byKey.get(key) ?? null;
	}

	/**
	 * The quote that belongs to a date ("2026-12-25"); null only when there are no quotes at all. Worked out from
	 * the date and the quotes alone, then remembered, so the day keeps its quote whatever is added later.
	 */
	quoteFor(date: string): Quote | null {
		const pool = this.getPool();
		const src = this.settings().source;
		// Each choice of whose quotes keeps its own record, so trying "Only mine" and coming back changes nothing.
		const slot = src === "both" ? date : `${date}|${src}`;
		const kept = pool.byId.get(this.shown[slot] ?? "");
		if (kept) return pool.byKey.get(kept) ?? null;
		const key = dailyPick(pool.mine, pool.mikes, date);
		if (!key) return null;
		if (this.scanned || src === "mike") {
			this.shown[slot] = idOf(key);
			const slots = Object.keys(this.shown);
			if (slots.length > REMEMBERED_DAYS) for (const old of slots.sort().slice(0, slots.length - REMEMBERED_DAYS)) delete this.shown[old];
			this.remember();
		}
		return pool.byKey.get(key) ?? null;
	}

	/** The quotes "Another quote" steps through on a date, after that day's own. */
	others(date: string): Quote[] {
		const pool = this.getPool();
		const todays = this.quoteFor(date)?.key ?? null;
		return browseOrder([...pool.mine, ...pool.mikes], date, todays)
			.map((k) => pool.byKey.get(k))
			.filter((q): q is Quote => !!q);
	}
}
