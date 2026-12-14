import {
	App,
	Editor,
	EditorPosition,
	EditorSuggest,
	EditorSuggestContext,
	EditorSuggestTriggerInfo,
	Plugin,
	TFile,
} from "obsidian";
import { insertLinkByCategory } from "./commands/insert-link-by-category";
import { insertLinkByTopic } from "./commands/insert-link-by-topic";
import { insertProjectLink } from "./commands/insert-project-link";
import { insertProjectNote } from "./commands/insert-project-note";
import { insertTaskLinks } from "./commands/insert-task-links";
import { insertInboxLink } from "./commands/insert-inbox-link";
import { insertRecentlyCreatedNote } from "./commands/insert-recently-created-note";
import { insertExperiment } from "./commands/insert-experiment";
import type { SelectionRange } from "./editor-utils";
import { createNote } from "./commands/create-note";
import { runOpenOrCreateNote } from "./commands/open-or-create-note";
import { TextInputModal } from "./text-input-modal";
import { MarkdownView } from "obsidian";

type MenuAction = {
	kind: "action";
	label: string;
	run: (app: App) => Promise<boolean>;
};

type MenuEntry = MenuAction | { kind: "divider" };

// The entries shown by the `:::` trigger. Hard-coded (not derived from
// registered commands) so the labels, dividers and ordering stay stable.
const DIVIDER: MenuEntry = { kind: "divider" };

const MENU: MenuEntry[] = [
	{ kind: "action", label: "Insert Link by Category", run: (app) => insertLinkByCategory(app) },
	{ kind: "action", label: "Insert Link by Topic", run: (app) => insertLinkByTopic(app) },
	DIVIDER,
	{ kind: "action", label: "Insert New Note", run: (app) => insertCreateNote(app) },
	{
		kind: "action",
		label: "Insert Note...",
		run: (app) => runOpenOrCreateNote(app, "insert"),
	},
	{
		kind: "action",
		label: "Insert Recently Created Note",
		run: (app) => insertRecentlyCreatedNote(app),
	},
	{ kind: "action", label: "Insert Inbox Link", run: (app) => insertInboxLink(app) },
	{
		kind: "action",
		label: "Insert Journal Link",
		run: (app) => insertLinkByCategory(app, { preselectCategory: "Journal" }),
	},
	DIVIDER,
	{ kind: "action", label: "Insert Experiment", run: (app) => insertExperiment(app) },
	DIVIDER,
	{ kind: "action", label: "Insert Project", run: (app) => insertProjectLink(app) },
	{ kind: "action", label: "Insert Tasks", run: (app) => insertTaskLinks(app) },
	{ kind: "action", label: "Insert Project Note", run: (app) => insertProjectNote(app) },
];

function isInCodeBlockOrFrontmatter(
	app: App,
	file: TFile,
	cursor: EditorPosition,
): boolean {
	const cache = app.metadataCache.getFileCache(file);
	if (!cache) return false; // fail open when the cache is cold
	const fm = cache.frontmatterPosition;
	if (fm && cursor.line >= fm.start.line && cursor.line <= fm.end.line) {
		return true;
	}
	for (const section of cache.sections ?? []) {
		if (
			section.type === "code" &&
			cursor.line >= section.position.start.line &&
			cursor.line <= section.position.end.line
		) {
			return true;
		}
	}
	return false;
}


async function insertCreateNote(app: App): Promise<boolean> {
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
	if (!activeView) {
		new (await import("obsidian")).Notice("No active editor to insert into");
		return false;
	}
	const editor = activeView.editor;
	const selectedText = editor.getSelection() ?? "";
	const selectedRange: SelectionRange | null = selectedText
		? { from: editor.getCursor("from"), to: editor.getCursor("to") }
		: null;

	const file = await createNote(app, "inline");
	if (!file) return false;

	const defaultDisplay = selectedText || file.basename;
	const prompt = await TextInputModal.show(app, {
		title: "Text to display",
		placeholder: "Text to display",
		value: defaultDisplay,
	});
	if (prompt.cancelled) return false;

	const displayText = prompt.value.trim() || defaultDisplay;
	const sanitizedDisplay = displayText.replace(/\|/g, "").replace(/]]/g, "]");
	const link = sanitizedDisplay === ""
		? `[[${file.basename}]]`
		: `[[${file.basename}|${sanitizedDisplay}]]`;

	const { replaceSelectionRangeOrInsert } = await import("./editor-utils");
	const inserted = replaceSelectionRangeOrInsert(
		editor,
		selectedRange,
		selectedText,
		link,
	);
	if (!inserted) return false;

	new (await import("obsidian")).Notice(`Inserted link to "${sanitizedDisplay || file.basename}"`);
	await app.workspace.getLeaf("tab").openFile(file);
	return true;
}

class ThreeColonsSuggest extends EditorSuggest<MenuEntry> {
	constructor(app: App) {
		super(app);
	}

	onTrigger(
		cursor: EditorPosition,
		editor: Editor,
		file: TFile | null,
	): EditorSuggestTriggerInfo | null {
		if (!file) return null;
		if (isInCodeBlockOrFrontmatter(this.app, file, cursor)) return null;

		const before = editor.getLine(cursor.line).substring(0, cursor.ch);
		// `:::` preceded by start-of-line or whitespace, followed by word chars.
		const match = before.match(/(^|\s)(:::\w*)$/);
		if (!match) return null;

		const token = match[2];
		const tokenStartCh = cursor.ch - token.length;

		return {
			start: { line: cursor.line, ch: tokenStartCh },
			end: { line: cursor.line, ch: cursor.ch },
			query: token.slice(3),
		};
	}

	getSuggestions(context: EditorSuggestContext): MenuEntry[] {
		const q = context.query.toLowerCase();
		if (q === "") return [...MENU];
		return MENU.filter(
			(entry): entry is MenuAction =>
				entry.kind === "action" && entry.label.toLowerCase().includes(q),
		);
	}

	renderSuggestion(value: MenuEntry, el: HTMLElement): void {
		if (value.kind === "divider") {
			el.addClass("conductor-inline-selector-divider");
			el.setAttr("aria-disabled", "true");
			el.createEl("hr", { cls: "conductor-inline-selector-divider-line" });
			return;
		}
		el.setText(value.label);
	}

	selectSuggestion(value: MenuEntry, evt: MouseEvent | KeyboardEvent): void {
		if (value.kind === "divider") {
			evt.preventDefault();
			return;
		}
		const ctx = this.context;
		if (!ctx) {
			this.close();
			return;
		}
		const editor = ctx.editor;
		const start = { line: ctx.start.line, ch: ctx.start.ch };
		const end = { line: ctx.end.line, ch: ctx.end.ch };
		const original = editor.getRange(
			ctx.start as EditorPosition,
			ctx.end as EditorPosition,
		);
		this.close();
		void this.runEntry(value, editor, start, end, original);
	}

	private async runEntry(
		entry: MenuAction,
		editor: Editor,
		start: { line: number; ch: number },
		end: { line: number; ch: number },
		original: string,
	): Promise<void> {
		// Remove the trigger text first so the command inserts where it was.
		editor.replaceRange("", start as EditorPosition, end as EditorPosition);
		editor.setCursor(start as EditorPosition);
		try {
			editor.focus();
		} catch {
			// ignore
		}

		const beforeValue = editor.getValue();
		const inserted = await entry.run(this.app);
		if (!inserted) {
			// Restore the document byte-for-byte and leave the cursor after it.
			editor.replaceRange(original, start as EditorPosition);
			editor.setCursor({
				line: start.line,
				ch: start.ch + original.length,
			});
		} else {
			// Leave the cursor after whatever the command inserted, so typing
			// continues past the new link rather than before it.
			const insertedLength = editor.getValue().length - beforeValue.length;
			if (insertedLength >= 0) {
				const endOffset = editor.posToOffset(start as EditorPosition) + insertedLength;
				editor.setCursor(editor.offsetToPos(endOffset));
			}
		}
	}
}

export function registerInsertLinkSuggest(plugin: Plugin): void {
	plugin.registerEditorSuggest(new ThreeColonsSuggest(plugin.app));
}