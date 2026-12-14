import { App, Notice, TFile, moment, parseFrontMatterStringArray } from "obsidian";
import {
	ConductorSelectorGrouping,
	ConductorSelectorOptions,
} from "./conductor-selector-modal";
import { getTopicNamesForNote } from "./topics";
import {
	BACKLOG_ITEM_STATUSES,
	getBacklogItemStatus,
} from "./backlog";

// Journal basenames look like "2026-08-21 1200 - Title" or "2026-02-15 1232 sprint at the end".
const JOURNAL_TITLE_PATTERN = /^(\d{4}-\d{2}-\d{2}) (\d{4})(?: - )?(.*)$/;

type CategoryDisplayConfig = {
	getText: (app: App, file: TFile) => string;
	getSearchText?: (app: App, file: TFile) => string;
	getSearchTexts?: (app: App, file: TFile) => string[];
	getSubtext?: (app: App, file: TFile) => string | null;
	// Right-aligned value on the title line (e.g. a rating shown as stars).
	getTitleRightMeta?: (app: App, file: TFile) => string | null;
	getBadges?: (app: App, file: TFile) => string[];
	sortItems?: (app: App, a: TFile, b: TFile) => number;
	// While searching, order groups (and items within them) by match relevance
	// and move the strongest matching group to the top.
	rankGroupsByRelevance?: boolean;
	getGroupings?: (app: App) => ConductorSelectorGrouping<TFile>[];
};

function stripWikilink(link: string): string {
	return link.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();
}

function getFrontmatterArray(
	app: App,
	file: TFile,
	key: string,
): string[] {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	return parseFrontMatterStringArray(frontmatter, key) ?? [];
}

function getFrontmatterString(
	app: App,
	file: TFile,
	key: string,
): string | undefined {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const value = frontmatter?.[key];
	return typeof value === "string" ? value : undefined;
}

// --- Default config ---

const defaultConfig: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	sortItems: (_app, a, b) => a.basename.localeCompare(b.basename),
};

// --- Journal config ---

const journalConfig: CategoryDisplayConfig = {
	getText: (_app, file) => {
		const match = file.basename.match(JOURNAL_TITLE_PATTERN);
		return match?.[3]?.trim() || file.basename;
	},
	getSearchText: (app, file) => {
		const match = file.basename.match(JOURNAL_TITLE_PATTERN);
		const title = match?.[3]?.trim() || file.basename;
		const topics = getTopicNamesForNote(app, file);
		return topics.length === 0 ? title : `${title} ${topics.join(" ")}`;
	},
	getSubtext: (app, file) => {
		const topics = getTopicNamesForNote(app, file);
		return topics.join(", ") || null;
	},
	sortItems: (_app, a, b) => {
		const matchA = a.basename.match(JOURNAL_TITLE_PATTERN);
		const matchB = b.basename.match(JOURNAL_TITLE_PATTERN);
		if (!matchA || !matchB) return a.basename.localeCompare(b.basename);
		const sortA = moment(`${matchA[1]} ${matchA[2]}`, "YYYY-MM-DD HHmm").valueOf();
		const sortB = moment(`${matchB[1]} ${matchB[2]}`, "YYYY-MM-DD HHmm").valueOf();
		return sortB - sortA;
	},
	getGroupings: (_app) => [
		{
			id: "day",
			label: "By Day",
			buildGroups: (files) => {
				const groups: { header: string; items: TFile[] }[] = [];
				let currentDay = "";
				for (const file of files) {
					const match = file.basename.match(JOURNAL_TITLE_PATTERN);
					const dateText = match
						? moment(match[1]).format("dddd D MMMM YYYY")
						: "Unknown Date";
					if (dateText !== currentDay) {
						currentDay = dateText;
						groups.push({ header: currentDay, items: [] });
					}
					groups[groups.length - 1].items.push(file);
				}
				return groups;
			},
		},
	],
};

// --- Experiment config ---

type ExperimentKind = "short" | "long" | "other";

const experimentKindOrder: Record<ExperimentKind, number> = {
	short: 0,
	long: 1,
	other: 2,
};

const experimentKindLabel: Record<ExperimentKind, string> = {
	short: "Short",
	long: "Long",
	other: "Other",
};

function getExperimentKind(app: App, file: TFile): ExperimentKind {
	const types = getFrontmatterArray(app, file, "type");
	for (const link of types) {
		const value = stripWikilink(link);
		if (value === "Short Experiment") return "short";
		if (value === "Long Experiment") return "long";
	}
	return "other";
}

const experimentConfig: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	sortItems: (app, a, b) => {
		const ka = experimentKindOrder[getExperimentKind(app, a)];
		const kb = experimentKindOrder[getExperimentKind(app, b)];
		if (ka !== kb) return ka - kb;
		return a.basename.localeCompare(b.basename);
	},
	getGroupings: (app) => [
		{
			id: "type",
			label: "By Type",
			buildGroups: (files) => {
				const buckets = new Map<ExperimentKind, TFile[]>();
				for (const file of files) {
					const kind = getExperimentKind(app, file);
					if (!buckets.has(kind)) buckets.set(kind, []);
					buckets.get(kind)!.push(file);
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => experimentKindOrder[a] - experimentKindOrder[b])
					.map(([kind, bucket]) => ({
						header: experimentKindLabel[kind],
						items: bucket.sort((x, y) => x.basename.localeCompare(y.basename)),
					}));
			},
		},
	],
};

// --- Person config ---

function getFirstWikilinkValue(app: App, file: TFile, key: string): string | null {
	const values = getFrontmatterArray(app, file, key);
	for (const link of values) {
		const stripped = stripWikilink(link);
		if (stripped) return stripped;
	}
	return null;
}

// A person's type (e.g. Musician, Author), taken from the first `type`
// wikilink. Null when the note declares none.
export function getPersonType(app: App, file: TFile): string | null {
	return getFirstWikilinkValue(app, file, "type");
}

const personConfig: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	sortItems: (app, a, b) => {
		const typeA = getPersonType(app, a) ?? "zzz";
		const typeB = getPersonType(app, b) ?? "zzz";
		if (typeA !== typeB) return typeA.localeCompare(typeB);
		return a.basename.localeCompare(b.basename);
	},
	getGroupings: (app) => [
		{
			id: "type",
			label: "By Type",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const type = getPersonType(app, file) ?? "Other";
					if (!buckets.has(type)) buckets.set(type, []);
					buckets.get(type)!.push(file);
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([type, bucket]) => ({
						header: type,
						items: bucket.sort((x, y) => x.basename.localeCompare(y.basename)),
					}));
			},
		},
	],
};

// --- Event config ---

const eventDateSort = (app: App, a: TFile, b: TFile): number => {
	const dateA = getFrontmatterString(app, a, "date-of-event") ?? "9999-99-99";
	const dateB = getFrontmatterString(app, b, "date-of-event") ?? "9999-99-99";
	return dateA.localeCompare(dateB);
};

const eventConfig: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	getBadges: (app, file) => {
		const badges: string[] = [];
		const dateOfEvent = getFrontmatterString(app, file, "date-of-event");
		if (dateOfEvent) badges.push(dateOfEvent);
		const cities = getFrontmatterArray(app, file, "city");
		for (const city of cities) {
			const stripped = stripWikilink(city);
			if (stripped) badges.push(stripped);
		}
		return badges;
	},
	sortItems: (app, a, b) => eventDateSort(app, a, b),
	getGroupings: (app) => [
		{
			id: "type",
			label: "Group by Type",
			toggleKey: "t",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const type = getFirstWikilinkValue(app, file, "type") ?? "Other";
					if (!buckets.has(type)) buckets.set(type, []);
					buckets.get(type)!.push(file);
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([type, bucket]) => ({
						header: type,
						items: bucket.sort((x, y) => eventDateSort(app, x, y)),
					}));
			},
		},
		{
			id: "year",
			label: "Group by Year",
			toggleKey: "y",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const date = getFrontmatterString(app, file, "date-of-event");
					const year = date ? date.substring(0, 4) : "Unknown";
					if (!buckets.has(year)) buckets.set(year, []);
					buckets.get(year)!.push(file);
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => b.localeCompare(a))
					.map(([year, bucket]) => ({
						header: year,
						items: bucket.sort((x, y) => eventDateSort(app, x, y)),
					}));
			},
		},
		{
			id: "city",
			label: "Group by City",
			toggleKey: "c",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const city = getFirstWikilinkValue(app, file, "city") ?? "Unknown";
					if (!buckets.has(city)) buckets.set(city, []);
					buckets.get(city)!.push(file);
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([city, bucket]) => ({
						header: city,
						items: bucket.sort((x, y) => eventDateSort(app, x, y)),
					}));
			},
		},
	],
};

// --- Backlog Item config ---

const dateAddedValue = (app: App, file: TFile): number => {
	const date = getFrontmatterString(app, file, "date-added");
	if (!date) return 0;
	const value = moment(date, "YYYY-MM-DDTHH:mm:ss").valueOf();
	return Number.isFinite(value) ? value : 0;
};

const backlogItemConfig: CategoryDisplayConfig = {
	getText: (_app, file) => {
		const match = file.basename.match(JOURNAL_TITLE_PATTERN);
		return match?.[3]?.trim() || file.basename;
	},
	getSubtext: (app, file) => {
		const reason =
			getFrontmatterString(app, file, "reason-comment") ??
			getFrontmatterString(app, file, "reason");
		return reason ? reason : null;
	},
	getBadges: (app, file) => {
		const badges: string[] = [];
		const status = getBacklogItemStatus(app, file);
		if (status) badges.push(status);
		const dateAdded = getFrontmatterString(app, file, "date-added");
		if (dateAdded) badges.push(dateAdded.substring(0, 10));
		return badges;
	},
	sortItems: (app, a, b) => dateAddedValue(app, b) - dateAddedValue(app, a),
	getGroupings: (app) => [
		{
			id: "status",
			label: "By Status",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const status =
						getBacklogItemStatus(app, file) ?? "Unknown";
					if (!buckets.has(status)) buckets.set(status, []);
					buckets.get(status)!.push(file);
				}
				const statusRank =
					Object.fromEntries(
						BACKLOG_ITEM_STATUSES.map((s, i) => [s, i]),
					) as Record<string, number>;
				return [...buckets.entries()]
					.sort(([a], [b]) => {
						const ra = statusRank[a] ?? Number.MAX_SAFE_INTEGER;
						const rb = statusRank[b] ?? Number.MAX_SAFE_INTEGER;
						return ra - rb;
					})
					.map(([status, bucket]) => ({
						header: status,
						items: bucket.sort(
							(x, y) => dateAddedValue(app, x) - dateAddedValue(app, y),
						),
					}));
			},
		},
	],
};

// --- Wisdom config ---

const WISDOM_RATING_MAX = 5;
const WISDOM_NO_TOPIC_HEADER = "No Topic";

// Wisdom notes carry an optional 1-5 `rating` in frontmatter. Numeric strings
// are accepted too, since frontmatter imports sometimes quote the value.
function getWisdomRating(app: App, file: TFile): number | null {
	const raw = app.metadataCache.getFileCache(file)?.frontmatter?.rating;
	const value =
		typeof raw === "number"
			? raw
			: typeof raw === "string"
				? Number(raw.trim())
				: NaN;
	if (!Number.isFinite(value) || value <= 0) return null;
	return Math.min(WISDOM_RATING_MAX, Math.round(value));
}

const wisdomConfig: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	// Topics are searchable as well as titles, so a note is found by what it's
	// about and not just by the words in its name. Each is a separate field, so
	// a query has to match one of them rather than span across them.
	getSearchTexts: (app, file) => [
		file.basename,
		...getTopicNamesForNote(app, file),
	],
	getSubtext: (app, file) => getTopicNamesForNote(app, file).join(", ") || null,
	getTitleRightMeta: (app, file) => {
		const rating = getWisdomRating(app, file);
		return rating ? "★".repeat(rating) : null;
	},
	sortItems: (_app, a, b) => a.basename.localeCompare(b.basename),
	// A search should surface the strongest match first, not leave it buried in
	// an alphabetically-ordered topic group.
	rankGroupsByRelevance: true,
	getGroupings: (app) => [
		{
			id: "topic",
			label: "By Topic",
			toggleKey: "t",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const topics = getTopicNamesForNote(app, file);
					// A note is listed under every topic it has, so it stays
					// discoverable from any of them. Untopiced notes still
					// need somewhere to live.
					const headers =
						topics.length > 0 ? topics : [WISDOM_NO_TOPIC_HEADER];
					for (const header of headers) {
						if (!buckets.has(header)) buckets.set(header, []);
						buckets.get(header)!.push(file);
					}
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => {
						if (a === WISDOM_NO_TOPIC_HEADER) return 1;
						if (b === WISDOM_NO_TOPIC_HEADER) return -1;
						return a.localeCompare(b);
					})
					.map(([header, bucket]) => ({
						header,
						items: bucket.sort((x, y) =>
							x.basename.localeCompare(y.basename),
						),
					}));
			},
		},
		{
			id: "rating",
			label: "By Rating",
			toggleKey: "r",
			buildGroups: (files) => {
				const buckets = new Map<number, TFile[]>();
				const unrated: TFile[] = [];
				for (const file of files) {
					const rating = getWisdomRating(app, file);
					if (rating === null) {
						unrated.push(file);
						continue;
					}
					if (!buckets.has(rating)) buckets.set(rating, []);
					buckets.get(rating)!.push(file);
				}
				const sortByTitle = (x: TFile, y: TFile) =>
					x.basename.localeCompare(y.basename);
				const groups = [...buckets.entries()]
					.sort(([a], [b]) => b - a)
					.map(([rating, bucket]) => ({
						header: "★".repeat(rating),
						items: bucket.sort(sortByTitle),
					}));
				if (unrated.length > 0) {
					groups.push({
						header: "Unrated",
						items: unrated.sort(sortByTitle),
					});
				}
				return groups;
			},
		},
	],
};

// --- Config lookup ---

const CATEGORY_CONFIGS: Record<string, CategoryDisplayConfig> = {
	Journal: journalConfig,
	Experiment: experimentConfig,
	Person: personConfig,
	Event: eventConfig,
	"Backlog Item": backlogItemConfig,
	Wisdom: wisdomConfig,
};

function getCategoryDisplayConfig(category: string): CategoryDisplayConfig {
	return CATEGORY_CONFIGS[category] ?? defaultConfig;
}

// --- Category manifest ---
//
// Mirrors the note-actions registry: category-specific behavior is declared in
// one place rather than scattered through command switch statements. The
// combined open/create flow uses this to decide:
//   - which group a category appears under in the category picker
//   - whether the category is offered at all
//   - whether notes can be created for it, and how
//   - where template/generic notes are created (default: References/)
//
// Categories not listed here are included, appear under "Other", can be
// created, and use a same-named template before a plain-note fallback.

export const CATEGORY_GROUPS = [
	"Capture",
	"Work",
	"Journal",
	"Reference/Media",
	"Other",
] as const;

export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

export const DEFAULT_CATEGORY_GROUP: CategoryGroup = "Other";
export const DEFAULT_CATEGORY_DIRECTORY = "References/";

export type CategoryCreateOptions = {
	open?: boolean;
	selectedText?: string;
	sourceFile?: TFile | null;
	// Set when a category offers more than one way to create a note.
	variantId?: string;
};

export type CategoryCreateHandler = (
	app: App,
	query: string,
	options: CategoryCreateOptions,
) => Promise<TFile | null>;

// An extra way of creating a note within a category, shown alongside the
// default create row (e.g. "Journal for a Problem" under Journal).
export type CategoryCreateVariant = {
	id: string;
	label: (query: string) => string;
	meta?: string;
	create: CategoryCreateHandler;
};

// "none" opts a category out of creation entirely (e.g. Music Release, whose
// notes are created by a BFF endpoint). "template" forces template creation
// even when no template file exists yet.
export type CategoryCreationKind = "bespoke" | "spotify" | "template" | "none";

export type CategoryDefinition = {
	group?: CategoryGroup;
	includeInPicker?: boolean;
	// Show in the category picker even when no vault note uses the category.
	// Used for creation options from `Create Note` that aren't real categories.
	standalone?: boolean;
	kind?: CategoryCreationKind;
	create?: CategoryCreateHandler;
	createVariants?: CategoryCreateVariant[];
	createLabel?: (query: string) => string;
	createMeta?: string;
	// Template name; defaults to the category name.
	template?: string;
	// Directory for template/generic creation; defaults to References/.
	directory?: string;
};

const CATEGORY_DEFINITIONS: Record<string, CategoryDefinition> = {
	// Capture
	"Plain Note": {
		group: "Capture",
		standalone: true,
		kind: "bespoke",
		create: async (app, query, options) =>
			(await import("src/commands/create-note")).createPlainNote(app, {
				open: options.open ?? false,
				title: query,
			}),
	},
	Inbox: {
		group: "Capture",
		kind: "bespoke",
		createLabel: (query) =>
			query ? `+ Create “${query}” Inbox Note…` : "+ Create new Inbox Note…",
		create: async (app, query, options) =>
			(await import("src/commands/create-new-inbox-note")).createNewInboxNote(app, {
				open: options.open ?? false,
				initialTitle: query,
			}),
	},

	// Work
	Task: { group: "Work", kind: "bespoke", create: async (app, query, options) =>
		(await import("src/commands/create-task")).showCreateTaskFlow(app, {
			open: options.open ?? false,
			initialName: query,
		}) },
	Epic: { group: "Work", kind: "bespoke", create: async (app, query, options) =>
		(await import("src/commands/create-epic")).createEpic(app, {
			open: options.open ?? false,
			initialName: query,
		}) },
	"Epic (Category)": { group: "Work", kind: "bespoke", create: async (app, query, options) =>
		(await import("src/commands/create-epic")).createEpic(app, {
			open: options.open ?? false,
			initialName: query,
		}) },
	Project: { group: "Work", kind: "bespoke", create: async (app, query, options) =>
		(await import("src/commands/create-project")).createProject(app, {
			open: options.open ?? false,
			initialName: query,
		}) },
	"Project Note": { group: "Work", kind: "bespoke", create: async (app, query, options) =>
		(await import("src/commands/create-project-note")).createProjectNote(app, {
			openCreated: options.open ?? false,
			initialTitle: query,
			selectedText: options.selectedText,
		}) },
	Meeting: { group: "Work", kind: "bespoke", create: async (app, query, options) =>
		(await import("src/commands/create-meeting")).createMeeting(app, {
			open: options.open ?? false,
			initialName: query,
		}) },

	// Journal
	Journal: {
		group: "Journal",
		kind: "bespoke",
		create: async (app, query, options) =>
			(await import("src/journal")).createJournalNote(app, query, undefined, {
				open: options.open ?? false,
			}),
		createVariants: [
			{
				id: "journal-for-problem",
				label: (query) =>
					query
						? `+ Create “${query}” Journal for a Problem…`
						: "+ Create Journal for a Problem…",
				meta: "Choose problems, then create the journal note",
				create: async (app, query, options) =>
					(await import("src/commands/create-journal-note-for-problem")).createJournalNoteForProblem(app, {
						open: options.open ?? false,
						initialTitle: query,
					}),
			},
			{
				id: "journal-for-experiment",
				label: (query) =>
					query
						? `+ Create “${query}” Journal for an Experiment…`
						: "+ Create Journal for an Experiment…",
				meta: "Choose experiments, then create the journal note",
				create: async (app, query, options) =>
					(await import("src/commands/create-journal-note-for-experiment")).createJournalNoteForExperiment(app, {
						open: options.open ?? false,
						initialTitle: query,
					}),
			},
		],
	},

	// Reference/Media
	Song: {
		group: "Reference/Media",
		kind: "spotify",
		createLabel: (query) =>
			query ? `+ Search Spotify for “${query}”…` : "+ Search Spotify for a song…",
		createMeta: "Search Spotify, then create the matching Song note",
		create: async (app, query, options) =>
			(await import("src/commands/create-song-note")).createSongNote(app, {
				open: options.open ?? false,
				replaceSelection: false,
				query,
			}),
		createVariants: [
			{
				id: "song-from-general-rotation",
				label: (query) =>
					query
						? `+ Find “${query}” in General Rotation Playlist…`
						: "+ Open/Create Note from General Rotation Playlist…",
				meta: "Search the playlist; open an existing note or create one",
				create: async (app, query, options) =>
					(await import("src/commands/create-song-note-from-general-rotation")).openGeneralRotationPlaylistNote(app, {
						open: options.open ?? false,
						query,
					}),
			},
		],
	},
	"YouTube Video": {
		group: "Reference/Media",
		kind: "bespoke",
		create: async (app, query, options) =>
			(await import("src/commands/create-youtube-video-note")).createYouTubeVideoNote(app, {
				open: options.open ?? false,
				replaceSelection: false,
				query,
			}),
		createVariants: [
			{
				id: "youtube-video-from-liked",
				label: (query) =>
					query
						? `+ Find “${query}” in Liked Videos…`
						: "+ Create YouTube Video from Liked Videos…",
				meta: "Search liked videos, then create the note",
				create: async (app, query, options) =>
					(await import("src/commands/create-youtube-video-note-from-liked")).createYouTubeVideoNoteFromLiked(app, {
						open: options.open ?? false,
						query,
					}),
			},
		],
	},
	Quote: {
		group: "Reference/Media",
		kind: "bespoke",
		create: async (app, query, options) =>
			(await import("src/commands/create-quote")).createQuote(app, {
				open: options.open ?? false,
				initialQuote: query || options.selectedText,
			}),
		createVariants: [
			{
				id: "quote-from-current-note",
				label: (query) =>
					query
						? `+ Create “${query}” Quote from Current Note…`
						: "+ Create Quote from Current Note…",
				meta: "Use the current note as the quote source",
				create: async (app, query, options) =>
					(await import("src/commands/create-quote")).createQuoteUsingCurrentNoteAsSource(app, {
						open: options.open ?? false,
						initialQuote: query || options.selectedText,
						replaceSelection: false,
					}),
			},
		],
	},
	// Created via the BFF endpoint, not by this command.
	"Music Release": { group: "Reference/Media", kind: "none" },
	"Music Releases": { group: "Reference/Media", kind: "none" },
	Company: { group: "Reference/Media", directory: "References/" },
	Person: { group: "Reference/Media", directory: "References/" },
	Artist: { group: "Reference/Media", directory: "References/" },
	// Movies are imported/sourced elsewhere; the picker stays available but
	// this flow must not create a new movie note.
	Movie: { group: "Reference/Media", kind: "none" },

	// Hidden from the category picker.
	Consumption: { group: "Reference/Media", includeInPicker: false },
};

export function getCategoryDefinition(category: string): CategoryDefinition | null {
	return CATEGORY_DEFINITIONS[category] ?? null;
}

export function getCategoryGroup(category: string): CategoryGroup {
	return getCategoryDefinition(category)?.group ?? DEFAULT_CATEGORY_GROUP;
}

export function isCategoryIncludedInPicker(category: string): boolean {
	return getCategoryDefinition(category)?.includeInPicker !== false;
}

// Creation-only entries from `Create Note` (e.g. Plain Note) are shown in the
// combined flow even though no vault note carries that category yet.
export function getStandaloneCategories(): string[] {
	return Object.entries(CATEGORY_DEFINITIONS)
		.filter(([, definition]) => definition.standalone)
		.map(([category]) => category);
}

export function canCreateCategory(category: string): boolean {
	return getCategoryDefinition(category)?.kind !== "none";
}

export function getCategoryCreateDirectory(category: string): string {
	return getCategoryDefinition(category)?.directory ?? DEFAULT_CATEGORY_DIRECTORY;
}

export function getCategoryCreateVariants(category: string): CategoryCreateVariant[] {
	return getCategoryDefinition(category)?.createVariants ?? [];
}

export function getCreateChoiceLabel(
	category: string,
	query: string,
	variantId?: string,
): string {
	const variant = getCategoryCreateVariants(category).find(
		(item) => item.id === variantId,
	);
	if (variant) return variant.label(query);

	const definition = getCategoryDefinition(category);
	if (definition?.createLabel) return definition.createLabel(query);

	const trimmed = query.trim();
	return trimmed ? `+ Create “${trimmed}” ${category}…` : `+ Create new ${category}…`;
}

export function getCreateChoiceMeta(
	category: string,
	variantId?: string,
): string {
	const variant = getCategoryCreateVariants(category).find(
		(item) => item.id === variantId,
	);
	if (variant) return variant.meta ?? `Create a new ${category} note`;
	return getCategoryDefinition(category)?.createMeta ?? `Create a new ${category} note`;
}

function normalizeDirectory(directory: string): string {
	return directory.replace(/^\/+|\/+$/g, "");
}

async function ensureFolder(app: App, directory: string): Promise<void> {
	const normalized = normalizeDirectory(directory);
	if (!normalized) return;
	const parts = normalized.split("/");
	let current = "";
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

function buildNotePath(directory: string, name: string): string {
	const normalized = normalizeDirectory(directory);
	return normalized ? `${normalized}/${name}` : name;
}

function getUniqueTemplateNotePath(app: App, directory: string, name: string): string {
	let path = buildNotePath(directory, `${name}.md`);
	let counter = 2;
	while (app.vault.getFileByPath(path)) {
		path = buildNotePath(directory, `${name} ${counter}.md`);
		counter += 1;
	}
	return path;
}

function addCategoryToFrontmatter(
	app: App,
	file: TFile,
	category: string,
	title: string,
): Promise<void> {
	return app.fileManager.processFrontMatter(file, (frontmatter) => {
		const existing: unknown = frontmatter.categories;
		const categories: string[] = Array.isArray(existing)
			? existing.filter((value): value is string => typeof value === "string" && value.trim() !== "")
			: [];
		const wanted = `[[${category}]]`;
		if (!categories.includes(wanted)) categories.push(wanted);
		frontmatter.categories = categories;
		if (!frontmatter.title && title) frontmatter.title = title;
	});
}

async function createFromCategoryTemplate(
	app: App,
	category: string,
	title: string,
	directory: string,
): Promise<TFile | null> {
	const definition = getCategoryDefinition(category);
	const templateName = definition?.template ?? category;
	const { createFileFromTemplate, sanitizeFileName } = await import("src/utilities");
	await ensureFolder(app, directory);
	const file = await createFileFromTemplate(
		app,
		getUniqueTemplateNotePath(app, directory, sanitizeFileName(title) || category),
		templateName,
	);
	if (!file) return null;
	await addCategoryToFrontmatter(app, file, category, title);
	return file;
}

async function createGenericCategoryNote(
	app: App,
	category: string,
	title: string,
	directory: string,
): Promise<TFile | null> {
	const { sanitizeFileName } = await import("src/utilities");
	const name = sanitizeFileName(title) || category;
	await ensureFolder(app, directory);
	const path = getUniqueTemplateNotePath(app, directory, name);
	const escapedCategory = category.replace(/"/g, '\\"');
	const content = `---\ncategories:\n  - "[[${escapedCategory}]]"\ntitle: ${JSON.stringify(title)}\n---\n`;
	const file = await app.vault.create(path, content);
	await addCategoryToFrontmatter(app, file, category, title);
	return file;
}

async function promptForTemplateTitle(
	app: App,
	category: string,
): Promise<string | null> {
	const { TextInputModal } = await import("src/text-input-modal");
	const result = await TextInputModal.show(app, {
		title: `Title for new ${category} note`,
		placeholder: `Enter a title...`,
	});
	if (result.cancelled) return null;
	const title = result.value.trim();
	if (!title) {
		new Notice("A title is required");
		return null;
	}
	return title;
}

// Creates a note of `category` from the typed value. A selected create variant
// (or the default bespoke/Spotify creator) is dispatched first; all other
// categories use a same-named template when one exists, then a plain note.
export async function createNoteForCategory(
	app: App,
	category: string,
	query: string,
	options: CategoryCreateOptions = {},
): Promise<TFile | null> {
	const trimmed = query.trim();
	const definition = getCategoryDefinition(category);
	if (definition?.kind === "none") {
		new Notice(`Notes of category "${category}" cannot be created manually.`);
		return null;
	}
	const variant = definition?.createVariants?.find(
		(item) => item.id === options.variantId,
	);
	if (variant) return variant.create(app, trimmed, options);
	if (definition?.create) return definition.create(app, trimmed, options);

	let title = trimmed;
	if (!title) {
		const prompted = await promptForTemplateTitle(app, category);
		if (!prompted) return null;
		title = prompted;
	}

	const directory = getCategoryCreateDirectory(category);
	const templateExists = app.vault.getFileByPath(
		`_templates/${definition?.template ?? category}.md`,
	);
	if (templateExists || definition?.kind === "template") {
		const file = await createFromCategoryTemplate(app, category, title, directory);
		if (file) return file;
		new Notice(`Could not create ${category} note from template.`);
	}
	return createGenericCategoryNote(app, category, title, directory);
}

// --- Shared selector builder ---

export function buildCategoryNoteSelector(
	app: App,
	category: string,
	files: TFile[],
	currentFile?: TFile | null,
): ConductorSelectorOptions<TFile> {
	const config = getCategoryDisplayConfig(category);
	const filtered = currentFile
		? files.filter((f) => f.path !== currentFile.path)
		: files;

	return {
		items: filtered,
		placeholder: `Select a ${category.toLowerCase()} note...`,
		emptyText: `No ${category.toLowerCase()} notes found`,
		getText: (file) => config.getText(app, file),
		getSearchText: config.getSearchText
			? (file) => config.getSearchText!(app, file)
			: undefined,
		getSearchTexts: config.getSearchTexts
			? (file) => config.getSearchTexts!(app, file)
			: undefined,
		getSubtext: config.getSubtext
			? (file) => config.getSubtext!(app, file)
			: undefined,
		getTitleRightMeta: config.getTitleRightMeta
			? (file) => config.getTitleRightMeta!(app, file)
			: undefined,
		getBadges: config.getBadges
			? (file) => config.getBadges!(app, file)
			: undefined,
		sortItems: config.sortItems
			? (a, b) => config.sortItems!(app, a, b)
			: undefined,
		rankGroupsByRelevance: config.rankGroupsByRelevance,
		groupings: config.getGroupings?.(app),
	};
}
