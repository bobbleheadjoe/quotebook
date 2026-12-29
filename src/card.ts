// The card: one quote, its author and its book, with "Another" and "Copy".
import { Keymap, setIcon } from "obsidian";
import type QuotebookPlugin from "../main";
import { copyText } from "./format";
import type { Quote } from "./library";
import { moment } from "./moment";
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

	/** Show one particular quote (the one picked in "Search quotes"), with the same way back as after "Another". */
	show(key: string): void {
		this.browsing = this.plugin.library.quoteFor(this.date())?.key === key ? null : key;
		this.render(true);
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
	private win(): Window & typeof window {
		return (this.el.win ?? window) as Window & typeof window;
	}

	private draw(): void {
		const { el, plugin } = this;
		el.empty();
		el.toggleClass("qb-theme-font", plugin.settings.font === "theme");
		el.toggleClass("qb-in-note", !this.opts.eyebrow);
		// Until the vault has been read for the reader's own quotes, wait rather than show one quote and swap it.
		const waiting = !plugin.library.scanned && plugin.settings.source !== "mike";
		el.toggleClass("qb-waiting", waiting);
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
		// In the sidebar or a tab, the top line holds the day (or, after "Another", the way back to today's) and the
		// buttons, as small icons, so the quote and its credit get the whole width below.
		let head: HTMLElement | null = null;
		if (this.opts.eyebrow) {
			head = el.createDiv({ cls: "qb-head" });
			if (this.browsing) {
				const b = head.createEl("button", { cls: "qb-eyebrow qb-back", attr: { type: "button", "aria-label": "Back to today’s quote" } });
				setIcon(b.createSpan({ cls: "qb-btn-icon" }), "arrow-left");
				b.createSpan({ text: "Today’s quote" });
				b.addEventListener("click", back);
			} else {
				const day = moment(this.date(), "YYYY-MM-DD");
				const eyebrow = head.createDiv({ cls: "qb-eyebrow", attr: { "aria-label": day.format("dddd, MMMM D") } });
				eyebrow.createSpan({ cls: "qb-day-long", text: day.format("dddd, MMMM D") });
				eyebrow.createSpan({ cls: "qb-day-short", text: day.format("ddd, MMM D") });
			}
		}

		// The whole quote, always: a card is as tall as its words, and a pane too short for it scrolls as a whole.
		const quote = el.createDiv({ cls: "qb-quote", attr: { "aria-live": "polite" } });
		// A div, not a <blockquote>: themes and snippets give blockquotes borders and quote marks of their own.
		quote.createDiv({ cls: "qb-text", text: typeset(q.text), attr: { role: "blockquote" } });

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
			const actions = (head ?? foot).createDiv({ cls: "qb-actions" });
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
