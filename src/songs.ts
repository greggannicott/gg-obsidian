import { App, TFile } from "obsidian";
import { searchSongs } from "./bff";
import type { ConductorSelectorMeta } from "./conductor-selector-modal";
import { ConductorSelectorModal } from "./conductor-selector-modal";
import type { ConductorSelectorOptions } from "./conductor-selector-modal";
import { getFilesWithCategory } from "./utilities";

// The subset of a Spotify track the picker and create/convert flows use. The
// BFF returns the full Spotify payload, so every field is optional except the
// essentials.
export type SpotifyImage = {
	url?: string;
	width?: number;
	height?: number;
};

export type SpotifyArtist = {
	name?: string;
};

export type SpotifyAlbum = {
	name?: string;
	release_date?: string;
	images?: SpotifyImage[];
};

export type SpotifyTrack = {
	id: string;
	name: string;
	artists?: SpotifyArtist[];
	album?: SpotifyAlbum;
	duration_ms?: number;
	uri?: string;
	external_urls?: { spotify?: string };
	added_at?: string;
};

export type SpotifyTrackNote = {
	notePath: string;
	reasonComment?: string;
	reasonLinks?: string[];
};

export type SpotifyPlaylistTrack = SpotifyTrack & {
	note?: SpotifyTrackNote | null;
};

export type SpotifyPlaylist = {
	id: string;
	name: string;
	tracks: SpotifyPlaylistTrack[];
};

export const SONG_SEARCH_MIN_LENGTH = 2;
export const SONG_SEARCH_DEBOUNCE_MS = 300;
export const SONG_SEARCH_LIMIT = 20;

export function getTrackArtists(track: SpotifyTrack): string {
	return (track.artists ?? [])
		.map((artist) => artist.name?.trim() ?? "")
		.filter(Boolean)
		.join(", ");
}

export function getTrackYear(track: SpotifyTrack): string {
	return (track.album?.release_date ?? "").slice(0, 4);
}

// "Album (Year)", degrading to whichever half is present.
export function getTrackAlbumLine(track: SpotifyTrack): string {
	const album = track.album?.name?.trim() ?? "";
	const year = getTrackYear(track);
	if (album && year) return `${album} (${year})`;
	return album || year;
}

export function formatTrackDuration(durationMs?: number): string {
	if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) {
		return "";
	}
	const totalSeconds = Math.round(durationMs / 1000);
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// Largest album image, so the thumbnail is not a 64px thumbnail stretched up.
export function getTrackCover(track: SpotifyTrack): string | null {
	const images = track.album?.images ?? [];
	const withUrl = images.filter((image) => Boolean(image.url));
	if (withUrl.length === 0) return null;
	return withUrl
		.slice()
		.sort(
			(a, b) =>
				(b.width ?? 0) * (b.height ?? 0) -
				(a.width ?? 0) * (a.height ?? 0),
		)[0].url as string;
}

export function getTrackUrl(track: SpotifyTrack): string {
	if (track.external_urls?.spotify) return track.external_urls.spotify;
	return track.id ? `https://open.spotify.com/track/${track.id}` : "";
}

export function getTrackMeta(track: SpotifyTrack): ConductorSelectorMeta[] {
	const meta: ConductorSelectorMeta[] = [];
	const album = getTrackAlbumLine(track);
	if (album) meta.push({ value: album });
	const duration = formatTrackDuration(track.duration_ms);
	if (duration) meta.push({ value: duration });
	return meta;
}

// Search fields matched by the picker when it filters client-side. The async
// search path leaves matching to Spotify.
export function getTrackSearchTexts(track: SpotifyTrack): string[] {
	return [
		track.name,
		getTrackArtists(track),
		track.album?.name ?? "",
	];
}

// Existing song notes keyed by their `spotify-id`, so the picker can show what
// is already in the vault and selection can open it rather than duplicate it.
export function getSongNotesBySpotifyId(app: App): Map<string, TFile> {
	const byId = new Map<string, TFile>();
	for (const file of getFilesWithCategory(app, "Song")) {
		const id = app.metadataCache.getFileCache(file)?.frontmatter?.[
			"spotify-id"
		];
		if (typeof id === "string" && id.trim()) {
			byId.set(id.trim(), file);
		}
	}
	return byId;
}

type SongPickerOverrides = Partial<ConductorSelectorOptions<SpotifyTrack>> & {
	inVault?: Map<string, TFile>;
};

// The shared Spotify song picker. It searches the BFF (which owns the Spotify
// credentials) and marks tracks that already have a note.
export function songPickerOptions(
	app: App,
	overrides: SongPickerOverrides = {},
): ConductorSelectorOptions<SpotifyTrack> {
	const inVault = overrides.inVault ?? getSongNotesBySpotifyId(app);
	const { inVault: _inVault, ...rest } = overrides;

	return {
		items: [],
		placeholder: "Search Spotify for a song…",
		emptyText: `Type at least ${SONG_SEARCH_MIN_LENGTH} characters`,
		searchItems: (query) => searchSongs(query, SONG_SEARCH_LIMIT),
		searchMinLength: SONG_SEARCH_MIN_LENGTH,
		searchDebounceMs: SONG_SEARCH_DEBOUNCE_MS,
		getText: (track) => track.name,
		getSubtext: (track) => getTrackArtists(track) || null,
		getCover: (track) => getTrackCover(track),
		getMeta: (track) => getTrackMeta(track),
		getBadges: (track) => (inVault.has(track.id) ? ["In vault"] : []),
		busyMessage: "Creating song note…",
		...rest,
	};
}

export function showSongPicker(
	app: App,
	overrides: SongPickerOverrides = {},
): Promise<SpotifyTrack | null> {
	return ConductorSelectorModal.show(app, songPickerOptions(app, overrides));
}

// The BFF writes notes straight to disk, so Obsidian may not have registered a
// brand-new file by the time the request returns. Resolve as soon as it
// appears (or after a short timeout, so a failed watch cannot hang the flow).
export function waitForVaultFile(
	app: App,
	path: string,
	timeoutMs = 3000,
): Promise<TFile | null> {
	const existing = app.vault.getFileByPath(path);
	if (existing) return Promise.resolve(existing);

	return new Promise<TFile | null>((resolve) => {
		let done = false;
		let timer: number | undefined;

		const ref = app.vault.on("create", (file) => {
			if (file.path !== path || done) return;
			done = true;
			if (timer !== undefined) window.clearTimeout(timer);
			app.vault.offref(ref);
			resolve(file as TFile);
		});

		timer = window.setTimeout(() => {
			if (done) return;
			done = true;
			app.vault.offref(ref);
			resolve(app.vault.getFileByPath(path) ?? null);
		}, timeoutMs);
	});
}
