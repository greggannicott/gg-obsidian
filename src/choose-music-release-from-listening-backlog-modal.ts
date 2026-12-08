import { App, TFile } from "obsidian";
import type { ConductorSelectorOptions } from "./conductor-selector-modal";
import { ConductorSelectorModal } from "./conductor-selector-modal";
import {
	getBacklogItemReason,
	getToListenBacklogItems,
	dateAddedValue,
} from "./backlog";
import {
	MUSIC_RELEASE_TITLE_MAX_LENGTH,
	getMusicReleaseSearchFields,
	getReleaseCover,
	getReleaseFromFile,
	getReleaseMeta,
	getReleaseRatingStars,
	getReleaseTitle,
} from "./music-release";

export function musicReleaseFromListeningBacklogPickerOptions(
	app: App,
	overrides: Partial<ConductorSelectorOptions<TFile>> = {},
): ConductorSelectorOptions<TFile> {
	const items = getToListenBacklogItems(app);
	return {
		items,
		placeholder: "Select a release from the listening backlog...",
		emptyText: "No releases in the listening backlog",
		getText: (item) => {
			const release = getReleaseFromFile(app, item);
			return release ? getReleaseTitle(app, release) : item.basename;
		},
		titleMaxLength: MUSIC_RELEASE_TITLE_MAX_LENGTH,
		getSearchTexts: (item) => {
			const release = getReleaseFromFile(app, item);
			return release ? getMusicReleaseSearchFields(app, release) : [];
		},
		getCover: (item) => {
			const release = getReleaseFromFile(app, item);
			return release ? getReleaseCover(app, release) : null;
		},
		getMeta: (item) => {
			const release = getReleaseFromFile(app, item);
			return release ? getReleaseMeta(app, release) : null;
		},
		getTitleRightMeta: (item) => {
			const release = getReleaseFromFile(app, item);
			return release ? getReleaseRatingStars(app, release) : null;
		},
		getSubtext: (item) => getBacklogItemReason(app, item) ?? null,
		sortItems: (a, b) =>
			dateAddedValue(app, b) - dateAddedValue(app, a) ||
			b.basename.localeCompare(a.basename),
		...overrides,
	};
}

export function showMusicReleaseFromListeningBacklogPicker(
	app: App,
	overrides: Partial<ConductorSelectorOptions<TFile>> = {},
): Promise<TFile | null> {
	return ConductorSelectorModal.show(
		app,
		musicReleaseFromListeningBacklogPickerOptions(app, overrides),
	);
}
