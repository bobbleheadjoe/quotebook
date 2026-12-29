import { App, Editor, HoverPopover, MarkdownRenderChild, Notice, Platform, Plugin, PluginSettingTab, TFile, debounce } from "obsidian";
import type { Setting, SettingDefinitionItem } from "obsidian";
import { QuoteCard } from "./src/card";
import { QuoteSearchModal } from "./src/find";
import { InsertStyle, copyText, insertText } from "./src/format";
import { Library, MIKES, Source } from "./src/library";
import { cleanTag } from "./src/parse";
import { moment } from "./src/moment";
import { dayNumber } from "./src/pick";
import { QuotebookView, VIEW_TYPE } from "./src/view";

/** The parts of Obsidian outside its public API that say how daily notes are named. */
interface AppInternals {
	plugins?: {
		getPlugin?(id: string): { settings?: { daily?: { enabled?: boolean; format?: string } } } | null | undefined;
	};
	internalPlugins?: {
		getPluginById?(id: string): { instance?: { options?: { format?: string } } } | null | undefined;
	};
}

interface QuotebookSettings {
	/** Whose quotes: Mike's and mine, only Mike's, or only mine. */
	source: Source;
	/** The tag that marks a line in the vault as a quote. */
	tag: string;
	font: "serif" | "theme";
	insertAs: InsertStyle;
	/** Set once the Quotebook has been opened for the first time in this vault. */
	welcomed: boolean;
}

/** What's kept in data.json: the settings, and which quote each day got. */
interface Saved extends QuotebookSettings {
	shown?: Record<string, string>;
}

const DEFAULTS: QuotebookSettings = { source: "both", tag: "quote", font: "serif", insertAs: "quote", welcomed: false };

/** The lines of a ```quotebook block: "date: 2026-12-25", "buttons: no". */
function readOptions(source: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const line of source.split("\n")) {
		const m = /^\s*([A-Za-z]+)\s*:\s*(.*?)\s*$/.exec(line);
		if (m) out[m[1].toLowerCase()] = m[2];
	}
	return out;
}

export default class QuotebookPlugin extends Plugin {
	settings: QuotebookSettings = { ...DEFAULTS };
	library!: Library;
	/** Every card on screen, so they can all follow a change. */
	cards = new Set<QuoteCard>();
	hoverPopover: HoverPopover | null = null;
	private day = "";
	/** Which quote each day got: "2026-12-25" -> a quote's short name. */
	private shown: Record<string, string> = {};

	async onload(): Promise<void> {
		const saved = (await this.loadData()) as Partial<Saved> | null;
		const { shown, ...settings } = saved ?? {};
		this.settings = Object.assign({}, DEFAULTS, settings);
		this.shown = shown && typeof shown === "object" ? shown : {};
		this.day = this.today();
		const rememberSoon = debounce(() => void this.save(), 1000, true);
		this.library = new Library(
			this.app,
			() => ({ source: this.settings.source, tag: this.tag() }),
			this.shown,
			rememberSoon,
			() => this.refresh(),
		);

		this.registerView(VIEW_TYPE, (leaf) => new QuotebookView(leaf, this));
		this.registerHoverLinkSource("quotebook", { display: "Quotebook", defaultMod: true });
		this.addRibbonIcon("quote", "Quotebook", () => void this.open());
		this.addCommand({ id: "open", name: "Open Quotebook", callback: () => void this.open() });
		this.addCommand({ id: "insert", name: "Insert today's quote", editorCallback: (editor, ctx) => this.insert(editor, ctx.file?.path ?? "") });
		this.addCommand({ id: "copy", name: "Copy today's quote", callback: () => void this.copy() });
		this.addCommand({ id: "search", name: "Search quotes", callback: () => this.search() });
		this.addSettingTab(new QuotebookSettingTab(this.app, this));

		this.registerMarkdownCodeBlockProcessor("quotebook", (source, el, ctx) => {
			const opts = readOptions(source);
			const wrap = el.createDiv({ cls: "qb-block" });
			let date: string | undefined;
			let unread = "";
			if (opts.date && opts.date.toLowerCase() !== "today") {
				if (Number.isFinite(dayNumber(opts.date))) date = opts.date;
				else unread = opts.date;
			} else if (!opts.date) {
				date = this.dateOfNote(ctx.sourcePath) ?? undefined;
			}
			const card = new QuoteCard(this, wrap, { date, sourcePath: ctx.sourcePath, eyebrow: false, buttons: !/^(no|off|false|hide)$/i.test(opts.buttons ?? "") });
			if (unread) wrap.createDiv({ cls: "qb-note", text: `“${unread}” isn’t a date Quotebook can read (write it like 2026-12-25), so this is today’s quote.` });
			const child = new MarkdownRenderChild(wrap);
			child.onunload = () => card.destroy();
			ctx.addChild(child);
		});

		this.app.workspace.onLayoutReady(() => void this.start(saved === null));
		// The day turns over while Obsidian is open.
		this.registerInterval(window.setInterval(() => this.tick(), 30 * 1000));
	}

	private async start(firstRun: boolean): Promise<void> {
		const { vault, metadataCache } = this.app;
		await this.library.scanAll();
		this.refresh();
		this.registerEvent(metadataCache.on("changed", (file, data, cache) => void this.library.scanFile(file, data, cache)));
		// A book's note appearing, moving or going changes whether its title is a link.
		const relink = debounce(() => this.refresh(), 400, true);
		this.registerEvent(
			vault.on("create", (f) => {
				if (f instanceof TFile && f.extension === "md") relink();
			}),
		);
		this.registerEvent(
			vault.on("delete", (f) => {
				this.library.forget(f.path);
				relink();
			}),
		);
		this.registerEvent(
			vault.on("rename", (f, old) => {
				this.library.forget(old);
				if (f instanceof TFile) void this.library.scanFile(f);
				relink();
			}),
		);
		// A vault still being indexed when Obsidian opened: look once more when that's finished.
		const ref = metadataCache.on("resolved", () => {
			metadataCache.offref(ref);
			void this.library.scanAll();
		});
		this.registerEvent(ref);

		if (firstRun || !this.settings.welcomed) {
			this.settings.welcomed = true;
			await this.save();
			await this.open(!Platform.isMobile);
		}
	}

	today(): string {
		return moment().format("YYYY-MM-DD");
	}

	tag(): string {
		return cleanTag(this.settings.tag);
	}

	private tick(): void {
		const now = this.today();
		if (now === this.day) return;
		this.day = now;
		for (const card of this.cards) card.newDay();
	}

	/** Redraw every card: the quotes on hand, a setting, or a book's note changed. */
	refresh(): void {
		for (const card of this.cards) card.render();
	}

	private async save(): Promise<void> {
		const data: Saved = { ...this.settings, shown: this.shown };
		await this.saveData(data);
	}

	async saveSettings(): Promise<void> {
		await this.save();
		this.library.reset();
		this.refresh();
	}

	/** The Quotebook lives in the right sidebar, beside whatever is being worked on. */
	async open(reveal = true): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) {
			const made = workspace.getRightLeaf(false);
			if (!made) return;
			leaf = made;
			await leaf.setViewState({ type: VIEW_TYPE, active: reveal });
		}
		if (reveal) await workspace.revealLeaf(leaf);
	}

	private search(): void {
		if (!this.library.size()) {
			new Notice(`No quotes yet. Tag a line #${this.tag()} and it joins the Quotebook.`);
			return;
		}
		new QuoteSearchModal(this).open();
	}

	/** Show one quote on the Quotebook's card in the sidebar. */
	async showQuote(key: string): Promise<void> {
		await this.open();
		const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) return;
		await leaf.loadIfDeferred();
		if (leaf.view instanceof QuotebookView) leaf.view.show(key);
	}

	/** The day a note is about, when its name is a date (a daily note): its block shows that day's quote. */
	dateOfNote(path: string): string | null {
		const base = (path.split("/").pop() ?? "").replace(/\.md$/i, "");
		const iso = /\d{4}-\d{2}-\d{2}/.exec(base)?.[0];
		if (iso && Number.isFinite(dayNumber(iso))) return iso;
		const m = moment(base, this.dailyFormat(), true);
		return m.isValid() ? m.format("YYYY-MM-DD") : null;
	}

	private dailyFormat(): string {
		const app = this.app as App & AppInternals;
		const periodic = app.plugins?.getPlugin?.("periodic-notes")?.settings?.daily;
		if (periodic?.enabled && periodic.format) return periodic.format;
		return app.internalPlugins?.getPluginById?.("daily-notes")?.instance?.options?.format || "YYYY-MM-DD";
	}

	/** On an empty line it goes right there; otherwise below the line the cursor is on, never in the middle of it. */
	private put(editor: Editor, text: string): void {
		if (editor.somethingSelected()) {
			editor.replaceSelection(text);
			return;
		}
		const at = editor.getCursor();
		const line = editor.getLine(at.line);
		const lead = line.trim() === "" ? "" : "\n\n";
		const where = lead ? { line: at.line, ch: line.length } : { line: at.line, ch: 0 };
		editor.replaceRange(lead + text, where, lead ? where : { line: at.line, ch: line.length });
		const added = (lead + text).split("\n");
		editor.setCursor({ line: where.line + added.length - 1, ch: 0 });
	}

	private insert(editor: Editor, sourcePath: string): void {
		const q = this.library.quoteFor(this.today());
		if (!q) {
			new Notice(`No quotes yet. Tag a line #${this.tag()} and it joins the Quotebook.`);
			return;
		}
		const linked = q.isBook && !!this.app.metadataCache.getFirstLinkpathDest(q.path ?? q.book, sourcePath);
		this.put(editor, insertText(q, this.settings.insertAs, linked));
	}

	private async copy(): Promise<void> {
		const q = this.library.quoteFor(this.today());
		if (!q) {
			new Notice(`No quotes yet. Tag a line #${this.tag()} and it joins the Quotebook.`);
			return;
		}
		await navigator.clipboard.writeText(copyText(q));
		new Notice("Today’s quote is on your clipboard.");
	}
}

class QuotebookSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: QuotebookPlugin,
	) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		// Always read the settings through the plugin, never from a copy taken here: Obsidian keeps what this returns.
		const plugin = this.plugin;
		const mine = plugin.library.mineCount();
		const tag = plugin.tag();

		const from = createFragment();
		from.appendText(`Mike’s are ${MIKES.length} quotes from the books he’s read. His book notes come with `);
		from.createEl("a", { text: "LifeHQ", href: "https://lifehq.practicalpkm.com" });
		from.appendText(`. Yours are the lines tagged #${tag} in this vault: ${mine === 0 ? "none yet" : mine === 1 ? "1 so far" : `${mine} so far`}.`);

		const rescan = debounce(
			async () => {
				await plugin.library.scanAll();
				this.update();
			},
			700,
			true,
		);

		return [
			{
				name: "Quotes from",
				desc: from,
				render: (setting: Setting) => {
					setting.addDropdown((d) =>
						d
							.addOption("both", "Mike’s and mine")
							.addOption("mike", "Only Mike’s")
							.addOption("mine", "Only mine")
							.setValue(plugin.settings.source)
							.onChange(async (v) => {
								plugin.settings.source = v as Source;
								await plugin.saveSettings();
							}),
					);
				},
			},
			{
				name: "Your quote tag",
				desc: `Put this tag on any line to add it to the Quotebook, like: - “The words you want to keep.” [[Who said it]] #${tag}`,
				render: (setting: Setting) => {
					setting.addText((t) =>
						t
							.setPlaceholder(DEFAULTS.tag)
							.setValue(plugin.settings.tag)
							.onChange(async (v) => {
								plugin.settings.tag = cleanTag(v);
								await plugin.saveSettings();
								rescan();
							}),
					);
				},
			},
			{
				name: "Typeface",
				desc: "The quote is set in a book serif. Pick the other option to use the same font as your notes.",
				render: (setting: Setting) => {
					setting.addDropdown((d) =>
						d
							.addOption("serif", "Book serif")
							.addOption("theme", "Same as my notes")
							.setValue(plugin.settings.font)
							.onChange(async (v) => {
								plugin.settings.font = v as "serif" | "theme";
								await plugin.saveSettings();
							}),
					);
				},
			},
			{
				name: "Insert as",
				desc: "How “Insert today’s quote” writes the quote into a note.",
				render: (setting: Setting) => {
					setting.addDropdown((d) =>
						d
							.addOption("quote", "A quote (>)")
							.addOption("callout", "A quote callout")
							.setValue(plugin.settings.insertAs)
							.onChange(async (v) => {
								plugin.settings.insertAs = v as InsertStyle;
								await plugin.saveSettings();
							}),
					);
				},
			},
		];
	}
}
