import { App, MarkdownView, Notice, TFile } from "obsidian";
import {
	createSongNote as createSongNoteRequest,
	SongAlreadyExistsError,
} from "src/bff";
import { getPlaylist } from "src/bff";
import type {
	SpotifyPlaylist,
	SpotifyPlaylistTrack,
} from "src/songs";
import { getTrackArtists, getTrackCover, getTrackUrl } from "src/songs";
import { getTrackAlbumLine, formatTrackDuration } from "src/songs";
import { ConfirmModal } from "src/confirm-modal";
import { ConductorSelectorModal } from "src/conductor-selector-modal";
import type { ConductorSelectorMeta } from "src/conductor-selector-modal";
import { waitForVaultFile } from "src/songs";

// Hardcoded, public Spotify playlist. The BFF still requires user OAuth
// (see `go run ./cmd/spotify-auth`) to read it.
const GENERAL_ROTATION_PLAYLIST_ID = "4WXcFEPl0Vnq1hNOx6OvVG";

export type OpenGeneralRotationPlaylistNoteOptions = {
	open?: boolean;
	replaceSelection?: boolean;
	query?: string;
};

export const openGeneralRotationPlaylistNote = async (
	app: App,
	options: OpenGeneralRotationPlaylistNoteOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	let captured: TFile | null = null;
	const onSelectAsync = async (track: SpotifyPlaylistTrack): Promise<boolean> => {
		if (track.note) {
			const file = app.vault.getFileByPath(track.note.notePath);
			if (file) {
				if (open) await app.workspace.getLeaf(false).openFile(file);
				captured = file;
				return true;
			}
			const opened = await waitForVaultFile(app, track.note.notePath);
			if (opened) {
				if (open) await app.workspace.getLeaf(false).openFile(opened);
				captured = opened;
				return true;
			}
		}

		const confirmed = await ConfirmModal.show(app, {
			title: "Create song note?",
			message: `No song note exists for "${track.name}". Create one now?`,
			confirmLabel: "Create",
			confirmIsDefault: true,
		});
		if (!confirmed) {
			return false;
		}

		const url = getTrackUrl(track);
		if (!url) {
			new Notice("Spotify did not return a URL for that track.");
			return false;
		}

		try {
			const result = await createSongNoteRequest(url);
			const file = await waitForVaultFile(app, result.notePath);
			if (!file) {
				new Notice(
					`Song note was created at ${result.notePath} but could not be opened.`,
				);
				return true;
			}
			if (open) await app.workspace.getLeaf(false).openFile(file);
			new Notice(`Song note created: ${file.basename}`);
			captured = file;
			return true;
		} catch (error) {
			if (error instanceof SongAlreadyExistsError) {
				const existingFile = error.notePath
					? app.vault.getFileByPath(error.notePath)
					: null;
				if (existingFile) {
					if (open) await app.workspace.getLeaf(false).openFile(existingFile);
					new Notice(
						`Song note already exists: ${existingFile.basename}`,
					);
					captured = existingFile;
				} else {
					new Notice(error.message);
				}
				return true;
			}
			new Notice(
				`Could not create song note: ${
					error instanceof Error ? error.message : String(error)
				}`,
			);
			return false;
		}
	};

	await ConductorSelectorModal.show(app, {
		items: [],
		loadItems: async () => {
			const tracks = (await getPlaylist(GENERAL_ROTATION_PLAYLIST_ID))
				.tracks;
			const hasAddedAt = tracks.some((track) => !!track.added_at);
			if (hasAddedAt) {
				return [...tracks].sort((a, b) =>
					(b.added_at ?? "").localeCompare(a.added_at ?? ""),
				);
			}
			return [...tracks].reverse();
		},
		loadingText: "Loading General Rotation Playlist…",
		placeholder: "General Rotation",
		initialValue: options.query?.trim() || undefined,
		emptyText: "No tracks in this playlist",
		getText: (track) => track.name,
		getSearchTexts: (track) => [
			track.name,
			getTrackArtists(track),
			track.album?.name ?? "",
		],
		getSubtext: (track) => getTrackArtists(track) || null,
		getCover: (track) => getTrackCover(track),
		getMeta: (track): ConductorSelectorMeta[] | null => {
			const meta: ConductorSelectorMeta[] = [];
			const album = getTrackAlbumLine(track);
			if (album) meta.push({ value: album });
			const duration = formatTrackDuration(track.duration_ms);
			if (duration) meta.push({ value: duration });
			return meta.length ? meta : null;
		},
		getDetails: (track): string[] | null => {
			const details: string[] = [];
			if (track.note?.reasonComment) {
				details.push(`"${track.note.reasonComment}"`);
			}
			if (track.note?.reasonLinks?.length) {
				details.push(
					`Via ${track.note.reasonLinks.join(", ")}`,
				);
			}
			return details.length ? details : null;
		},
		getBadges: (track) => (track.note ? ["📝"] : []),
		sortItems: (a, b) =>
			(b.added_at ?? "").localeCompare(a.added_at ?? ""),
		busyMessage: "Creating song note…",
		onSelectAsync,
	});
	return captured;
};
