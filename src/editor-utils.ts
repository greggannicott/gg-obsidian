import { App, Editor, Notice } from "obsidian";

export type EditorLike = Editor;
export type EditorPosition = { line: number; ch: number };
export type SelectionRange = { from: EditorPosition; to: EditorPosition };

export interface SelectedEditorContent {
	lines: string[];
	range: SelectionRange;
}

export interface LineReplacement {
	lineIndex: number;
	newLine: string;
}

export const getActiveEditorOrNotify = (app: App): EditorLike | null => {
	const editor = app.workspace.activeEditor?.editor;
	if (!editor) {
		new Notice("No active editor found");
		return null;
	}
	return editor;
};

export const getSelectedEditorContent = (
	editor: EditorLike,
): SelectedEditorContent => {
	const selectedText = editor.getSelection();
	if (!selectedText) {
		return getCurrentLineContent(editor);
	}

	const range = {
		from: editor.getCursor("from"),
		to: editor.getCursor("to"),
	};
	return { lines: selectedText.split("\n"), range };
};

export const getCurrentLineContent = (
	editor: EditorLike,
): SelectedEditorContent => {
	const cursor = editor.getCursor();
	const line = editor.getLine(cursor.line);
	const range = {
		from: { line: cursor.line, ch: 0 },
		to: { line: cursor.line, ch: line.length },
	};
	return { lines: [line], range };
};

// Insert markdown list lines at the cursor, adapting to the current line: a
// bare list marker or checkbox is replaced, an empty line is filled, and a
// checkbox with content or plain text gets the lines appended below.
export const insertListLines = (
	editor: EditorLike,
	lines: string[],
): void => {
	if (lines.length === 0) return;
	const cursorLine = editor.getCursor().line;
	const line = editor.getLine(cursorLine);
	const bareListMatch = line.match(/^(\s*)(?:- \[ \]|[-*+])\s*$/);
	const checkboxWithContentMatch = line.match(/^(\s*)- \[ \]/);
	const emptyLineMatch = line.match(/^\s*$/);

	if (bareListMatch) {
		const indent = bareListMatch[1];
		const replacement = lines.map((l) => `${indent}${l}`).join("\n");
		editor.replaceRange(
			replacement,
			{ line: cursorLine, ch: 0 },
			{ line: cursorLine, ch: line.length },
		);
		const lastInserted = `${indent}${lines[lines.length - 1] ?? ""}`;
		editor.setCursor({
			line: cursorLine + lines.length - 1,
			ch: lastInserted.length,
		});
	} else if (checkboxWithContentMatch) {
		const indent = checkboxWithContentMatch[1];
		const insertion = lines.map((l) => `${indent}${l}`).join("\n");
		editor.replaceRange("\n" + insertion, {
			line: cursorLine,
			ch: line.length,
		});
		const lastInserted = `${indent}${lines[lines.length - 1] ?? ""}`;
		editor.setCursor({
			line: cursorLine + lines.length,
			ch: lastInserted.length,
		});
	} else if (emptyLineMatch) {
		editor.replaceRange(
			lines.join("\n"),
			{ line: cursorLine, ch: 0 },
			{ line: cursorLine, ch: line.length },
		);
		const lastInserted = lines[lines.length - 1] ?? "";
		editor.setCursor({
			line: cursorLine + lines.length - 1,
			ch: lastInserted.length,
		});
	} else {
		editor.replaceRange("\n" + lines.join("\n"), {
			line: cursorLine,
			ch: line.length,
		});
		const lastInserted = lines[lines.length - 1] ?? "";
		editor.setCursor({
			line: cursorLine + lines.length,
			ch: lastInserted.length,
		});
	}
};

// Replace a captured selection range with `text` when its contents are
// unchanged; otherwise show a notice and return false so the caller can decide
// what to do. When `range` is null, insert at the cursor. Mirrors the
// safety check in create-quote's replaceSelection.
export const replaceSelectionRangeOrInsert = (
	editor: EditorLike,
	range: SelectionRange | null,
	expectedText: string,
	text: string,
): boolean => {
	if (range) {
		if (editor.getRange(range.from, range.to) !== expectedText) {
			new Notice("Source text changed; left the selection untouched.");
			return false;
		}
		editor.replaceRange(text, range.from, range.to);
		const textLines = text.split("\n");
		const endLine = range.from.line + textLines.length - 1;
		const endCh =
			textLines.length === 1
				? range.from.ch + textLines[0].length
				: textLines[textLines.length - 1].length;
		editor.setCursor({ line: endLine, ch: endCh });
		return true;
	}
	const from = editor.getCursor();
	editor.replaceRange(text, from);
	const textLines = text.split("\n");
	const endLine = from.line + textLines.length - 1;
	const endCh =
		textLines.length === 1
			? from.ch + textLines[0].length
			: textLines[textLines.length - 1].length;
	editor.setCursor({ line: endLine, ch: endCh });
	return true;
};

export const replaceLinesInEditor = (
	editor: EditorLike,
	selectedEditorContent: SelectedEditorContent,
	replacements: LineReplacement[],
) => {
	if (replacements.length === 0) return;

	const updatedLines = [...selectedEditorContent.lines];
	replacements.forEach(({ lineIndex, newLine }) => {
		updatedLines[lineIndex] = newLine;
	});

	const newText = updatedLines.join("\n");
	editor.replaceRange(
		newText,
		selectedEditorContent.range.from,
		selectedEditorContent.range.to,
	);
};

// The real selection API is CodeMirror 6, which Obsidian's Editor wraps but
// doesn't type. Only the members used here are declared.
type EditorWithCm = EditorLike & {
	cm: {
		posAtDOM(node: Node): number;
		contentDOM: HTMLElement;
		state: { doc: { lineAt(pos: number): { number: number } } };
	};
};

export interface TableDomSelection {
	text: string;
	range: SelectionRange;
}

const isVisibleTextNode = (node: Node): boolean => {
	if (node.nodeType !== Node.TEXT_NODE) return false;
	if (!(node.textContent ?? "").length) return false;
	const range = document.createRange();
	range.selectNodeContents(node);
	return range.getBoundingClientRect().height > 0;
};

const visibleTextOf = (element: HTMLElement): string => {
	let text = "";
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	let node: Node | null;
	while ((node = walker.nextNode())) {
		if (isVisibleTextNode(node)) text += node.textContent ?? "";
	}
	return text;
};

// Character offset of a DOM boundary point within an element's *visible*
// text. Hidden text nodes (decorations, measurement spans) contribute nothing,
// so offsets stay aligned with what the user can actually select.
const visibleOffsetOfPoint = (
	element: HTMLElement,
	container: Node,
	offset: number,
): number | null => {
	if (!element.contains(container)) return null;
	const point = document.createRange();
	point.setStart(element, 0);
	point.setEnd(container, offset);

	let acc = 0;
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	let node: Node | null;
	while ((node = walker.nextNode())) {
		if (!isVisibleTextNode(node)) continue;
		const nodeRange = document.createRange();
		nodeRange.selectNodeContents(node);
		if (nodeRange.compareBoundaryPoints(Range.END_TO_END, point) <= 0) {
			acc += (node.textContent ?? "").length;
			continue;
		}
		if (nodeRange.compareBoundaryPoints(Range.START_TO_START, point) < 0) {
			const partial = document.createRange();
			partial.setStart(node, 0);
			partial.setEnd(container, offset);
			acc += partial.toString().length;
		}
		break;
	}
	return acc;
};

const elementOf = (node: Node): HTMLElement | null =>
	node.nodeType === Node.ELEMENT_NODE
		? (node as HTMLElement)
		: (node.parentElement as HTMLElement | null);

// The last text selection made inside a rendered table. The DOM selection is
// cleared once the command palette takes focus, which is before a palette
// command runs, so the selection has to be remembered while it exists.
let lastTableSelection: Range | null = null;

// Track selections made inside rendered tables so commands can still act on
// them after the palette has stolen focus. Returns a disposer.
export const trackTableSelections = (): (() => void) => {
	const onSelectionChange = () => {
		const selection = window.getSelection();
		if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
			return;
		}
		const range = selection.getRangeAt(0);
		const startCell = elementOf(range.startContainer)?.closest<HTMLElement>(
			".table-cell-wrapper",
		);
		const endCell = elementOf(range.endContainer)?.closest<HTMLElement>(
			".table-cell-wrapper",
		);
		lastTableSelection =
			startCell && startCell === endCell ? range.cloneRange() : null;
	};
	// Clicking back into the editor (outside a table) abandons the table
	// selection; clicks in the palette or other UI leave it alone.
	const onMouseDown = (event: MouseEvent) => {
		const target = event.target as HTMLElement | null;
		if (
			target?.closest(".cm-content") &&
			!target.closest(".cm-table-widget")
		) {
			lastTableSelection = null;
		}
	};
	document.addEventListener("selectionchange", onSelectionChange);
	document.addEventListener("mousedown", onMouseDown, true);
	return () => {
		document.removeEventListener("selectionchange", onSelectionChange);
		document.removeEventListener("mousedown", onMouseDown, true);
		lastTableSelection = null;
	};
};

// In Live Preview a table renders as a widget, and a text selection made
// inside it belongs to the widget's DOM: editor.getSelection() reports nothing.
// Map the DOM selection back to a source range so callers can replace it like
// any other selection. Returns null when the selection can't be mapped with
// confidence (multi-cell, formatted cells, ambiguous text, ...).
export const getTableDomSelection = (
	editor: EditorLike,
): TableDomSelection | null => {
	const live = window.getSelection();
	const liveRange =
		live && live.rangeCount > 0 && !live.isCollapsed
			? live.getRangeAt(0)
			: null;
	const range = liveRange ?? lastTableSelection;
	if (!range) return null;

	const startCell = elementOf(range.startContainer)?.closest<HTMLElement>(
		".table-cell-wrapper",
	);
	const endCell = elementOf(range.endContainer)?.closest<HTMLElement>(
		".table-cell-wrapper",
	);
	if (!startCell || startCell !== endCell) return null;
	const cell = startCell;

	const widget = cell.closest(".cm-table-widget");
	const td = cell.closest<HTMLTableCellElement>("td, th");
	const tr = td?.closest("tr");
	if (!widget || !td || !tr) return null;

	const cm = (editor as EditorWithCm).cm;
	if (!cm?.posAtDOM || !cm.contentDOM?.contains(cell)) return null;

	const visibleText = visibleTextOf(cell);
	const startOffset = visibleOffsetOfPoint(
		cell,
		range.startContainer,
		range.startOffset,
	);
	const endOffset = visibleOffsetOfPoint(
		cell,
		range.endContainer,
		range.endOffset,
	);
	if (startOffset === null || endOffset === null) return null;
	const from = Math.min(startOffset, endOffset);
	const to = Math.max(startOffset, endOffset);
	const text = visibleText.slice(from, to);
	if (!text) return null;

	// The widget starts at the first line of the table; a markdown table is a
	// header line, a separator line, then one line per body row.
	const tableLine = cm.state.doc.lineAt(cm.posAtDOM(widget)).number - 1;
	const lineIndex = tableLine + tr.rowIndex + 1;
	const sourceLine = editor.getLine(lineIndex);
	if (!sourceLine.trimStart().startsWith("|")) return null;

	const cellIndex = Array.from(tr.cells).indexOf(td);
	const segments = sourceLine.split(/(?<!\\)\|/);
	const sourceCell = segments[cellIndex + 1];
	if (sourceCell === undefined) return null;
	const cellStart = segments
		.slice(0, cellIndex + 1)
		.reduce((sum, segment) => sum + segment.length + 1, 0);

	let ch: number;
	if (sourceCell.trim() === visibleText.trim()) {
		// Plain text cell: offsets map one-to-one.
		ch = cellStart + sourceCell.indexOf(visibleText.trim()) + from;
	} else {
		// Formatted cell: only trust the text when it occurs once.
		const index = sourceCell.indexOf(text);
		if (index < 0 || sourceCell.indexOf(text, index + 1) >= 0) return null;
		ch = cellStart + index;
	}

	const selectionRange: SelectionRange = {
		from: { line: lineIndex, ch },
		to: { line: lineIndex, ch: ch + text.length },
	};
	if (editor.getRange(selectionRange.from, selectionRange.to) !== text) {
		return null;
	}
	return { text, range: selectionRange };
};
