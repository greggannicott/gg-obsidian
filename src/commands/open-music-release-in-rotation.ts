import { App } from "obsidian";
import { showMusicReleasePicker } from "../choose-music-release-modal";
import { getMusicReleasesInRotation } from "../music-release";

export const openMusicReleaseInRotation = async (app: App): Promise<void> => {
	const release = await showMusicReleasePicker(app, {
		items: getMusicReleasesInRotation(app),
		groupings: [],
	});
	if (!release) return;
	await app.workspace.getLeaf(false).openFile(release);
};
