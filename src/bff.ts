// Minimal client for go-bff. The BFF owns the shared ID counter, so note
// creators ask it for an ID before writing a task or project to the vault.

import type {
	SpotifyPlaylist,
	SpotifyPlaylistTrack,
	SpotifyTrack,
} from "./songs";

const DEFAULT_BFF_URL = "http://localhost:8082";

let baseUrl = DEFAULT_BFF_URL;

// Called once on plugin load from the persisted settings.
export function configureBff(url?: string): void {
	const trimmed = (url ?? "").trim().replace(/\/+$/, "");
	baseUrl = trimmed || DEFAULT_BFF_URL;
}

export function getBffUrl(): string {
	return baseUrl;
}

// checkBffStatus reports whether the BFF health endpoint responds. It is used
// for the status bar indicator, so any failure (including an unreachable
// server) simply means "down" rather than throwing.
export async function checkBffStatus(): Promise<boolean> {
	try {
		const response = await fetch(`${baseUrl}/status`, {
			method: "GET",
			headers: { Accept: "application/json" },
		});
		return response.ok;
	} catch {
		return false;
	}
}

// mintId reserves the next shared ID. Callers should treat any failure as
// fatal for the creation flow so notes are never written without an ID.
export async function mintId(): Promise<string> {
	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/ids`, {
			method: "POST",
			headers: { Accept: "application/json" },
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (!response.ok) {
		throw new Error(`BFF returned ${response.status} ${response.statusText}`);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid response");
	}

	const id = (body as { id?: unknown } | null)?.id;
	if (typeof id !== "string" || !/^GG-\d{5,}$/i.test(id)) {
		throw new Error(`BFF returned an invalid ID: ${String(id)}`);
	}
	return id;
}

// A song note for this Spotify track already exists. `notePath` is the vault
// relative path of the existing note, which the caller opens instead of
// creating a duplicate.
export class SongAlreadyExistsError extends Error {
	readonly notePath: string;

	constructor(notePath: string) {
		super(
			notePath
				? `A song note already exists at ${notePath}`
				: "A song note already exists for this track",
		);
		this.name = "SongAlreadyExistsError";
		this.notePath = notePath;
	}
}

export type CreateSongNoteResult = {
	track: SpotifyTrack;
	notePath: string;
};

// searchSongs asks the BFF for Spotify tracks matching query. Queries shorter
// than two characters are answered with an empty list by the BFF, so callers
// can debounce without special-casing them.
export async function searchSongs(
	query: string,
	limit = 20,
): Promise<SpotifyTrack[]> {
	const params = new URLSearchParams({ q: query, limit: String(limit) });
	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/spotify/songs/search?${params}`, {
			method: "GET",
			headers: { Accept: "application/json" },
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (!response.ok) {
		throw new Error(`BFF returned ${response.status} ${response.statusText}`);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid search response");
	}
	if (!Array.isArray(body)) {
		throw new Error("BFF returned an invalid search response");
	}
	return body as SpotifyTrack[];
}

// createSongNote imports a track (creating a note, or merging the song
// frontmatter into `notePath` when converting an existing note).
export async function createSongNote(
	songUrl: string,
	options: { notePath?: string } = {},
): Promise<CreateSongNoteResult> {
	const payload: Record<string, unknown> = { songUrl };
	if (options.notePath) payload.notePath = options.notePath;

	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/songs`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			body: JSON.stringify(payload),
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (response.status === 409) {
		const body = await response.json().catch(() => null);
		const notePath = (body as { notePath?: unknown } | null)?.notePath;
		throw new SongAlreadyExistsError(
			typeof notePath === "string" ? notePath : "",
		);
	}

	if (!response.ok) {
		let detail = "";
		try {
			const body = (await response.json()) as { error?: unknown } | null;
			if (typeof body?.error === "string") detail = `: ${body.error}`;
		} catch {
			// No JSON body; the status line is enough.
		}
		throw new Error(
			`BFF returned ${response.status} ${response.statusText}${detail}`,
		);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid song response");
	}

	const notePath = (body as { notePath?: unknown } | null)?.notePath;
	const track = (body as { track?: unknown } | null)?.track;
	if (typeof notePath !== "string" || !notePath) {
		throw new Error("BFF returned an invalid song response");
	}
	return { track: track as SpotifyTrack, notePath };
}

// getPlaylist fetches a Spotify playlist, enriched by the BFF with the PKM
// note that already exists for each track (if any).
export async function getPlaylist(
	playlistId: string,
): Promise<SpotifyPlaylist> {
	let response: Response;
	try {
		response = await fetch(
			`${baseUrl}/pkm/spotify/playlists/${encodeURIComponent(playlistId)}`,
			{
				method: "GET",
				headers: { Accept: "application/json" },
			},
		);
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (!response.ok) {
		let detail = "";
		try {
			const body = (await response.json()) as { error?: unknown } | null;
			if (typeof body?.error === "string") detail = `: ${body.error}`;
		} catch {
			// No JSON body; the status line is enough.
		}
		throw new Error(
			`BFF returned ${response.status} ${response.statusText}${detail}`,
		);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid playlist response");
	}
	const parsed = body as {
		id?: unknown;
		name?: unknown;
		tracks?: unknown;
	};
	if (typeof parsed.id !== "string" || !parsed.id) {
		throw new Error("BFF returned an invalid playlist response");
	}
	if (typeof parsed.name !== "string") {
		throw new Error("BFF returned an invalid playlist response");
	}
	if (!Array.isArray(parsed.tracks)) {
		throw new Error("BFF returned an invalid playlist response");
	}
	return {
		id: parsed.id,
		name: parsed.name,
		tracks: parsed.tracks as SpotifyPlaylistTrack[],
	};
}

// --- YouTube video notes ---

export type YouTubeVideo = {
	id: string;
	title: string;
	channel?: string;
	description?: string;
	thumbnailUrl?: string;
	publishedAt?: string;
	likedAt?: string;
	duration?: string;
	durationReadable?: string;
	url: string;
	notePath?: string;
};

export class YouTubeVideoAlreadyExistsError extends Error {
	readonly notePath: string;

	constructor(notePath: string) {
		super(
			notePath
				? `A YouTube video note already exists at ${notePath}`
				: "A YouTube video note already exists for this video",
		);
		this.name = "YouTubeVideoAlreadyExistsError";
		this.notePath = notePath;
	}
}

export type CreateYouTubeVideoNoteResult = {
	notePath: string;
	channelNotePath?: string;
	video: YouTubeVideo;
};

export async function searchYouTubeVideos(
	query: string,
	limit = 20,
): Promise<YouTubeVideo[]> {
	const params = new URLSearchParams({ q: query, limit: String(limit) });
	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/youtube/videos/search?${params}`, {
			method: "GET",
			headers: { Accept: "application/json" },
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (!response.ok) {
		let detail = "";
		try {
			const body = (await response.json()) as { error?: unknown } | null;
			if (typeof body?.error === "string") detail = `: ${body.error}`;
		} catch {
			// No JSON body.
		}
		throw new Error(
			`BFF returned ${response.status} ${response.statusText}${detail}`,
		);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid search response");
	}
	if (!Array.isArray(body)) {
		throw new Error("BFF returned an invalid search response");
	}
	return body as YouTubeVideo[];
}

export async function getYouTubeVideo(videoId: string): Promise<YouTubeVideo> {
	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/youtube/videos/${encodeURIComponent(videoId)}`, {
			method: "GET",
			headers: { Accept: "application/json" },
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (response.status === 404) {
		throw new Error("YouTube video not found or unavailable");
	}
	if (!response.ok) {
		let detail = "";
		try {
			const body = (await response.json()) as { error?: unknown } | null;
			if (typeof body?.error === "string") detail = `: ${body.error}`;
		} catch {
			// No JSON body.
		}
		throw new Error(
			`BFF returned ${response.status} ${response.statusText}${detail}`,
		);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid video response");
	}
	return body as YouTubeVideo;
}

export async function getLikedYouTubeVideos(
	limit = 50,
): Promise<YouTubeVideo[]> {
	const params = new URLSearchParams({ limit: String(limit) });
	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/youtube/videos/liked?${params}`, {
			method: "GET",
			headers: { Accept: "application/json" },
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (!response.ok) {
		let detail = "";
		try {
			const body = (await response.json()) as { error?: unknown } | null;
			if (typeof body?.error === "string") detail = `: ${body.error}`;
		} catch {
			// No JSON body.
		}
		throw new Error(
			`BFF returned ${response.status} ${response.statusText}${detail}`,
		);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid response");
	}
	if (!Array.isArray(body)) {
		throw new Error("BFF returned an invalid response");
	}
	return body as YouTubeVideo[];
}

export async function createYouTubeVideoNote(
	videoUrl: string,
): Promise<CreateYouTubeVideoNoteResult> {
	let response: Response;
	try {
		response = await fetch(`${baseUrl}/pkm/videos`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			body: JSON.stringify({ url: videoUrl }),
		});
	} catch (error) {
		throw new Error(
			`could not reach the BFF at ${baseUrl}: ${errorMessage(error)}`,
		);
	}

	if (response.status === 409) {
		const body = await response.json().catch(() => null);
		const notePath = (body as { notePath?: unknown } | null)?.notePath;
		throw new YouTubeVideoAlreadyExistsError(
			typeof notePath === "string" ? notePath : "",
		);
	}

	if (!response.ok) {
		let detail = "";
		try {
			const body = (await response.json()) as { error?: unknown } | null;
			if (typeof body?.error === "string") detail = `: ${body.error}`;
		} catch {
			// No JSON body.
		}
		throw new Error(
			`BFF returned ${response.status} ${response.statusText}${detail}`,
		);
	}

	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("BFF returned an invalid video response");
	}

	const notePath = (body as { notePath?: unknown } | null)?.notePath;
	if (typeof notePath !== "string" || !notePath) {
		throw new Error("BFF returned an invalid video response");
	}
	const channelNotePath = (body as { channelNotePath?: unknown } | null)?.channelNotePath;
	const video = (body as { video?: unknown } | null)?.video;
	return {
		notePath,
		channelNotePath:
			typeof channelNotePath === "string" ? channelNotePath : undefined,
		video: video as YouTubeVideo,
	};
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
