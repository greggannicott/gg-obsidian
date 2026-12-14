import { App, Notice, TFile } from "obsidian";
import { YouTubeVideo } from "../bff";
import { getVideoNotesBySource, showLikedVideoPicker, openOrCreateVideoNote } from "../youtube";

export type CreateYouTubeVideoNoteFromLikedOptions = {
	open?: boolean;
	query?: string;
};

export const createYouTubeVideoNoteFromLiked = async (
	app: App,
	options: CreateYouTubeVideoNoteFromLikedOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const inVault = getVideoNotesBySource(app);

	let captured: TFile | null = null;
	await showLikedVideoPicker(app, {
		inVault,
		initialValue: options.query?.trim() || undefined,
		onSelectAsync: async (video: YouTubeVideo) => {
			const r = await openOrCreateVideoNote(app, video, inVault, { open });
			captured = r;
			return r !== null;
		},
	});
	return captured;
};
