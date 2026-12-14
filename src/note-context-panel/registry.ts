import { App, TFile } from "obsidian";

import {
	getCategoryDefinition,
	getDefinedCategories,
} from "../categories/registry";
import { isFileCategory } from "../utilities";
import { getPanelNoteActions } from "./actions-area";
import { getCategoryBreadcrumbPanel } from "./category-panel";
import type { NoteContextPanelDefinition } from "./types";

/**
 * Dedicated panels live on their category definition in
 * `src/categories/definitions.ts`. This looks them up rather than maintaining
 * a second category registry here.
 */
function getSpecificPanel(
	app: App,
	file: TFile,
): NoteContextPanelDefinition | null {
	for (const category of getDefinedCategories()) {
		const panel = getCategoryDefinition(category).contextPanel?.panel;
		if (!panel) continue;
		if (isFileCategory(app, file, category)) {
			return { categories: [category], ...panel };
		}
	}
	return null;
}

export function getNoteContextPanelDefinition(
	app: App,
	file: TFile,
): NoteContextPanelDefinition | null {
	// Templates carry category frontmatter too, but aren't real notes.
	if (file.path.startsWith("_templates/")) return null;

	const specific = getSpecificPanel(app, file);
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
