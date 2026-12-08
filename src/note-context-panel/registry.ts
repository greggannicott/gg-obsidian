import { App, TFile } from "obsidian";

import { isFileCategory } from "../utilities";
import { getPanelNoteActions } from "./actions-area";
import { taskNoteContextPanel } from "./task-panel";
import { projectNoteNoteContextPanel } from "./project-note-panel";
import { getCategoryBasePanel } from "./category-panel";
import type { NoteContextPanelDefinition } from "./types";

const NOTE_CONTEXT_PANELS: NoteContextPanelDefinition[] = [
	taskNoteContextPanel,
	projectNoteNoteContextPanel,
];

export function getNoteContextPanelDefinition(
	app: App,
	file: TFile,
): NoteContextPanelDefinition | null {
	// Templates carry category frontmatter too, but aren't real notes.
	if (file.path.startsWith("_templates/")) return null;

	const specific = NOTE_CONTEXT_PANELS.find((panel) =>
		isFileCategory(app, file, ...panel.categories),
	);
	if (specific) return specific;

	const base = getCategoryBasePanel(app, file);
	if (base) return base;

	// Notes without a dedicated/base panel still get one when they carry
	// panel-surface note actions (e.g. the universal Rating action).
	if (getPanelNoteActions(app, file).length > 0) {
		return { categories: [] };
	}
	return null;
}
