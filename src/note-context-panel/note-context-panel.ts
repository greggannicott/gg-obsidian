import { App, TFile } from "obsidian";

import { getNoteContextPanelDefinition } from "./registry";
import {
	getPanelNoteActions,
	renderHeaderNoteActions,
	renderMetaNoteActions,
} from "./actions-area";
import type { NoteContextPanelContext } from "./types";

export const NOTE_CONTEXT_PANEL_CLASS = "gg-note-context-panel";

/**
 * Builds the Note Context Panel for a note, or returns null when the note's
 * category has no panel registered.
 */
export function createNoteContextPanel(
	app: App,
	file: TFile,
): HTMLElement | null {
	const definition = getNoteContextPanelDefinition(app, file);
	if (!definition) return null;

	const panelEl = createDiv({ cls: NOTE_CONTEXT_PANEL_CLASS });
	panelEl.dataset.path = file.path;

	const context: NoteContextPanelContext = { app, file };

	const headerActionCount = getPanelNoteActions(app, file, "header").length;
	const metaActionCount = getPanelNoteActions(app, file, "meta").length;

	const hasHeader =
		Boolean(definition.header) ||
		Boolean(definition.headerActions?.length) ||
		headerActionCount > 0;

	if (hasHeader) {
		const headerRowEl = panelEl.createDiv({
			cls: "gg-note-context-panel-header",
		});
		definition.header?.render(headerRowEl, context);
		const actionsEl = headerRowEl.createDiv({
			cls: "gg-note-context-panel-header-actions",
		});
		if (definition.headerActions?.length) {
			for (const action of definition.headerActions) {
				action.render(actionsEl, context);
			}
		}
		renderHeaderNoteActions(actionsEl, context);
	}

	const hasMeta =
		Boolean(definition.controls?.length) || metaActionCount > 0;

	if (hasMeta) {
		const controlsEl = panelEl.createDiv({
			cls: "gg-note-context-panel-controls",
		});
		if (definition.controls?.length) {
			definition.controls.forEach((control, index) => {
				if (index > 0) {
					controlsEl.createSpan({
						cls: "gg-note-context-panel-control-separator",
						text: "·",
					});
				}
				control.render(controlsEl, context);
			});
		}
		if (definition.controls?.length && metaActionCount > 0) {
			controlsEl.createSpan({
				cls: "gg-note-context-panel-control-separator",
				text: "·",
			});
		}
		renderMetaNoteActions(controlsEl, context);
	}

	if (!hasHeader && !hasMeta) {
		panelEl.addClass("gg-note-context-panel--header-only");
	}

	definition.render?.(panelEl, context);
	return panelEl;
}
