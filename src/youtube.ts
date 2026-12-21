import { App, Notice, TFile } from "obsidian";
import { ConductorSelectorModal } from "./conductor-selector-modal";
import {
	getFilesWithCategory,
	isFileType,
} from "./utilities";
import {
	getYouTubeVideo,
	searchYouTubeVideos,
	getLikedYouTubeVideos,
	createYouTubeVideoNote as createYouTubeVideoNoteRequest,
	YouTubeVideo,
	YouTubeVideoAlreadyExistsError,
} from "./bff";
import { moment } from "obsidian";
import { waitForVaultFile } from "./songs";

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(text: string): string | null {
	const trimmed = (text ?? "").trim();
	if (!trimmed) return null;
	if (YOUTUBE_VIDEO_ID_RE.test(trimmed)) return trimmed;

	let url: URL;
	try {
		url = new URL(trimmed);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase();
	const path = url.pathname.replace(/^\/+/, "");
	if (host.includes("youtu.be")) {
		const id = path.split("/")[0];
		return YOUTUBE_VIDEO_ID_RE.test(id) ? id : null;
	}
	if (host.includes("youtube.com") || host.includes("youtube-nocookie.com")) {
		const v = url.searchParams.get("v");
		if (v && YOUTUBE_VIDEO_ID_RE.test(v)) return v;
		for (const prefix of ["shorts/", "live/", "embed/", "v/"]) {
			if (path.startsWith(prefix)) {
				const id = path.slice(prefix.length).split("/")[0];
				if (YOUTUBE_VIDEO_ID_RE.test(id)) return id;
			}
		}
	}
	return null;
}

export function canonicalYouTubeUrl(id: string): string {
	return `https://www.youtube.com/watch?v=${id}`;
}

export function getVideoNotesBySource(app: App): Map<string, TFile> {
	const byUrl = new Map<string, TFile>();
	for (const file of getFilesWithCategory(app, "Clipping")) {
		if (!isFileType(app, file, "Video")) continue;
		const fm = app.metadataCache.getFileCache(file)?.frontmatter;
		const source =
			(typeof fm?.source === "string" && fm.source.trim()) ||
			(typeof fm?.media_link === "string" && fm.media_link.trim()) ||
			"";
		if (!source) continue;
		const id = extractYouTubeVideoId(source);
		const key = id ? canonicalYouTubeUrl(id) : source.trim();
		if (!byUrl.has(key)) byUrl.set(key, file);
	}
	return byUrl;
}

export function getVideoCover(app: App, file: TFile): string | null {
	const cover = app.metadataCache.getFileCache(file)?.frontmatter?.cover;
	if (typeof cover !== "string" || !cover.trim()) return null;
	const value = cover.trim();
	if (/^https?:\/\//i.test(value)) return value;
	const wikilink = value.match(/^\[\[([^\]]+)\]\]$/);
	if (wikilink) {
		const name = wikilink[1].split("|")[0].trim();
		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) return app.vault.getResourcePath(target);
	}
	return null;
}

const YOUTUBE_SEARCH_MIN_LENGTH = 3;
const YOUTUBE_SEARCH_DEBOUNCE_MS = 500;
const YOUTUBE_SEARCH_LIMIT = 20;

export function videoPickerOptions(
	app: App,
	overrides: { inVault?: Map<string, TFile> } & Partial<Parameters<typeof ConductorSelectorModal.show>[1]> = {},
): Parameters<typeof ConductorSelectorModal.show>[1] {
	const inVault = overrides.inVault ?? getVideoNotesBySource(app);
	const { inVault: _inVault, ...rest } = overrides;

	return {
		items: [],
		placeholder: "Search YouTube for a video…",
		emptyText: `Type at least ${YOUTUBE_SEARCH_MIN_LENGTH} characters or paste a YouTube URL`,
		searchItems: (query: string) => {
			const trimmed = query.trim();
			// Only treat the query as a direct video lookup when it is a YouTube
			// URL or a bare 11-character video ID (real YouTube IDs are 11
			// chars). Plain search terms must never be misrouted to the
			// by-id endpoint, which would 404 and surface as "no results".
			const isUrl = /^https?:\/\//i.test(trimmed);
			const isBareId = /^[A-Za-z0-9_-]{11}$/.test(trimmed);
			const id = isUrl || isBareId ? extractYouTubeVideoId(trimmed) : null;
			if (id) {
				return getYouTubeVideo(id).then((v) => [v]);
			}
			return searchYouTubeVideos(query, YOUTUBE_SEARCH_LIMIT);
		},
		searchMinLength: YOUTUBE_SEARCH_MIN_LENGTH,
		searchDebounceMs: YOUTUBE_SEARCH_DEBOUNCE_MS,
		getText: (video: YouTubeVideo) => video.title,
		getSubtext: (video: YouTubeVideo) => video.channel ?? null,
		getCover: (video: YouTubeVideo) => video.thumbnailUrl ?? null,
		getMeta: (video: YouTubeVideo) =>
			[video.publishedAt ?? "", video.durationReadable ?? ""]
				.filter(Boolean)
				.map((value) => ({ value })),
		getBadges: (video: YouTubeVideo) =>
			inVault.has(canonicalYouTubeUrl(video.id)) ? ["In vault"] : [],
		busyMessage: "Creating YouTube video note…",
		...rest,
	};
}

export function showVideoPicker(
	app: App,
	overrides: { inVault?: Map<string, TFile> } & Partial<Parameters<typeof ConductorSelectorModal.show>[1]> = {},
): Promise<YouTubeVideo | null> {
	return ConductorSelectorModal.show(
		app,
		videoPickerOptions(app, overrides),
	) as Promise<YouTubeVideo | null>;
}

export function likedVideoPickerOptions(
	app: App,
	overrides: { inVault?: Map<string, TFile> } & Partial<Parameters<typeof ConductorSelectorModal.show>[1]> = {},
): Parameters<typeof ConductorSelectorModal.show>[1] {
	const inVault = overrides.inVault ?? getVideoNotesBySource(app);
	const { inVault: _inVault, ...rest } = overrides;

	return {
		items: [],
		loadItems: async () => getLikedYouTubeVideos(50),
		loadingText: "Loading liked videos…",
		placeholder: "Liked videos",
		emptyText: "No liked videos found",
		getText: (video: YouTubeVideo) => video.title,
		getSubtext: (video: YouTubeVideo) => video.channel ?? null,
		getCover: (video: YouTubeVideo) => video.thumbnailUrl ?? null,
		getMeta: (video: YouTubeVideo) => {
			const meta: { value: string }[] = [];
			if (video.likedAt) {
				try {
					meta.push({ value: `Liked ${moment(video.likedAt).format("D MMM YYYY")}` });
				} catch {
					meta.push({ value: `Liked ${video.likedAt}` });
				}
			}
			if (video.durationReadable) meta.push({ value: video.durationReadable });
			return meta.length ? meta : null;
		},
		getBadges: (video: YouTubeVideo) =>
			inVault.has(canonicalYouTubeUrl(video.id)) || video.notePath ? ["In vault"] : [],
		busyMessage: "Creating YouTube video note…",
		sortItems: (a: YouTubeVideo, b: YouTubeVideo) =>
			(b.likedAt ?? "").localeCompare(a.likedAt ?? ""),
		...rest,
	};
}

export function showLikedVideoPicker(
	app: App,
	overrides: { inVault?: Map<string, TFile> } & Partial<Parameters<typeof ConductorSelectorModal.show>[1]> = {},
): Promise<YouTubeVideo | null> {
	return ConductorSelectorModal.show(
		app,
		likedVideoPickerOptions(app, overrides),
	) as Promise<YouTubeVideo | null>;
}

export async function openOrCreateVideoNote(
	app: App,
	video: YouTubeVideo,
	inVault: Map<string, TFile>,
	options: { open?: boolean } = {},
): Promise<TFile | null> {
	const open = options.open ?? true;
	const existing = inVault.get(canonicalYouTubeUrl(video.id)) ??
		(video.notePath ? app.vault.getAbstractFileByPath(video.notePath) as TFile | null : null);
	if (existing instanceof TFile) {
		if (open) await app.workspace.getLeaf(false).openFile(existing);
		new Notice(`YouTube video note already exists: `);
		return existing;
	}

	try {
		const result = await createYouTubeVideoNoteRequest(video.url);
		const file = await waitForVaultFile(app, result.notePath);
		if (!file) {
			new Notice(
				`YouTube video note was created at  but could not be opened.`,
			);
			return null;
		}
		if (open) await app.workspace.getLeaf(false).openFile(file);
		new Notice(`YouTube video note created: `);
		return file;
	} catch (error) {
		if (error instanceof YouTubeVideoAlreadyExistsError) {
			const existingFile = error.notePath
				? app.vault.getFileByPath(error.notePath)
				: null;
			if (existingFile) {
				if (open) await app.workspace.getLeaf(false).openFile(existingFile);
				new Notice(
					`YouTube video note already exists: `,
				);
				return existingFile;
			} else {
				new Notice(error.message);
				return null;
			}
		}
		new Notice(
			`Could not create YouTube video note: ${
				error instanceof Error ? error.message : String(error)
			}`,
		);
		return null;
	}
}

export { waitForVaultFile };
