import { App, TFile } from "obsidian";

import { isFileCategory } from "../utilities";
import { taskNoteContextPanel } from "./task-panel";
import type { NoteContextPanelDefinition } from "./types";

const NOTE_CONTEXT_PANELS: NoteContextPanelDefinition[] = [
	taskNoteContextPanel,
];

export function getNoteContextPanelDefinition(
	app: App,
	file: TFile,
): NoteContextPanelDefinition | null {
	// Templates carry category frontmatter too, but aren't real notes.
	if (file.path.startsWith("_templates/")) return null;

	return (
		NOTE_CONTEXT_PANELS.find((panel) =>
			isFileCategory(app, file, ...panel.categories),
		) ?? null
	);
}
