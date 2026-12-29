import { ItemView, WorkspaceLeaf } from "obsidian";
import type QuotebookPlugin from "../main";
import { QuoteCard } from "./card";

export const VIEW_TYPE = "quotebook";

export class QuotebookView extends ItemView {
	private card: QuoteCard | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: QuotebookPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return "Quotebook";
	}

	getIcon(): string {
		return "quote";
	}

	async onOpen(): Promise<void> {
		this.contentEl.empty();
		this.contentEl.addClass("qb-view");
		const stage = this.contentEl.createDiv({ cls: "qb-stage" });
		this.card = new QuoteCard(this.plugin, stage, { sourcePath: "", eyebrow: true, buttons: true });
	}

	show(key: string): void {
		this.card?.show(key);
	}

	async onClose(): Promise<void> {
		this.card?.destroy();
		this.card = null;
	}
}
