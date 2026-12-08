import { App } from "obsidian";
import { showMusicReleasePicker } from "../choose-music-release-modal";
import {
	getMusicReleasesSortedByLastListenDate,
	getReleaseLastListenDate,
	getReleaseLastListenDayGrouping,
} from "../music-release";

export const openMusicReleaseByLastListenDate = async (
	app: App,
): Promise<void> => {
	const release = await showMusicReleasePicker(app, {
		items: getMusicReleasesSortedByLastListenDate(app),
		sortItems: (a, b) => {
			const da = getReleaseLastListenDate(app, a) ?? "";
			const db = getReleaseLastListenDate(app, b) ?? "";
			return db.localeCompare(da);
		},
		groupings: [getReleaseLastListenDayGrouping(app)],
	});
	if (!release) return;
	await app.workspace.getLeaf(false).openFile(release);
};
