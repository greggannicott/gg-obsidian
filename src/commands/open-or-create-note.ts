import { App, MarkdownView, Notice, TFile } from "obsidian";

import { selectNoteOrCreateByCategory } from "src/choose-note-by-category-modal";
import { createNoteForCategory } from "src/category-config";
import type { SelectionRange } from "src/editor-utils";
import {
	getTableDomSelection,
	replaceSelectionRangeOrInsert,
} from "src/editor-utils";
import { getAssociationsForFile } from "src/note-associations";
import { TextInputModal } from "src/text-input-modal";
import { getNoteTitle } from "src/utilities";
import { getCategoryDefinition } from "src/categories/registry";

export type OpenOrCreateOutcome = "open" | "insert";

export type OpenOrCreateOptions = {
	preselectCategory?: string;
	currentFile?: TFile | null;
};

// One shared route for opening an existing note or creating a new one. The
// selection and outcome are the only differences between the command-palette
// entry point (open) and the inline selector entry point (insert a link).
export async function runOpenOrCreateNote(
	app: App,
	outcome: OpenOrCreateOutcome,
	options: OpenOrCreateOptions = {},
): Promise<boolean> {
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
	if (outcome === "insert" && !activeView) {
		new Notice("No active editor to insert into");
		return false;
	}

	const editor = activeView?.editor ?? null;
	let selectedText = editor?.getSelection() ?? "";
	let selectedRange: SelectionRange | null = editor && selectedText
		? { from: editor.getCursor("from"), to: editor.getCursor("to") }
		: null;

	// Live Preview tables own their selection in the DOM, so editor.getSelection()
	// can be empty there. Use the same mapped range the other insert flows use.
	if (editor) {
		const tableSelection = getTableDomSelection(editor);
		if (
			tableSelection &&
			(!selectedText || tableSelection.text === selectedText)
		) {
			selectedText = tableSelection.text;
			selectedRange = tableSelection.range;
		}
	}

	const currentFile =
		options.currentFile ??
		activeView?.file ??
		app.workspace.activeEditor?.file ??
		null;

	const selection = await selectNoteOrCreateByCategory(app, {
		currentFile,
		preselectCategory: options.preselectCategory,
		associations: currentFile
			? getAssociationsForFile(app, currentFile)
			: null,
	});
	if (!selection) return false;

	let file: TFile;
	let label: string;
	let created = false;

	if (selection.kind === "create") {
		const createdFile = await createNoteForCategory(
			app,
			selection.category,
			selection.query,
			{
				open: false,
				selectedText,
				sourceFile: currentFile,
				variantId: selection.variantId,
			},
		);
		if (!createdFile) return false;
		file = createdFile;
		const labelFromCreatedNote =
			getCategoryDefinition(selection.category).creation.labelFromCreatedNote === true;
		label =
			labelFromCreatedNote || !selection.query
				? getNoteTitle(app, file)
				: selection.query;
		created = true;
	} else {
		file = selection.file;
		label = selection.label || getNoteTitle(app, file);
		created = selection.created === true;
	}

	if (outcome === "open") {
		await app.workspace.getLeaf(false).openFile(file);
		return true;
	}

	if (!editor) return false;

	const defaultDisplay = selectedText || label || getNoteTitle(app, file);
	const prompt = await TextInputModal.show(app, {
		title: "Text to display",
		placeholder: "Text to display",
		value: defaultDisplay,
	});
	if (prompt.cancelled) return false;

	const displayText = prompt.value.trim() || defaultDisplay;
	const sanitizedDisplay = displayText.replace(/\|/g, "").replace(/]]/g, "]");
	const link =
		sanitizedDisplay === ""
			? `[[${file.basename}]]`
			: `[[${file.basename}|${sanitizedDisplay}]]`;

	const inserted = replaceSelectionRangeOrInsert(
		editor,
		selectedRange,
		selectedText,
		link,
	);
	if (!inserted) return false;

	new Notice(`Inserted link to "${sanitizedDisplay || file.basename}"`);
	if (created) {
		await app.workspace.getLeaf("tab").openFile(file);
	}
	return true;
}
