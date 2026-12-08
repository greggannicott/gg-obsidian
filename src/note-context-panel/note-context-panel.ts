import { App, TFile } from "obsidian";

import { getNoteContextPanelDefinition } from "./registry";
import { renderNoteActionsArea } from "./actions-area";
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

	const hasControls = Boolean(definition.controls?.length);
	const hasRender = Boolean(definition.render);
	if (!hasControls && !hasRender) {
		panelEl.addClass("gg-note-context-panel--header-only");
	}

	const context: NoteContextPanelContext = { app, file };
	if (definition.header || definition.headerActions?.length) {
		const headerRowEl = panelEl.createDiv({
			cls: "gg-note-context-panel-header",
		});
		definition.header?.render(headerRowEl, context);
		if (definition.headerActions?.length) {
			const actionsEl = headerRowEl.createDiv({
				cls: "gg-note-context-panel-header-actions",
			});
			for (const action of definition.headerActions) {
				action.render(actionsEl, context);
			}
		}
	}
	if (definition.controls?.length) {
		const controlsEl = panelEl.createDiv({
			cls: "gg-note-context-panel-controls",
		});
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
	renderNoteActionsArea(panelEl, context);
	definition.render?.(panelEl, context);
	return panelEl;
}
