import { App } from "obsidian";
import { showMusicReleaseFromListeningBacklogPicker } from "../choose-music-release-from-listening-backlog-modal";
import { getReleaseFromFile } from "../music-release";

export const openMusicReleaseFromListeningBacklog = async (
	app: App,
): Promise<void> => {
	const item = await showMusicReleaseFromListeningBacklogPicker(app);
	if (!item) return;
	const release = getReleaseFromFile(app, item);
	if (!release) return;
	await app.workspace.getLeaf(false).openFile(release);
};
