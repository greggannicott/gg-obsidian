import { App, TFile } from "obsidian";

import { isFileCategory } from "../utilities";
import { getPanelNoteActions } from "./actions-area";
import { getCategoryBreadcrumbPanel } from "./category-panel";
import type { NoteContextPanelDefinition } from "./types";

// Dedicated panels for categories that need more than the configured breadcrumb.
// Most categories are handled by the breadcrumb config in category-bases.ts.
const NOTE_CONTEXT_PANELS: NoteContextPanelDefinition[] = [];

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

	const breadcrumb = getCategoryBreadcrumbPanel(app, file);
	if (breadcrumb) return breadcrumb;

	// Notes without a configured breadcrumb still get one when they carry
	// panel-surface note actions (e.g. the universal Rating action).
	if (getPanelNoteActions(app, file).length > 0) {
		return { categories: [] };
	}
	return null;
}
