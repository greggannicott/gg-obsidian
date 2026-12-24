import { App, TFile, moment } from "obsidian";
import type { ConductorSelectorOptions } from "../conductor-selector-modal";
import { artistPickerOptions } from "../choose-artist-modal";
import { moviePickerOptions } from "../choose-movie-modal";
import { musicReleasePickerOptions } from "../choose-music-release-modal";
import { projectSelectorOptions } from "../choose-project-modal";
import {
	experimentSelectorOptionsSingle,
	showExperimentSelectorSingle,
} from "../choose-experiment-modal";
import {
	epicSelectorOptions,
	EpicChoice,
	showEpicSelectorSingle,
} from "../choose-epic-modal";
import {
	projectNoteSelectorOptions,
	ProjectNoteChoice,
	showProjectNoteSelector,
} from "../choose-project-note-modal";
import { getEpics } from "../epics";
import { getProjects, Project } from "../projects";
import { getTask, TaskType } from "../tasks";
import { taskSelectorOptions } from "../choose-task.modal";
import {
	getFilesWithCategory,
	getFilesWithCategoryAndType,
	getInboxDateGrouping,
	getInboxFiles,
	getNoteTitle,
	isFileType,
} from "../utilities";
import { getTopicNamesForNote } from "../topics";
import { buildCategoryNoteSelector } from "./selectors";
import { getVideoCover } from "../youtube";
import {
	BACKLOG_ITEM_STATUSES,
	getBacklogItemStatus,
} from "../backlog";
import { musicReleaseActions } from "../note-actions/definitions/music-release";
import { taskActions } from "../note-actions/definitions/task";
import {
	getFirstWikilinkValue,
	getFrontmatterArray,
	getFrontmatterFlag,
	getFrontmatterString,
	getPersonType,
	linkedNames,
} from "./frontmatter";
import {
	ANY_NOTE_CATEGORY,
	type CategoryDefinition,
	type CategoryDisplayConfig,
	type CategorySelectorDefinition,
} from "./types";

// Journal basenames look like "2026-08-21 1200 - Title" or
// "2026-02-15 1232 sprint at the end".
const JOURNAL_TITLE_PATTERN = /^(\d{4}-\d{2}-\d{2}) (\d{4})(?: - )?(.*)$/;

export const DEFAULT_DISPLAY_CONFIG: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	sortItems: (_app, a, b) => a.basename.localeCompare(b.basename),
};

// --- Display configs ---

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
	getGroupings: () => [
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
	for (const link of getFrontmatterArray(app, file, "type")) {
		const value = link.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();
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

const eventDateSort = (app: App, a: TFile, b: TFile): number => {
	const dateA = getFrontmatterString(app, a, "date-of-event") ?? "9999-99-99";
	const dateB = getFrontmatterString(app, b, "date-of-event") ?? "9999-99-99";
	return dateA.localeCompare(dateB);
};

const runDateSortDesc = (app: App, a: TFile, b: TFile): number =>
	eventDateSort(app, b, a);

const eventConfig: CategoryDisplayConfig = {
	getText: (_app, file) => file.basename,
	getBadges: (app, file) => {
		const badges: string[] = [];
		const dateOfEvent = getFrontmatterString(app, file, "date-of-event");
		if (dateOfEvent) badges.push(dateOfEvent);
		for (const city of getFrontmatterArray(app, file, "city")) {
			const stripped = city.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();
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

const runConfig: CategoryDisplayConfig = {
	...eventConfig,
	getBadges: () => [],
	getTitlePrefix: (app, file) => {
		const raw = app.metadataCache.getFileCache(file)?.frontmatter?.[
			"date-of-event"
		];
		if (raw instanceof Date) return raw.toISOString().slice(0, 10);
		if (typeof raw === "string") {
			const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
			if (match) return match[0];
		}
		return null;
	},
	getTitleRightMeta: (app, file) => {
		const d = app.metadataCache.getFileCache(file)?.frontmatter?.distance;
		if (d == null || d === "") return null;
		return `${d} km`;
	},
	sortItems: (app, a, b) => runDateSortDesc(app, a, b),
	getGroupings: (app) => [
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
						items: bucket.sort((x, y) =>
							runDateSortDesc(app, x, y),
						),
					}));
			},
		},
		{
			id: "run-type",
			label: "Group by Run Type",
			toggleKey: "r",
			buildGroups: (files) => {
				const buckets = new Map<string, TFile[]>();
				for (const file of files) {
					const type =
						getFirstWikilinkValue(app, file, "run-type") ?? "Other";
					if (!buckets.has(type)) buckets.set(type, []);
					buckets.get(type)!.push(file);
				}
				return [...buckets.entries()]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([type, bucket]) => ({
						header: type,
						items: bucket.sort((x, y) =>
							runDateSortDesc(app, x, y),
						),
					}));
			},
		},
	],
};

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
					const status = getBacklogItemStatus(app, file) ?? "Unknown";
					if (!buckets.has(status)) buckets.set(status, []);
					buckets.get(status)!.push(file);
				}
				const statusRank = Object.fromEntries(
					BACKLOG_ITEM_STATUSES.map((status, index) => [status, index]),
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

const WISDOM_RATING_MAX = 5;
const WISDOM_NO_TOPIC_HEADER = "No Topic";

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
	getSearchTexts: (app, file) => [
		file.basename,
		...getTopicNamesForNote(app, file),
	],
	getSubtext: (app, file) =>
		getTopicNamesForNote(app, file).join(", ") || null,
	getTitleRightMeta: (app, file) => {
		const rating = getWisdomRating(app, file);
		return rating ? "★".repeat(rating) : null;
	},
	sortItems: (_app, a, b) => a.basename.localeCompare(b.basename),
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

// --- Selector helpers ---

function fileSelector(
	options: ConductorSelectorOptions<TFile>,
): CategorySelectorDefinition<TFile> {
	return {
		options,
		describe: (file) => ({ file, label: options.getText(file) }),
	};
}

function projectSelector(
	app: App,
): CategorySelectorDefinition<Project> {
	const options = projectSelectorOptions(app, getProjects(app));
	return {
		options,
		describe: (project) => ({
			file: project.file,
			label: options.getText(project),
		}),
	};
}

function projectNoteSelector(
	app: App,
	associations: Parameters<typeof projectNoteSelectorOptions>[1],
): CategorySelectorDefinition<ProjectNoteChoice> {
	const options = projectNoteSelectorOptions(app, associations);
	return {
		options,
		describe: (choice) =>
			choice.kind === "note"
				? { file: choice.file, label: options.getText(choice) }
				: null,
	};
}

function experimentSelector(
	app: App,
): CategorySelectorDefinition<ReturnType<typeof experimentSelectorOptionsSingle>["items"][number]> {
	const options = experimentSelectorOptionsSingle(app);
	return {
		options,
		describe: (experiment) => ({
			file: experiment.file,
			label: experiment.name,
		}),
	};
}

function epicSelector(app: App): CategorySelectorDefinition<EpicChoice> {
	const base = epicSelectorOptions(getEpics(app));
	const items = base.items.filter(
		(choice): choice is NonNullable<EpicChoice> => choice !== null,
	);
	const groupings = base.groupings?.map((grouping) => ({
		...grouping,
		buildGroups: (choices: EpicChoice[]) =>
			grouping.buildGroups(
				choices.filter((choice): choice is NonNullable<EpicChoice> => choice !== null),
			),
	}));
	const options: ConductorSelectorOptions<EpicChoice> = {
		...base,
		items,
		groupings,
	};
	return {
		options,
		describe: (epic) =>
			epic ? { file: epic.file, label: epic.name } : null,
	};
}

async function promptForExperimentName(
	app: App,
	initialValue = "",
): Promise<string | null> {
	const { TextInputModal } = await import("../text-input-modal");
	const result = await TextInputModal.show(app, {
		title: "Experiment Name",
		placeholder: "Enter experiment name...",
		value: initialValue || undefined,
	});
	if (result.cancelled) return null;
	const name = result.value.trim();
	return name || null;
}

// --- Canonical category registry ---
//
// This is the single place where a category's picker/creation/context-panel/
// action behaviour is declared. Categories omitted from this map still work:
// `getCategoryDefinition()` supplies the defaults below.

export const CATEGORY_DEFINITIONS: Record<string, CategoryDefinition> = {
	// --- Capture ---

	[ANY_NOTE_CATEGORY]: {
		group: "Capture",
		standalone: true,
		pickerLabel: "Any Note",
		creation: {
			kind: "bespoke",
			label: (query) =>
				query ? `+ Create “${query}” note…` : "+ Create any note…",
			create: async (app, query, options) =>
				(await import("src/commands/create-plain-note")).createPlainNote(app, {
					open: options.open ?? false,
					title: query,
				}),
		},
	},
	Inbox: {
		group: "Capture",
		standalone: true,
		pickerLabel: "Inbox Note",
		selector: {
			buildOptions: (app) =>
				fileSelector({
					items: getInboxFiles(app).sort((a, b) =>
						a.basename.localeCompare(b.basename),
					),
					placeholder: "Select an inbox note...",
					emptyText: "No inbox notes found",
					getText: (file) => file.basename,
					groupings: [getInboxDateGrouping(app)],
				}),
		},
		creation: {
			kind: "bespoke",
			label: (query) =>
				query ? `+ Create “${query}” Inbox Note…` : "+ Create new Inbox Note…",
			meta: "Create a new inbox note",
			create: async (app, query, options) =>
				(await import("src/commands/create-new-inbox-note")).createNewInboxNote(app, {
					open: options.open ?? false,
					initialTitle: query,
				}),
		},
	},

	// --- Work ---

	Task: {
		group: "Work",
		actions: taskActions,
		contextPanel: {
			breadcrumbs: { baseVia: "parents", ancestors: ["parents"] },
		},
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategory(app, "Task").filter(
					(file) => file.path !== context.currentFile?.path,
				);
				const tasks = files
					.map((file) => getTask(app, file.path))
					.filter((task): task is NonNullable<typeof task> => Boolean(task))
					.filter((task) => !task.type?.includes(TaskType.BlogPost));
				return {
					options: taskSelectorOptions(app, tasks, {
						placeholder: "Select a task...",
					}),
					describe: (task: any) => ({
						file: task.file,
						label: task.name,
					}),
				};
			},
			useBuildOptionsForOpenOnly: false,
		},
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-task")).showCreateTaskFlow(app, {
					open: options.open ?? false,
					initialName: query,
				}),
		},
	},
	Epic: {
		group: "Work",
		selector: {
			buildOptions: (app) => epicSelector(app),
			// The open-only flow keeps its generic Epic note selector.
			useBuildOptionsForOpenOnly: false,
		},
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-epic")).createEpic(app, {
					open: options.open ?? false,
					initialName: query,
				}),
		},
	},
	"Epic (Category)": {
		group: "Work",
		contextPanel: { base: "Epics.base" },
		selector: {
			buildOptions: (app) => epicSelector(app),
			selectExisting: async (app) => {
				const epic = await showEpicSelectorSingle(app);
				return epic ? { file: epic.file, label: epic.name } : null;
			},
		},
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-epic")).createEpic(app, {
					open: options.open ?? false,
					initialName: query,
				}),
		},
	},
	Project: {
		group: "Work",
		contextPanel: { base: "Projects.base" },
		selector: {
			buildOptions: (app) => projectSelector(app),
		},
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-project")).createProject(app, {
					open: options.open ?? false,
					initialName: query,
				}),
		},
	},
	"Project Note": {
		group: "Work",
		contextPanel: {
			breadcrumbs: { baseVia: "parents", ancestors: ["parents"] },
		},
		selector: {
			buildOptions: (app, context) =>
				projectNoteSelector(app, {
					includeCreate: false,
					associations: context.associations,
				}),
			selectExisting: async (app, context) => {
				const choice = await showProjectNoteSelector(app, {
					includeCreate: false,
					associations: context.associations,
				});
				if (!choice || choice.kind !== "note") return null;
				return { file: choice.file, label: getNoteTitle(app, choice.file) };
			},
		},
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-project-note")).createProjectNote(app, {
					openCreated: options.open ?? false,
					initialTitle: query,
					selectedText: options.selectedText,
				}),
		},
	},
	Meeting: {
		group: "Work",
		contextPanel: { base: "Meetings.base" },
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-meeting")).createMeeting(app, {
					open: options.open ?? false,
					initialName: query,
				}),
		},
	},
	Experiment: {
		group: "Self Improvement",
		display: experimentConfig,
		contextPanel: { base: "Experiments.base" },
		selector: {
			buildOptions: (app) => experimentSelector(app),
			selectExisting: async (app) => {
				const experiment = await showExperimentSelectorSingle(app);
				return experiment
					? { file: experiment.file, label: experiment.name }
					: null;
			},
		},
		creation: {
			kind: "bespoke",
			label: (query) =>
				query
					? `+ Create “${query}” Short Experiment…`
					: "+ Create new Short Experiment…",
			meta: "Create a new short experiment note",
			create: async (app, query, options) => {
				const title =
					query.trim() ||
					(await promptForExperimentName(app, options.selectedText ?? ""));
				if (!title) return null;
				return (await import("src/experiments")).createNewExperiment(
					app,
					title,
					"Short Experiment",
				);
			},
			variants: [
				{
					id: "long-experiment",
					label: (query) =>
						query
							? `+ Create “${query}” Long Experiment…`
							: "+ Create new Long Experiment…",
					meta: "Create a new long experiment note",
					create: async (app, query, options) => {
						const title =
							query.trim() ||
							(await promptForExperimentName(app, options.selectedText ?? ""));
						if (!title) return null;
						return (await import("src/experiments")).createNewExperiment(
							app,
							title,
							"Long Experiment",
						);
					},
				},
			],
		},
	},

	// --- Journal ---

	Journal: {
		group: "Journal",
		display: journalConfig,
		contextPanel: { base: "Journals.base" },
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/journal")).createJournalNote(app, query, undefined, {
					open: options.open ?? false,
				}),
			variants: [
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
	},

	// --- Reference / Media ---

	Song: {
		group: "Music",
		contextPanel: {
			base: "Songs.base",
			breadcrumbs: {
				ancestors: [{ property: "artists", all: true }, "release"],
			},
		},
		creation: {
			kind: "spotify",
			label: (query) =>
				query ? `+ Search Spotify for “${query}”…` : "+ Search Spotify for a song…",
			meta: "Search Spotify, then create the matching Song note",
			create: async (app, query, options) =>
				(await import("src/commands/create-song-note")).createSongNote(app, {
					open: options.open ?? false,
					replaceSelection: false,
					query,
				}),
			variants: [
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
	},
	"YouTube Videos": {
		group: "Screen",
		pickerLabel: "YouTube Videos",
		standalone: true,
		contextPanel: { base: "Videos.base" },
		display: {
			getText: (_app, file) => file.basename,
			getSearchText: (app, file) => {
				const channel = getFirstWikilinkValue(app, file, "channel");
				return channel ? `${file.basename} ${channel}` : file.basename;
			},
			getSubtext: (app, file) => {
				return getFirstWikilinkValue(app, file, "channel");
			},
			getTitleRightMeta: (app, file) => {
				return getFrontmatterString(app, file, "duration-readable") ?? null;
			},
			sortItems: (_app, a, b) => a.basename.localeCompare(b.basename),
		},
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Clipping", "Video");
				const base = buildCategoryNoteSelector(app, "YouTube Videos", files, context.currentFile);
				return {
					options: {
						...base,
						getCover: (file: TFile) => getVideoCover(app, file),
					},
					describe: (file: TFile) => ({
						file,
						label: getNoteTitle(app, file),
					}),
				};
			},
		},
		creation: {
			kind: "bespoke",
			labelFromCreatedNote: true,
			label: (query) =>
				query
					? `+ Search YouTube for “${query}”…`
					: "+ Search YouTube for a video…",
			meta: "Search YouTube, then create the matching Video note",
			create: async (app, query, options) =>
				(await import("src/commands/create-youtube-video-note")).createYouTubeVideoNote(app, {
					open: options.open ?? false,
					replaceSelection: false,
					query,
				}),
			variants: [
				{
					id: "youtube-video-from-liked",
					label: (query) =>
						query
							? `+ Find “${query}” in Liked Videos…`
							: "+ Create Video from Liked Videos…",
					meta: "Search liked videos, then create the note",
					create: async (app, query, options) =>
						(await import("src/commands/create-youtube-video-note-from-liked")).createYouTubeVideoNoteFromLiked(app, {
							open: options.open ?? false,
							query,
						}),
				},
			],
		},
	},
	Quote: {
		group: "Other",
		contextPanel: { base: "Quotes.base" },
		creation: {
			kind: "bespoke",
			create: async (app, query, options) =>
				(await import("src/commands/create-quote")).createQuote(app, {
					open: options.open ?? false,
					initialQuote: query || options.selectedText,
				}),
			variants: [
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
	},
	"Music Release": {
		group: "Music",
		actions: musicReleaseActions,
		contextPanel: {
			base: (app, file) =>
				getFrontmatterFlag(app, file, "to-buy")
					? "Music to Buy.base"
					: "Music Releases.base",
			breadcrumbs: { ancestors: [{ property: "artists", all: true }] },
		},
		selector: {
			buildOptions: (app) =>
				fileSelector(musicReleasePickerOptions(app, { ownedOnly: false } as any)),
		},
		creation: { kind: "none" },
	},
	"Music Releases": {
		group: "Music",
		creation: { kind: "none" },
	},
	Movie: {
		group: "Screen",
		contextPanel: { base: "Movies.base" },
		selector: {
			buildOptions: (app) => fileSelector(moviePickerOptions(app)),
		},
		creation: {
			kind: "bespoke",
			labelFromCreatedNote: true,
			label: (query) =>
				query
					? `+ Search IMDb for “${query}”…`
					: "+ Search IMDb for a movie…",
			meta: "Search IMDb, then create the matching Movie note",
			create: async (app, query, options) =>
				(await import("src/commands/create-movie-note")).createMovieNote(app, {
					open: options.open ?? false,
					replaceSelection: false,
					query,
				}),
		},
	},
	Artist: {
		group: "Music",
		contextPanel: { base: "Artists.base" },
		selector: {
			buildOptions: (app) => fileSelector(artistPickerOptions(app)),
		},
		creation: { directory: "References/" },
	},
	Company: {
		group: "Other",
		contextPanel: { base: "Companies.base" },
		creation: { directory: "References/" },
	},
	Person: {
		group: "Other",
		display: personConfig,
		contextPanel: { base: "People.base" },
		creation: { directory: "References/" },
	},
	Consumption: {
		group: "Screen",
		includeInPicker: false,
		contextPanel: {
			base: (app, file) => {
				const types = linkedNames(app, file, "type");
				if (types.includes("Listen")) return "Listens.base";
				if (types.includes("Viewing")) return "Viewings.base";
				return null;
			},
		},
	},

	// --- Other categories with configured context panels ---

	App: { contextPanel: { base: "Apps.base" }, creation: { directory: "References/" } },
	Award: { contextPanel: { base: "Awards.base" }, creation: { directory: "References/" } },
	"Backlog Item": {
		display: backlogItemConfig,
		contextPanel: {
			base: (app, file) =>
				linkedNames(app, file, "type").includes("Listen")
					? "Listening Backlog.base"
					: null,
		},
	},
	Book: { group: "Other", contextPanel: { base: "Books.base" }, creation: { directory: "References/" } },
	Channel: {
		group: "Screen",
		includeInPicker: false,
		contextPanel: { base: "Channels.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategory(app, "Channel").filter(
					(file) =>
						!isFileType(
							app,
							file,
							"Podcast",
							"YouTube Channel",
							"Radio Station",
							"Streaming Platform",
							"TV Channel",
						),
				);
				return {
					options: buildCategoryNoteSelector(app, "Channel", files, context.currentFile),
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	Podcasts: {
		group: "Podcasts",
		standalone: true,
		pickerLabel: "Podcasts",
		contextPanel: { base: "Channels.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Channel", "Podcast");
				return {
					options: {
						...buildCategoryNoteSelector(app, "Podcasts", files, context.currentFile),
						getCover: (file: TFile) => {
							const cover = app.metadataCache.getFileCache(file)?.frontmatter?.cover;
							return typeof cover === "string" && cover.trim() ? cover.trim() : null;
						},
					},
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"YouTube Channels": {
		group: "Screen",
		standalone: true,
		pickerLabel: "YouTube Channels",
		contextPanel: { base: "Channels.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Channel", "YouTube Channel");
				return {
					options: {
						...buildCategoryNoteSelector(app, "YouTube Channels", files, context.currentFile),
						getCover: (file: TFile) => {
							const cover = app.metadataCache.getFileCache(file)?.frontmatter?.cover;
							return typeof cover === "string" && cover.trim() ? cover.trim() : null;
						},
					},
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"Radio Stations": {
		group: "Music",
		standalone: true,
		pickerLabel: "Radio Stations",
		contextPanel: { base: "Channels.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Channel", "Radio Station");
				return {
					options: {
						...buildCategoryNoteSelector(app, "Radio Stations", files, context.currentFile),
						getCover: (file: TFile) => {
							const cover = app.metadataCache.getFileCache(file)?.frontmatter?.cover;
							return typeof cover === "string" && cover.trim() ? cover.trim() : null;
						},
					},
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"Streaming Platforms": {
		group: "Screen",
		standalone: true,
		pickerLabel: "Streaming Platforms",
		contextPanel: { base: "Channels.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Channel", "Streaming Platform");
				return {
					options: buildCategoryNoteSelector(app, "Streaming Platforms", files, context.currentFile),
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"TV Channels": {
		group: "Screen",
		standalone: true,
		pickerLabel: "TV Channels",
		contextPanel: { base: "Channels.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Channel", "TV Channel");
				return {
					options: buildCategoryNoteSelector(app, "TV Channels", files, context.currentFile),
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	Clipping: {
		contextPanel: {
			base: (app, file) =>
				isFileType(app, file, "Video") ? "Videos.base" : "Clippings.base",
		},
	},
	Drink: { group: "Health & Fitness", contextPanel: { base: "Drinks.base" }, creation: { directory: "References/" } },
	Event: {
		display: eventConfig,
		contextPanel: {
			base: (app, file) =>
				linkedNames(app, file, "type").includes("Run")
					? "Runs.base"
					: "Events.base",
		},
		creation: { directory: "References/" },
	},
	Runs: {
		group: "Health & Fitness",
		standalone: true,
		pickerLabel: "Runs",
		display: runConfig,
		contextPanel: { base: "Runs.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Event", "Run");
				return {
					options: buildCategoryNoteSelector(
						app,
						"Runs",
						files,
						context.currentFile,
					),
					describe: (file: TFile) => ({
						file,
						label: file.basename,
					}),
				};
			},
		},
		creation: {
			kind: "bespoke",
			labelFromCreatedNote: true,
			label: () => "+ Add Run…",
			meta: "Create a new run note",
			create: async (app, _query, options) =>
				(await import("src/commands/add-run")).addRun(app, {
					open: options.open ?? false,
				}),
		},
	},
	"Exercise Routine": { group: "Health & Fitness", contextPanel: { base: "Exercise Routines.base" } },
	Exercise: { group: "Health & Fitness", contextPanel: { base: "Exercises.base" } },
	"Food (Category)": { group: "Health & Fitness", contextPanel: { base: "Food.base" } },
	Genre: { group: "Music", contextPanel: { base: "Genres.base" }, creation: { directory: "References/" } },
	Goal: { group: "Self Improvement", contextPanel: { base: "Goals.base" } },
	Habit: { group: "Self Improvement", contextPanel: { base: "Habits.base" } },
	Identity: { group: "Self Improvement", contextPanel: { base: "Identities.base" } },
	Label: { group: "Music", contextPanel: { base: "Labels.base" }, creation: { directory: "References/" } },
	Law: { contextPanel: { base: "Laws.base" }, creation: { directory: "References/" } },
	List: { contextPanel: { base: "Lists.base" } },
	"Monthly Note": { group: "Periodic Notes", contextPanel: { base: "Monthly Notes.base" } },
	Musing: { contextPanel: { base: "Musings.base" } },
	Place: { contextPanel: { base: "Places.base" }, creation: { directory: "References/" } },
	Problem: { contextPanel: { base: "Problems.base" } },
	"Productivity Tactic": { group: "Self Improvement", contextPanel: { base: "Productivity Tactics.base" } },
	"Run Type": { group: "Health & Fitness", contextPanel: { base: "Run Types.base" } },
	"Running Plan": { group: "Health & Fitness", contextPanel: { base: "Running Plans.base" } },
	Show: {
		group: "Screen",
		includeInPicker: false,
		contextPanel: { base: "Shows.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategory(app, "Show").filter(
					(file) =>
						!isFileType(
							app,
							file,
							"Podcast Episode",
							"TV Show",
							"Radio Show",
						),
				);
				return {
					options: buildCategoryNoteSelector(app, "Show", files, context.currentFile),
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"TV Shows": {
		group: "Screen",
		standalone: true,
		pickerLabel: "TV Shows",
		contextPanel: { base: "Shows.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Show", "TV Show");
				return {
					options: {
						...buildCategoryNoteSelector(app, "TV Shows", files, context.currentFile),
						getSearchText: (file: TFile) => {
							const fm = app.metadataCache.getFileCache(file)?.frontmatter;
							const channel =
								(typeof fm?.channel === "string" && fm?.channel) ||
								(Array.isArray(fm?.channel) ? (fm?.channel as string[]).join(" ") : "");
							return `${file.basename} ${channel}`.trim();
						},
						getCover: (file: TFile) => {
							const cover = app.metadataCache.getFileCache(file)?.frontmatter?.cover;
							return typeof cover === "string" && cover.trim() ? cover.trim() : null;
						},
						groupings: [
							{
								id: "channel",
								label: "By Channel",
								toggleKey: "c",
								buildGroups: (files) => {
									const buckets = new Map<string, TFile[]>();
									for (const file of files) {
										const channel =
											getFirstWikilinkValue(app, file, "channel") ??
											"Unknown Channel";
										if (!buckets.has(channel)) buckets.set(channel, []);
										buckets.get(channel)!.push(file);
									}
									return [...buckets.entries()]
										.sort(([a], [b]) => a.localeCompare(b))
										.map(([channel, bucket]) => ({
											header: channel,
											items: bucket.sort((x, y) =>
												x.basename.localeCompare(y.basename),
											),
										}));
								},
							},
						],
						initialGroupingId: "channel",
					},
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"Radio Shows": {
		group: "Music",
		standalone: true,
		pickerLabel: "Radio Shows",
		contextPanel: { base: "Shows.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Show", "Radio Show");
				return {
					options: {
						...buildCategoryNoteSelector(app, "Radio Shows", files, context.currentFile),
						getSearchText: (file: TFile) => {
							const fm = app.metadataCache.getFileCache(file)?.frontmatter;
							const channel =
								(typeof fm?.channel === "string" && fm?.channel) ||
								(Array.isArray(fm?.channel) ? (fm?.channel as string[]).join(" ") : "");
							const hosts =
								(typeof fm?.hosts === "string" && fm?.hosts) ||
								(Array.isArray(fm?.hosts) ? (fm?.hosts as string[]).join(" ") : "");
							return `${file.basename} ${channel} ${hosts}`.trim();
						},
						groupings: [
							{
								id: "channel",
								label: "By Radio Station",
								toggleKey: "r",
								buildGroups: (files) => {
									const buckets = new Map<string, TFile[]>();
									for (const file of files) {
										const channel =
											getFirstWikilinkValue(app, file, "channel") ??
											"Unknown Radio Station";
										if (!buckets.has(channel)) buckets.set(channel, []);
										buckets.get(channel)!.push(file);
									}
									return [...buckets.entries()]
										.sort(([a], [b]) => a.localeCompare(b))
										.map(([channel, bucket]) => ({
											header: channel,
											items: bucket.sort((x, y) =>
												x.basename.localeCompare(y.basename),
											),
										}));
								},
							},
						],
						initialGroupingId: "channel",
					},
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: { kind: "none" },
	},
	"Podcast Episodes": {
		group: "Podcasts",
		standalone: true,
		pickerLabel: "Podcast Episodes",
		contextPanel: { base: "Shows.base" },
		selector: {
			buildOptions: (app, context) => {
				const files = getFilesWithCategoryAndType(app, "Show", "Podcast Episode");
				return {
					options: {
						...buildCategoryNoteSelector(app, "Podcast Episodes", files, context.currentFile),
						getSearchText: (file: TFile) => {
							const fm = app.metadataCache.getFileCache(file)?.frontmatter;
							const channel =
								(typeof fm?.channel === "string" && fm?.channel) ||
								(Array.isArray(fm?.channel) ? (fm?.channel as string[]).join(" ") : "");
							return `${file.basename} ${channel}`.trim();
						},
						getCover: (file: TFile) => {
							const cover = app.metadataCache.getFileCache(file)?.frontmatter?.cover;
							return typeof cover === "string" && cover.trim() ? cover.trim() : null;
						},
					},
					describe: (file: TFile) => ({ file, label: getNoteTitle(app, file) }),
				};
			},
		},
		creation: {
			kind: "bespoke",
			labelFromCreatedNote: true,
			label: (query) =>
				query
					? `+ Search Apple Podcasts for “${query}”…`
					: "+ Search Apple Podcasts for a podcast episode…",
			meta: "Search Apple Podcasts, then create the matching Podcast Episode note",
			create: async (app, query, options) =>
				(await import("src/commands/create-apple-podcast-episode-note")).createPodcastEpisodeNote(app, {
					open: options.open ?? false,
					replaceSelection: false,
					query,
				}),
		},
	},
	Slogan: { contextPanel: { base: "Slogans.base" } },
	"Sports Team": { contextPanel: { base: "Sports Teams.base" }, creation: { directory: "References/" } },
	Trait: { group: "Self Improvement", contextPanel: { base: "Traits.base" } },
	"Web Site": { contextPanel: { base: "Web Sites.base" }, creation: { directory: "References/" } },
	"Weekly Review": { group: "Periodic Notes", contextPanel: { base: "Weekly Reviews.base" } },
	Wisdom: {
		display: wisdomConfig,
		contextPanel: { base: "Wisdom.base" },
	},
	Year: { group: "Periodic Notes", contextPanel: { base: "Years.base" } },
};
