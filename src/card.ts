// The card: one quote, its author and its book, with "Another" and "Copy".
import { Keymap, setIcon } from "obsidian";
import type QuotebookPlugin from "../main";
import { copyText } from "./format";
import type { Quote } from "./library";
import { typeset } from "./parse";

export interface CardOptions {
	/** A fixed day ("2026-12-25"), for a daily note. Left out, the card follows today. */
	date?: string;
	/** The note the card sits in, so links open the way that note's links do. */
	sourcePath: string;
	/** Show the day above the quote (the sidebar view does; a note already has its own title). */
	eyebrow: boolean;
	buttons: boolean;
}

/** How long a quote is decides its layout, never its text size. */
function lengthOf(text: string): "s" | "m" | "l" | "xl" {
	const n = text.length;
	return n <= 90 ? "s" : n <= 200 ? "m" : n <= 340 ? "l" : "xl";
}

export class QuoteCard {
	readonly el: HTMLElement;
	/** The quote "Another" landed on; null while the card shows the day's own. */
	private browsing: string | null = null;
	private watcher: ResizeObserver | null = null;

	constructor(
		private plugin: QuotebookPlugin,
		parent: HTMLElement,
		private opts: CardOptions,
	) {
		this.el = parent.createDiv({ cls: "qb-card" });
		plugin.cards.add(this);
		this.render();
	}

	destroy(): void {
		this.plugin.cards.delete(this);
		this.watcher?.disconnect();
	}

	private date(): string {
		return this.opts.date ?? this.plugin.today();
	}

	/** The day turned over: back to the day's own quote. */
	newDay(): void {
		if (this.opts.date) return;
		this.browsing = null;
		this.render();
	}

	/** What the card shows: the quote Another landed on while it's still around, otherwise the day's own. */
	current(): Quote | null {
		const lib = this.plugin.library;
		const kept = this.browsing ? lib.get(this.browsing) : null;
		if (kept) return kept;
		this.browsing = null;
		return lib.quoteFor(this.date());
	}

	private another(): void {
		const others = this.plugin.library.others(this.date());
		if (!others.length) return;
		const at = this.browsing ? others.findIndex((q) => q.key === this.browsing) : -1;
		this.browsing = others[(at + 1) % others.length].key;
		this.render(true);
	}

	/** Redraw. With `gently`, the old quote fades out and the new one in (unless the system asks for less motion). */
	render(gently = false): void {
		const calm = this.win().matchMedia("(prefers-reduced-motion: reduce)").matches;
		if (!gently || calm) {
			this.draw();
			return;
		}
		this.el.addClass("qb-leaving");
		this.win().setTimeout(() => {
			this.draw();
			this.el.removeClass("qb-leaving");
		}, 140);
	}

	/** The window the card is in: a note can be dragged out into a window of its own. */
	private win(): Window & typeof globalThis {
		return (this.el.win ?? window) as Window & typeof globalThis;
	}

	private draw(): void {
		const { el, plugin } = this;
		this.watcher?.disconnect();
		el.empty();
		el.toggleClass("qb-theme-font", plugin.settings.font === "theme");
		el.toggleClass("qb-in-note", !this.opts.eyebrow);
		// Until the vault has been read for the reader's own quotes, wait rather than show one quote and swap it.
		const waiting = !plugin.library.scanned && plugin.settings.source !== "mike";
		el.toggleClass("qb-waiting", waiting);
		el.removeClass("qb-tight");
		if (waiting) return;
		const q = this.current();
		el.toggleClass("qb-is-empty", !q);
		if (!q) {
			el.removeAttribute("data-len");
			this.drawEmpty();
			return;
		}
		el.dataset.len = lengthOf(q.text);

		const back = () => {
			this.browsing = null;
			this.render(true);
		};
		if (this.opts.eyebrow) {
			// The line above the quote says which day it is, or, after "Another", is the way back to today's.
			if (this.browsing) {
				const b = el.createEl("button", { cls: "qb-eyebrow qb-back", attr: { type: "button", "aria-label": "Back to today’s quote" } });
				setIcon(b.createSpan({ cls: "qb-btn-icon" }), "arrow-left");
				b.createSpan({ text: "Today’s quote" });
				b.addEventListener("click", back);
			} else {
				el.createDiv({ cls: "qb-eyebrow", text: window.moment(this.date(), "YYYY-MM-DD").format("dddd, MMMM D") });
			}
		}

		// The opening mark sits outside the part that scrolls, so it never fades or scrolls away with the words.
		const quote = el.createDiv({ cls: "qb-quote", attr: { "aria-live": "polite" } });
		quote.createSpan({ cls: "qb-mark", text: "“", attr: { "aria-hidden": "true" } });
		const body = quote.createDiv({ cls: "qb-body" });
		// A div, not a <blockquote>: themes and snippets give blockquotes borders and quote marks of their own.
		body.createDiv({ cls: "qb-text", text: typeset(q.text), attr: { role: "blockquote" } });

		const foot = el.createDiv({ cls: "qb-foot" });
		const by = foot.createDiv({ cls: "qb-by" });
		by.createDiv({ cls: "qb-rule" });
		if (q.author) this.name(by.createDiv({ cls: "qb-author" }), q.author, q.author.includes(" & ") ? null : q.author);
		if (q.book) {
			const src = by.createDiv({ cls: "qb-source" + (q.isBook ? " qb-is-book" : "") });
			this.name(src, q.book, q.path ?? q.book);
			if (q.page && q.isBook) src.createSpan({ cls: "qb-page", text: `p. ${q.page}` });
		}

		if (this.opts.buttons) {
			const actions = foot.createDiv({ cls: "qb-actions" });
			if (this.browsing && !this.opts.eyebrow) {
				const label = this.opts.date && this.opts.date !== plugin.today() ? "That day’s quote" : "Today’s quote";
				this.button(actions, "undo-2", label, `Back to ${label.toLowerCase()}`, back);
			}
			if (plugin.library.size() > 1) this.button(actions, "shuffle", "Another", "Show another quote", () => this.another());
			const copy = this.button(actions, "copy", "Copy", "Copy this quote", () => {
				void this.win().navigator.clipboard.writeText(copyText(q)).then(() => {
					copy.empty();
					setIcon(copy.createSpan({ cls: "qb-btn-icon" }), "check");
					copy.createSpan({ cls: "qb-btn-label", text: "Copied" });
					this.win().setTimeout(() => {
						if (!copy.isConnected) return;
						copy.empty();
						setIcon(copy.createSpan({ cls: "qb-btn-icon" }), "copy");
						copy.createSpan({ cls: "qb-btn-label", text: "Copy" });
					}, 1600);
				});
			});
		}

		// A long quote in a short pane: first the card closes up (less padding, the buttons beside the credit as
		// icons) with the words the same size. If that still isn't enough, the words scroll, the credit stays in
		// view, and a soft fade at the bottom says there's more. A card in a note is as tall as it needs to be.
		if (this.opts.eyebrow) {
			const fade = () => body.toggleClass("qb-more", body.scrollHeight - body.clientHeight - body.scrollTop > 4);
			const fit = () => {
				el.removeClass("qb-tight");
				if (body.scrollHeight - body.clientHeight > 1) el.addClass("qb-tight");
				fade();
			};
			body.addEventListener("scroll", fade, { passive: true });
			this.watcher = new (this.win().ResizeObserver)(fit);
			if (el.parentElement) this.watcher.observe(el.parentElement);
			fit();
		}
	}

	/** A name that links to its note when the vault has one, and is plain text when it doesn't. */
	private name(parent: HTMLElement, text: string, linktext: string | null): void {
		const { app } = this.plugin;
		const dest = linktext ? app.metadataCache.getFirstLinkpathDest(linktext, this.opts.sourcePath) : null;
		if (!dest) {
			parent.createSpan({ cls: "qb-name", text: typeset(text) });
			return;
		}
		const a = parent.createEl("a", { cls: "qb-name qb-link", text: typeset(text), href: dest.path, attr: { "data-href": dest.path, "aria-label": `Open ${dest.basename}` } });
		a.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			void app.workspace.openLinkText(dest.path, this.opts.sourcePath, Keymap.isModEvent(e));
		});
		a.addEventListener("auxclick", (e) => {
			if (e.button !== 1) return;
			e.preventDefault();
			void app.workspace.openLinkText(dest.path, this.opts.sourcePath, "tab");
		});
		a.addEventListener("mouseover", (e) => {
			app.workspace.trigger("hover-link", { event: e, source: "quotebook", hoverParent: this.plugin, targetEl: a, linktext: dest.path, sourcePath: this.opts.sourcePath });
		});
	}

	private button(parent: HTMLElement, icon: string, label: string, hint: string, run: () => void): HTMLButtonElement {
		const b = parent.createEl("button", { cls: "qb-btn", attr: { type: "button", "aria-label": hint } });
		setIcon(b.createSpan({ cls: "qb-btn-icon" }), icon);
		b.createSpan({ cls: "qb-btn-label", text: label });
		b.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			run();
		});
		return b;
	}

	/** Only when someone asked for just their own quotes and hasn't tagged any yet. */
	private drawEmpty(): void {
		const { el, plugin } = this;
		const tag = plugin.tag();
		const body = el.createDiv({ cls: "qb-body qb-empty" });
		body.createDiv({ cls: "qb-empty-title", text: "Your first quote goes here" });
		const p = body.createEl("p");
		p.appendText("Add ");
		p.createEl("code", { text: `#${tag}` });
		p.appendText(" to any line in your notes and it shows up in the Quotebook:");
		body.createEl("pre", { cls: "qb-example" }).createEl("code", { text: `- “The words you want to keep.” [[Who said it]] #${tag}` });
		const actions = el.createDiv({ cls: "qb-foot" }).createDiv({ cls: "qb-actions" });
		this.button(actions, "book-open", "Show Mike’s quotes too", "Show Mike’s quotes too", () => {
			plugin.settings.source = "both";
			void plugin.saveSettings();
		});
	}
}
