import { App, Notice } from "obsidian";
import { YouTubeVideo } from "../bff";
import { getVideoNotesBySource, showLikedVideoPicker, openOrCreateVideoNote } from "../youtube";

export const createYouTubeVideoNoteFromLiked = async (
	app: App,
): Promise<void> => {
	const inVault = getVideoNotesBySource(app);

	await showLikedVideoPicker(app, {
		inVault,
		onSelectAsync: async (video: YouTubeVideo) => {
			return await openOrCreateVideoNote(app, video, inVault);
		},
	});
};