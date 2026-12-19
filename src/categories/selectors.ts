import { App, TFile } from "obsidian";

import { ConductorSelectorOptions } from "../conductor-selector-modal";
import { getCategoryDefinition } from "./registry";

/**
 * Shared selector for categories without a dedicated picker. The display
 * rules come from the category definition so the create/open flow and the
 * original open-only command render notes identically.
 */
export function buildCategoryNoteSelector(
	app: App,
	category: string,
	files: TFile[],
	currentFile?: TFile | null,
): ConductorSelectorOptions<TFile> {
	const config = getCategoryDefinition(category).display;
	const filtered = currentFile
		? files.filter((file) => file.path !== currentFile.path)
		: files;

	return {
		items: filtered,
		placeholder: `Select a ${category.toLowerCase()} note...`,
		emptyText: `No ${category.toLowerCase()} notes found`,
		getText: (file) => config.getText(app, file),
		getSearchText: config.getSearchText
			? (file) => config.getSearchText!(app, file)
			: undefined,
		getSearchTexts: config.getSearchTexts
			? (file) => config.getSearchTexts!(app, file)
			: undefined,
		getSubtext: config.getSubtext
			? (file) => config.getSubtext!(app, file)
			: undefined,
		getTitleRightMeta: config.getTitleRightMeta
			? (file) => config.getTitleRightMeta!(app, file)
			: undefined,
		getTitlePrefix: config.getTitlePrefix
			? (file) => config.getTitlePrefix!(app, file)
			: undefined,
		getMeta: config.getMeta
			? (file) => config.getMeta!(app, file)
			: undefined,
		getBadges: config.getBadges
			? (file) => config.getBadges!(app, file)
			: undefined,
		sortItems: config.sortItems
			? (a, b) => config.sortItems!(app, a, b)
			: undefined,
		rankGroupsByRelevance: config.rankGroupsByRelevance,
		groupings: config.getGroupings?.(app),
	};
}
