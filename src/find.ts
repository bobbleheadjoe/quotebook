// "Search quotes": a picker over every quote on hand. The one picked is shown on the Quotebook's card.
import { SuggestModal } from "obsidian";
import type QuotebookPlugin from "../main";
import type { Quote } from "./library";
import { typeset } from "./parse";
import { searchQuotes } from "./search";

export class QuoteSearchModal extends SuggestModal<Quote> {
	constructor(private plugin: QuotebookPlugin) {
		super(plugin.app);
		this.setPlaceholder("Search quotes by words, author or book");
		this.emptyStateText = "No quotes match.";
	}

	getSuggestions(query: string): Quote[] {
		return searchQuotes(this.plugin.library.all(), query);
	}

	renderSuggestion(q: Quote, el: HTMLElement): void {
		const content = el.createDiv({ cls: "suggestion-content" });
		content.createDiv({ cls: "suggestion-title", text: typeset(q.text) });
		const by = [q.author, q.book].filter(Boolean).map(typeset).join(", ");
		if (by) content.createDiv({ cls: "suggestion-note", text: by });
	}

	onChooseSuggestion(q: Quote): void {
		void this.plugin.showQuote(q.key);
	}
}
