import { App, Notice, TFile } from "obsidian";
import {
	ConductorSelectorModal,
	ConductorSelectorOptions,
} from "./conductor-selector-modal";
import {
	buildCategoryNoteSelector,
	canCreateCategory,
	CATEGORY_GROUPS,
	getCategoryCreateVariants,
	getCategoryGroup,
	getCreateChoiceLabel,
	getCreateChoiceMeta,
	getStandaloneCategories,
	isCategoryIncludedInPicker,
} from "./category-config";
import { artistPickerOptions } from "./choose-artist-modal";
import { moviePickerOptions } from "./choose-movie-modal";
import { musicReleasePickerOptions } from "./choose-music-release-modal";
import { projectSelectorOptions } from "./choose-project-modal";
import {
	experimentSelectorOptionsSingle,
	showExperimentSelectorSingle,
} from "./choose-experiment-modal";
import {
	epicSelectorOptions,
	EpicChoice,
	showEpicSelectorSingle,
} from "./choose-epic-modal";
import {
	projectNoteSelectorOptions,
	showProjectNoteSelector,
} from "./choose-project-note-modal";
import { getEpics } from "./epics";
import { getProjects } from "./projects";
import { NoteAssociations } from "./note-associations";
import { getAllCategories, getFilesWithCategory, getNoteTitle } from "./utilities";

// A note chosen from a category, paired with the text its picker displayed it
// by - a release's title, a project's jira-prefixed name, or a journal note's
// title. Callers that build a link reuse the label rather than re-deriving it.
export type SelectedNote = {
	file: TFile;
	label: string;
};

// Result of the combined open/create flow. `create` carries the text typed in
// the picker so the caller can seed the relevant creator with it.
export type CategoryNoteSelection =
	| ({ kind: "note" } & SelectedNote)
	| { kind: "create"; category: string; query: string; variantId?: string };

type CreateChoice = { kind: "create"; query: string; variantId?: string };

function isCreateChoice<T>(choice: T | CreateChoice): choice is CreateChoice {
	return (
		typeof choice === "object" &&
		choice !== null &&
		(choice as CreateChoice).kind === "create"
	);
}

function buildCreateChoices(category: string, query: string): CreateChoice[] {
	return [
		{ kind: "create", query },
		...getCategoryCreateVariants(category).map((variant) => ({
			kind: "create" as const,
			query,
			variantId: variant.id,
		})),
	];
}

function createChoiceText(choice: CreateChoice, category: string): string {
	return getCreateChoiceLabel(category, choice.query, choice.variantId);
}

// Adapts one of the existing category pickers by pinning a dynamic "create
// from what I typed" row above it. All of the picker's own rendering, search,
// grouping and sorting is preserved for existing notes.
function withCreateRow<T>(
	base: ConductorSelectorOptions<T>,
	category: string,
	describe: (item: T) => SelectedNote | null,
): {
	options: ConductorSelectorOptions<T | CreateChoice>;
	resolve: (choice: T | CreateChoice) => CategoryNoteSelection | null;
} {
	const options: ConductorSelectorOptions<T | CreateChoice> = {
		...base,
		leadingItems: undefined,
		getLeadingItems: (query) => buildCreateChoices(category, query),
		getText: (choice, ctx) =>
			isCreateChoice(choice)
				? createChoiceText(choice, category)
				: base.getText(choice, ctx),
		getTitlePrefix: (choice) =>
			isCreateChoice(choice) ? null : (base.getTitlePrefix?.(choice) ?? null),
		getSearchText: (choice) => {
			if (isCreateChoice(choice)) {
				return `${createChoiceText(choice, category)} ${choice.query}`;
			}
			return base.getSearchText?.(choice) ?? base.getText(choice);
		},
		getSearchTexts: (choice) => {
			if (isCreateChoice(choice)) {
				return [
					"create",
					"new",
					category,
					createChoiceText(choice, category),
					getCreateChoiceMeta(category, choice.variantId),
					choice.query,
				];
			}
			if (base.getSearchTexts) return base.getSearchTexts(choice);
			return [base.getSearchText?.(choice) ?? base.getText(choice)];
		},
		getSubtext: (choice) =>
			isCreateChoice(choice) ? null : (base.getSubtext?.(choice) ?? null),
		getDetails: (choice) =>
			isCreateChoice(choice) ? null : (base.getDetails?.(choice) ?? null),
		getCover: (choice) =>
			isCreateChoice(choice) ? null : (base.getCover?.(choice) ?? null),
		getMeta: (choice, ctx) =>
			isCreateChoice(choice)
				? [{ value: getCreateChoiceMeta(category, choice.variantId) }]
				: (base.getMeta?.(choice, ctx) ?? null),
		getTitleRightMeta: (choice, ctx) =>
			isCreateChoice(choice) ? null : (base.getTitleRightMeta?.(choice, ctx) ?? null),
		getBadges: (choice) =>
			isCreateChoice(choice) ? [] : (base.getBadges?.(choice) ?? []),
		sortItems: (a, b) => {
			if (isCreateChoice(a) || isCreateChoice(b)) return 0;
			return base.sortItems?.(a, b) ?? 0;
		},
		groupings: base.groupings?.map((grouping) => ({
			...grouping,
			buildGroups: (choices) =>
				grouping.buildGroups(choices.filter((choice): choice is T => !isCreateChoice(choice))),
		})),
		getRecentItemId: (choice) =>
			isCreateChoice(choice)
				? `create:${category}:${choice.variantId ?? "default"}:${choice.query}`
				: base.getRecentItemId?.(choice) ?? String(choice),
		onSelect: base.onSelect
			? (choice) => {
					if (!isCreateChoice(choice)) base.onSelect?.(choice);
				}
			: undefined,
		onSelectAsync: base.onSelectAsync
			? async (choice) =>
					isCreateChoice(choice) ? true : base.onSelectAsync!(choice)
			: undefined,
	};

	return {
		options,
		resolve: (choice) => {
			if (isCreateChoice(choice)) {
				return {
					kind: "create",
					category,
					query: choice.query.trim(),
					variantId: choice.variantId,
				};
			}
			const selected = describe(choice);
			return selected ? { kind: "note", ...selected } : null;
		},
	};
}

async function selectWithCreateRow<T>(
	app: App,
	base: ConductorSelectorOptions<T>,
	category: string,
	describe: (item: T) => SelectedNote | null,
): Promise<CategoryNoteSelection | null> {
	const adapter = withCreateRow(base, category, describe);
	const choice = await ConductorSelectorModal.show<T | CreateChoice>(
		app,
		adapter.options,
	);
	if (!choice) return null;
	return adapter.resolve(choice);
}

async function selectExistingWithOptions<T>(
	app: App,
	base: ConductorSelectorOptions<T>,
	describe: (item: T) => SelectedNote | null,
): Promise<CategoryNoteSelection | null> {
	const item = await ConductorSelectorModal.show<T>(app, base);
	if (!item) return null;
	const selected = describe(item);
	return selected ? { kind: "note", ...selected } : null;
}

// Categories explicitly opted out of creation use their existing picker
// unchanged; everything else gets the adapted create-from-query row.
async function selectForCategory<T>(
	app: App,
	base: ConductorSelectorOptions<T>,
	category: string,
	describe: (item: T) => SelectedNote | null,
): Promise<CategoryNoteSelection | null> {
	return canCreateCategory(category)
		? selectWithCreateRow(app, base, category, describe)
		: selectExistingWithOptions(app, base, describe);
}

async function pickCategory(
	app: App,
	preselectCategory?: string,
	includeStandalone = false,
): Promise<string | null> {
	const vaultCategories = getAllCategories(app);
	const standalone = includeStandalone ? getStandaloneCategories() : [];
	const categories = [...new Set([...vaultCategories, ...standalone])]
		.filter(isCategoryIncludedInPicker)
		.sort((a, b) => a.localeCompare(b));
	if (categories.length === 0) {
		new Notice("No categories found");
		return null;
	}
	if (preselectCategory && categories.includes(preselectCategory)) {
		return preselectCategory;
	}
	return ConductorSelectorModal.show(app, {
		items: categories,
		placeholder: "Select a category...",
		emptyText: "No categories found",
		getText: (cat) => cat,
		sortItems: (a, b) => a.localeCompare(b),
		groupings: [
			{
				id: "group",
				label: "Group",
				buildGroups: (items) =>
					CATEGORY_GROUPS.map((header) => ({
						header,
						items: items.filter((category) => getCategoryGroup(category) === header),
					})),
			},
		],
		initialGroupingId: "group",
	});
}

// Shows a selector and pairs the chosen item with the text it was displayed by,
// so the caller doesn't have to know how that picker renders its items.
async function pickWithLabel<T>(
	app: App,
	options: ConductorSelectorOptions<T>,
): Promise<{ item: T; label: string } | null> {
	const item = await ConductorSelectorModal.show(app, options);
	if (!item) return null;
	return { item, label: options.getText(item) };
}

// Prompts for a category and then for a note within it, using the same picker
// for that category whichever command asked for it. Categories with a
// dedicated picker (Music Release, Movie, Artist, Project) get its full
// treatment - cover art, extra search fields, groupings - so they're as
// searchable as they are when opened directly. Every other category falls back
// to a plain note selector built from the category's notes.
//
// `currentFile` is excluded from the fallback list, so a note isn't offered a
// link to itself. The dedicated pickers list their whole category.
export async function selectNoteByCategory(
	app: App,
	options: {
		currentFile?: TFile | null;
		preselectCategory?: string;
		associations?: NoteAssociations | null;
	} = {},
): Promise<SelectedNote | null> {
	const category = await pickCategory(app, options.preselectCategory);
	if (!category) return null;

	switch (category) {
		case "Music Release": {
			const picked = await pickWithLabel(
				app,
				musicReleasePickerOptions(app, { ownedOnly: false } as any),
			);
			return picked && { file: picked.item, label: picked.label };
		}
		case "Movie": {
			const picked = await pickWithLabel(app, moviePickerOptions(app));
			return picked && { file: picked.item, label: picked.label };
		}
		case "Artist": {
			const picked = await pickWithLabel(app, artistPickerOptions(app));
			return picked && { file: picked.item, label: picked.label };
		}
		case "Project": {
			const picked = await pickWithLabel(
				app,
				projectSelectorOptions(app, getProjects(app)),
			);
			return picked && { file: picked.item.file, label: picked.label };
		}
		case "Project Note": {
			const projectNote = await showProjectNoteSelector(app, {
				includeCreate: false,
				associations: options.associations,
			});
			if (!projectNote || projectNote.kind !== "note") return null;
			return {
				file: projectNote.file,
				label: getNoteTitle(app, projectNote.file),
			};
		}
	case "Experiment": {
			const experiment = await showExperimentSelectorSingle(app);
			if (!experiment) return null;
			return { file: experiment.file, label: experiment.name };
		}
		case "Epic (Category)": {
			const epic = await showEpicSelectorSingle(app);
			if (!epic) return null;
			return { file: epic.file, label: epic.name };
		}
	}

	const files = getFilesWithCategory(app, category);
	if (files.length === 0) {
		new Notice(`No notes found for category "${category}"`);
		return null;
	}

	const picked = await pickWithLabel(
		app,
		buildCategoryNoteSelector(app, category, files, options.currentFile),
	);
	return picked && { file: picked.item, label: picked.label };
}

// Same category picker as `selectNoteByCategory`, but each category's existing
// selector is adapted with a leading create-from-typed-value row. Used by the
// combined Open/Create Note command.
export async function selectNoteOrCreateByCategory(
	app: App,
	options: {
		currentFile?: TFile | null;
		preselectCategory?: string;
		associations?: NoteAssociations | null;
	} = {},
): Promise<CategoryNoteSelection | null> {
	const category = await pickCategory(app, options.preselectCategory, true);
	if (!category) return null;

	switch (category) {
		case "Music Release": {
			const base = musicReleasePickerOptions(app, { ownedOnly: false } as any);
			return selectForCategory(app, base, category, (file) => ({
				file,
				label: base.getText(file),
			}));
		}
		case "Movie": {
			const base = moviePickerOptions(app);
			return selectForCategory(app, base, category, (file) => ({
				file,
				label: base.getText(file),
			}));
		}
		case "Artist": {
			const base = artistPickerOptions(app);
			return selectForCategory(app, base, category, (file) => ({
				file,
				label: base.getText(file),
			}));
		}
		case "Project": {
			const base = projectSelectorOptions(app, getProjects(app));
			return selectForCategory(app, base, category, (project) => ({
				file: project.file,
				label: base.getText(project),
			}));
		}
		case "Project Note": {
			const base = projectNoteSelectorOptions(app, {
				includeCreate: false,
				associations: options.associations,
			});
			return selectForCategory(app, base, category, (choice) => {
				if (choice.kind !== "note") return null;
				return { file: choice.file, label: base.getText(choice) };
			});
		}
		case "Experiment": {
			const base = experimentSelectorOptionsSingle(app);
			return selectForCategory(app, base, category, (experiment) => ({
				file: experiment.file,
				label: experiment.name,
			}));
		}
		case "Epic":
		case "Epic (Category)": {
			const base = epicSelectorOptions(getEpics(app));
			const epicsOnly: ConductorSelectorOptions<EpicChoice> = {
				...base,
				items: base.items.filter(
					(choice): choice is NonNullable<EpicChoice> => choice !== null,
				),
				groupings: base.groupings?.map((grouping) => ({
					...grouping,
					buildGroups: (choices: EpicChoice[]) =>
						grouping.buildGroups(
							choices.filter(
								(choice): choice is NonNullable<EpicChoice> => choice !== null,
							),
						),
				})),
			};
			return selectForCategory(app, epicsOnly, category, (epic) =>
				epic ? { file: epic.file, label: epic.name } : null,
			);
		}
		default: {
			const base = buildCategoryNoteSelector(
				app,
				category,
				getFilesWithCategory(app, category),
				options.currentFile,
			);
			return selectForCategory(app, base, category, (file) => ({
				file,
				label: base.getText(file),
			}));
		}
	}
}