// A quote as plain text: for the clipboard and for dropping into a note. No Obsidian imports here.

export interface Creditable {
	text: string;
	author: string;
	book: string;
	page?: string;
	isBook: boolean;
}

export type InsertStyle = "quote" | "callout";

/** “Words.” — Author, Book */
export function copyText(q: Creditable): string {
	const by = [q.author, q.isBook ? q.book : ""].filter(Boolean).join(", ");
	return `“${q.text}”` + (by ? ` — ${by}` : "");
}

/**
 * The quote as Markdown for a note. `bookLink` is true when the vault has a note for the book, so the title
 * becomes a link to it; otherwise the title is set in italics and no empty link is left behind. A quote of the
 * reader's own from a note that isn't about a book is credited to its author alone.
 */
export function insertText(q: Creditable, style: InsertStyle, bookLink: boolean): string {
	const book = q.isBook && q.book ? (bookLink ? `[[${q.book}]]` : `*${q.book}*`) : "";
	const page = book && q.page ? `, p. ${q.page}` : "";
	const by = [q.author, book].filter(Boolean).join(", ") + page;
	if (style === "callout") return `> [!quote] ${by || "Quote"}\n> ${q.text}\n`;
	return `> “${q.text}”` + (by ? `\n> — ${by}` : "") + "\n";
}
