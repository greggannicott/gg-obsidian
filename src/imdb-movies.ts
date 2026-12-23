import { App, TFile } from "obsidian";
import { ConductorSelectorModal } from "./conductor-selector-modal";
import {
	IMDbMovie,
	extractIMDbTitleId,
	searchIMDbMovies,
} from "./bff";
import { MOVIE_TITLE_MAX_LENGTH } from "./movie";
import { getFilesWithCategory } from "./utilities";

const IMDB_SEARCH_MIN_LENGTH = 2;
const IMDB_SEARCH_DEBOUNCE_MS = 500;
const IMDB_SEARCH_LIMIT = 20;

// Index existing Movie notes by the IMDb title ID in their `imdb-url`.
export function getMovieNotesByImdbId(app: App): Map<string, TFile> {
	const byId = new Map<string, TFile>();
	for (const file of getFilesWithCategory(app, "Movie")) {
		const imdbUrl = app.metadataCache.getFileCache(file)?.frontmatter?.[
			"imdb-url"
		];
		if (typeof imdbUrl !== "string") continue;
		const id = extractIMDbTitleId(imdbUrl);
		if (id && !byId.has(id)) byId.set(id, file);
	}
	return byId;
}

function formatDuration(iso?: string): string | null {
	if (!iso) return null;
	const match = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(iso);
	if (!match) return null;
	const hours = match[1] ? parseInt(match[1], 10) : 0;
	const minutes = match[2] ? parseInt(match[2], 10) : 0;
	if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
	if (hours > 0) return `${hours}h`;
	return minutes > 0 ? `${minutes}m` : null;
}

export function imdbMoviePickerOptions(
	app: App,
	overrides: { inVault?: Map<string, TFile> } & Partial<
		Parameters<typeof ConductorSelectorModal.show>[1]
	> = {},
): Parameters<typeof ConductorSelectorModal.show>[1] {
	const inVault = overrides.inVault ?? getMovieNotesByImdbId(app);
	const { inVault: _inVault, ...rest } = overrides;

	return {
		items: [],
		placeholder: "Search IMDb for a movie…",
		emptyText: `Type at least ${IMDB_SEARCH_MIN_LENGTH} characters or paste an IMDb URL`,
		searchItems: (query: string) =>
			searchIMDbMovies(query, IMDB_SEARCH_LIMIT),
		searchMinLength: IMDB_SEARCH_MIN_LENGTH,
		searchDebounceMs: IMDB_SEARCH_DEBOUNCE_MS,
		getText: (movie: IMDbMovie) => movie.title,
		titleMaxLength: MOVIE_TITLE_MAX_LENGTH,
		getSubtext: (movie: IMDbMovie) => movie.cast ?? null,
		getCover: (movie: IMDbMovie) => movie.cover ?? null,
		getMeta: (movie: IMDbMovie) => {
			const meta: { value: string }[] = [];
			if (movie.year) meta.push({ value: String(movie.year) });
			const duration = formatDuration(movie.duration);
			if (duration) meta.push({ value: duration });
			if (movie.imdbRating) {
				meta.push({ value: `IMDb ${movie.imdbRating.toFixed(1)}` });
			}
			return meta.length ? meta : null;
		},
		getBadges: (movie: IMDbMovie) =>
			inVault.has(movie.id) || movie.notePath ? ["In vault"] : [],
		busyMessage: "Creating movie note…",
		...rest,
	};
}

export function showIMDbMoviePicker(
	app: App,
	overrides: { inVault?: Map<string, TFile> } & Partial<
		Parameters<typeof ConductorSelectorModal.show>[1]
	> = {},
): Promise<IMDbMovie | null> {
	return ConductorSelectorModal.show(
		app,
		imdbMoviePickerOptions(app, overrides),
	) as Promise<IMDbMovie | null>;
}
