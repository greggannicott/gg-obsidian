import { App, TFile } from "obsidian";

import {
	getCategoryDefinition,
	getDefinedCategories,
} from "../categories/registry";
import { fileHasTag, isFileCategory } from "../utilities";
import type { NoteAction } from "./types";
import { resolveActionContext } from "./types";
import { inboxTriageActions } from "./definitions/inbox-triage";
import { ratingAction } from "./definitions/rating";

/**
 * Actions that apply to every (non-template) markdown note. Registered once
 * globally; category-specific actions are merged in from the category registry.
 */
const GLOBAL_ACTIONS: NoteAction[] = [ratingAction];

/**
 * Tag -> declared Note Actions. Tag sources are evaluated after the note is
 * known to carry the tag (frontmatter or inline).
 */
const TAG_ACTIONS: Record<string, NoteAction[]> = {
	inbox: inboxTriageActions,
};

function hasTag(app: App, file: TFile, tagName: string): boolean {
	return (
		fileHasTag(app, file, tagName) ||
		app.metadataCache
			.getFileCache(file)
			?.tags?.some((tag) => tag.tag === `#${tagName}`) === true
	);
}

export function getNoteActionsForFile(app: App, file: TFile): NoteAction[] {
	// Tag-driven actions first so they form a leading block (e.g. inbox triage)
	// ahead of category/global actions. Category actions come before globals so
	// category-specific metadata renders before global ones.
	const candidates: NoteAction[] = [];
	for (const [tag, actions] of Object.entries(TAG_ACTIONS)) {
		if (hasTag(app, file, tag)) {
			candidates.push(...actions);
		}
	}
	for (const category of getDefinedCategories()) {
		const actions = getCategoryDefinition(category).actions;
		if (actions.length > 0 && isFileCategory(app, file, category)) {
			candidates.push(...actions);
		}
	}
	candidates.push(...GLOBAL_ACTIONS);

	const result: NoteAction[] = [];
	const seen = new Set<string>();
	for (const action of candidates) {
		const ctx = resolveActionContext(app, file, action);
		if (!ctx) continue;
		if (seen.has(action.id)) continue;
		seen.add(action.id);
		result.push(action);
	}
	result.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
	return result;
}

export { resolveActionContext };
