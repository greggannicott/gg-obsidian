import { App, TFile } from "obsidian";

import { isFileCategory } from "../utilities";
import type { NoteAction } from "./types";
import { resolveActionContext } from "./types";
import { ratingAction } from "./definitions/rating";
import { musicReleaseActions } from "./definitions/music-release";
import { taskActions } from "./definitions/task";

/**
 * Actions that apply to every (non-template) markdown note. Registered once
 * globally; category-specific actions are merged in below.
 */
const GLOBAL_ACTIONS: NoteAction[] = [ratingAction];

/**
 * Category -> declared Note Actions. A note may match several categories; all
 * matching groups are merged (de-duplicated by action id, first wins).
 */
const CATEGORY_ACTIONS: Record<string, NoteAction[]> = {
	"Music Release": musicReleaseActions,
	Task: taskActions,
};

export function getNoteActionsForFile(app: App, file: TFile): NoteAction[] {
	// Category actions first so category-specific metadata (e.g. Artists, Year)
	// renders before global ones (e.g. Rating).
	const candidates: NoteAction[] = [];
	for (const [category, actions] of Object.entries(CATEGORY_ACTIONS)) {
		if (isFileCategory(app, file, category)) {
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
