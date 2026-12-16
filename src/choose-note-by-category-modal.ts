import { App, Notice, TFile, moment, parseFrontMatterStringArray } from "obsidian";
import {
	ConductorSelectorModal,
	ConductorSelectorOptions,
} from "./conductor-selector-modal";
import {
	ANY_NOTE_CATEGORY,
	buildCategoryNoteSelector,
	canCreateCategory,
	CATEGORY_GROUPS,
	getCategoryCreateVariants,
	getCategoryGroup,
	getCategoryPickerLabel,
	getCategorySelectorConfig,
	getCreateChoiceLabel,
	getCreateChoiceMeta,
	getStandaloneCategories,
	isCategoryIncludedInPicker,
} from "./category-config";
import type { CategorySelectorContext, SelectedNote } from "./category-config";
import { showTopicSelector } from "./choose-topic-modal";
import { getNotesForTopic, getTopics } from "./topics";
import { getAllCategories, getFilesWithCategory } from "./utilities";
import { createPlainNote } from "./commands/create-note";
import type { Topic } from "./topics";
import type { NoteAssociations } from "./note-associations";

export type { SelectedNote };

// A note that has already been resolved (possibly created by a self-contained
// flow such as topics), so `created` tells the caller to open it after insert.
type ResolvedNoteSelection = { kind: "note"; created?: boolean } & SelectedNote;

// Result of the combined open/create flow. `create` carries the text typed in
// the picker so the caller can seed the relevant creator with it.
export type CategoryNoteSelection =
	| ResolvedNoteSelection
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

// Adapts a category picker by pinning dynamic "create from what I typed" rows
// above it. All of the picker's own rendering, search, grouping and sorting is
// preserved for existing notes.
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
				? getCreateChoiceLabel(category, choice.query, choice.variantId)
				: base.getText(choice, ctx),
		getTitlePrefix: (choice) =>
			isCreateChoice(choice) ? null : (base.getTitlePrefix?.(choice) ?? null),
		getSearchText: (choice) => {
			if (isCreateChoice(choice)) {
				const label = getCreateChoiceLabel(
					category,
					choice.query,
					choice.variantId,
				);
				return `${label} ${choice.query}`;
			}
			return base.getSearchText?.(choice) ?? base.getText(choice);
		},
		getSearchTexts: (choice) => {
			if (isCreateChoice(choice)) {
				return [
					"create",
					"new",
					category,
					getCreateChoiceLabel(category, choice.query, choice.variantId),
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
				? [
						{
							value: getCreateChoiceMeta(category, choice.variantId),
							truncate: false,
						},
					]
				: (base.getMeta?.(choice, ctx) ?? null),
		getTitleRightMeta: (choice, ctx) =>
			isCreateChoice(choice)
				? null
				: (base.getTitleRightMeta?.(choice, ctx) ?? null),
		getBadges: (choice) =>
			isCreateChoice(choice) ? [] : (base.getBadges?.(choice) ?? []),
		sortItems: (a, b) => {
			if (isCreateChoice(a) || isCreateChoice(b)) return 0;
			return base.sortItems?.(a, b) ?? 0;
		},
		groupings: base.groupings?.map((grouping) => ({
			...grouping,
			buildGroups: (choices) =>
				grouping.buildGroups(
					choices.filter((choice): choice is T => !isCreateChoice(choice)),
				),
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

type BrowseChoice =
	| { kind: "any-note" }
	| { kind: "topic" }
	| { kind: "recently-created" }
	| { kind: "recently-modified" }
	| { kind: "recently-opened" };
type CategoryChoice = string | BrowseChoice;

function isBrowseChoice(choice: CategoryChoice): choice is BrowseChoice {
	return typeof choice !== "string";
}

async function pickCategory(
	app: App,
	preselectCategory?: string,
	includeStandalone = false,
): Promise<CategoryChoice | null> {
	const vaultCategories = getAllCategories(app);
	const standalone = includeStandalone ? getStandaloneCategories() : [];
	const categories = [...new Set([...vaultCategories, ...standalone])]
		.filter(isCategoryIncludedInPicker)
		// "Any Note" lives in the Browse section rather than its category group.
		.filter((category) => category !== ANY_NOTE_CATEGORY)
		.sort((a, b) =>
			getCategoryPickerLabel(a).localeCompare(getCategoryPickerLabel(b)),
		);
	if (preselectCategory && categories.includes(preselectCategory)) {
		return preselectCategory;
	}
	const browse: BrowseChoice[] = [];
	if (includeStandalone && standalone.includes(ANY_NOTE_CATEGORY)) {
		browse.push({ kind: "any-note" });
	}
	browse.push({ kind: "recently-created" });
	browse.push({ kind: "recently-modified" });
	browse.push({ kind: "recently-opened" });
	if (getTopics(app).length > 0) {
		browse.push({ kind: "topic" });
	}
	if (categories.length === 0 && browse.length === 0) {
		new Notice("No categories found");
		return null;
	}

	const items: CategoryChoice[] = [...browse, ...categories];
	return ConductorSelectorModal.show<CategoryChoice>(app, {
		items,
		placeholder: "Select a category...",
		emptyText: "No categories found",
		getText: (choice) => {
			if (typeof choice === "string") return getCategoryPickerLabel(choice);
			switch (choice.kind) {
				case "any-note":
					return getCategoryPickerLabel(ANY_NOTE_CATEGORY);
				case "topic":
					return "Topic";
				case "recently-created":
					return "Recently Created";
				case "recently-modified":
					return "Recently Modified";
				case "recently-opened":
					return "Recently Opened";
			}
		},
		getSearchText: (choice) => {
			if (typeof choice === "string") return `${getCategoryPickerLabel(choice)} ${choice}`;
			switch (choice.kind) {
				case "any-note":
					return "any note browse all create plain";
				case "topic":
					return "Topic note by topic";
				case "recently-created":
					return "recently created notes today new";
				case "recently-modified":
					return "recently modified notes today changed edited";
				case "recently-opened":
					return "recently opened notes history recent";
			}
		},
		getSubtext: (choice) => {
			if (typeof choice === "string") return null;
			switch (choice.kind) {
				case "any-note":
					return "Browse or create any note in the vault";
				case "topic":
					return "Browse notes by topic";
				case "recently-created":
					return "Notes created today";
				case "recently-modified":
					return "Notes modified today";
				case "recently-opened":
					return "Notes you opened recently";
			}
		},
		sortItems: (a, b) => {
			if (isBrowseChoice(a) && isBrowseChoice(b)) return 0;
			if (isBrowseChoice(a)) return -1;
			if (isBrowseChoice(b)) return 1;
			return getCategoryPickerLabel(a).localeCompare(getCategoryPickerLabel(b));
		},
		groupings: [
			{
				id: "group",
				label: "Group",
				buildGroups: (choices) => {
					const categoryItems = choices.filter(
						(choice): choice is string => !isBrowseChoice(choice),
					);
					const groups: { header: string; items: CategoryChoice[] }[] =
						CATEGORY_GROUPS.map((header) => ({
							header,
							items: categoryItems.filter(
								(category) => getCategoryGroup(category) === header,
							) as CategoryChoice[],
						}));
					const browseItems = choices.filter(isBrowseChoice);
					if (browseItems.length > 0) {
						groups.unshift({ header: "Browse", items: browseItems });
					}
					return groups;
				},
			},
		],
		initialGroupingId: "group",
	});
}

// Shows a selector and pairs the chosen item with the text it was displayed by,
// so the caller doesn't have to know how that picker renders its items.
async function pickWithLabel(
	app: App,
	options: ConductorSelectorOptions<TFile>,
): Promise<SelectedNote | null> {
	const item = await ConductorSelectorModal.show(app, options);
	return item ? { file: item, label: options.getText(item) } : null;
}

function selectorContext(options: {
	currentFile?: TFile | null;
	associations?: NoteAssociations | null;
}): CategorySelectorContext {
	return {
		currentFile: options.currentFile,
		associations: options.associations,
	};
}

async function addTopicToNote(app: App, file: TFile, topic: Topic): Promise<void> {
	await app.fileManager.processFrontMatter(file, (frontmatter) => {
		const existing = parseFrontMatterStringArray(frontmatter, "topics") ?? [];
		const topics = existing.filter(
			(value): value is string => typeof value === "string" && value.trim() !== "",
		);
		const wanted = `[[${topic.name}]]`;
		const hasTopic = topics.some((link) => {
			const clean = link.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();
			return clean === topic.name;
		});
		if (!hasTopic) topics.push(wanted);
		frontmatter.topics = topics;
	});
}

async function selectNoteByTopic(app: App): Promise<ResolvedNoteSelection | null> {
	const topics = getTopics(app);
	if (topics.length === 0) {
		new Notice("No topics found");
		return null;
	}
	const topic = await showTopicSelector(app, topics);
	if (!topic) return null;

	const notes = getNotesForTopic(app, topic);
	const options: ConductorSelectorOptions<TFile | CreateChoice> = {
		items: notes,
		getLeadingItems: (query) => [{ kind: "create", query }],
		placeholder: `Select a note for topic "${topic.name}"...`,
		emptyText: `No notes found for topic "${topic.name}"`,
		getText: (choice, ctx) =>
			isCreateChoice(choice)
				? choice.query.trim()
					? `+ Create “${choice.query.trim()}” note for ${topic.name}…`
					: `+ Create new note for ${topic.name}…`
				: choice.basename,
		getSearchText: (choice) =>
			isCreateChoice(choice)
				? `create new ${topic.name} ${choice.query}`
				: choice.basename,
		getMeta: (choice) =>
			isCreateChoice(choice)
				? [{ value: `Assign topic [[${topic.name}]]`, truncate: false }]
				: null,
		getRecentItemId: (choice) =>
			isCreateChoice(choice)
				? `create:topic:${topic.path}:${choice.query}`
				: choice.path,
		sortItems: (a, b) => {
			if (isCreateChoice(a) || isCreateChoice(b)) return 0;
			return a.basename.localeCompare(b.basename);
		},
	};

	const choice = await ConductorSelectorModal.show<TFile | CreateChoice>(app, options);
	if (!choice) return null;
	if (isCreateChoice(choice)) {
		const file = await createPlainNote(app, {
			open: false,
			title: choice.query.trim() || undefined,
		});
		if (!file) return null;
		await addTopicToNote(app, file, topic);
		return { kind: "note", file, label: file.basename, created: true };
	}
	return { kind: "note", file: choice, label: choice.basename };
}

// Prompts for a category and then for a note within it. Dedicated pickers are
// declared on the category itself, so both commands use the same selector.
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
	if (isBrowseChoice(category)) {
		switch (category.kind) {
			case "topic":
				return selectNoteByTopic(app);
			case "recently-created":
				return selectRecentNotes(app, "created", { currentFile: options.currentFile });
			case "recently-modified":
				return selectRecentNotes(app, "modified", { currentFile: options.currentFile });
			case "recently-opened":
				return selectRecentlyOpenedNotes(app, { currentFile: options.currentFile });
			case "any-note":
				// "Any Note" is a creation entry offered by the open/create flow only.
				return null;
		}
	}

	const context = selectorContext(options);
	const selector = getCategorySelectorConfig(category);
	if (selector?.selectExisting) {
		return selector.selectExisting(app, context);
	}
	if (selector?.buildOptions && selector.useBuildOptionsForOpenOnly !== false) {
		const built = selector.buildOptions(app, context);
		if (built) {
			const item = await ConductorSelectorModal.show(app, built.options);
			return item ? built.describe(item) : null;
		}
	}

	const files = getFilesWithCategory(app, category);
	if (files.length === 0) {
		new Notice(`No notes found for category "${category}"`);
		return null;
	}
	return pickWithLabel(
		app,
		buildCategoryNoteSelector(app, category, files, options.currentFile),
	);
}

// Same category picker as `selectNoteByCategory`, but each category's existing
// selector is adapted with a leading create-from-typed-value row.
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
	if (isBrowseChoice(category)) {
		switch (category.kind) {
			case "topic":
				return selectNoteByTopic(app);
			case "any-note":
				return selectAnyNote(app, options);
			case "recently-created":
				return selectRecentNotes(app, "created", options);
			case "recently-modified":
				return selectRecentNotes(app, "modified", options);
			case "recently-opened":
				return selectRecentlyOpenedNotes(app, options);
		}
	}
	return selectNotesInCategory(app, category, options);
}

function getRecentNotes(
	app: App,
	mode: "created" | "modified",
	currentFile?: TFile | null,
): TFile[] {
	const today = moment().format("YYYY-MM-DD");
	return app.vault
		.getMarkdownFiles()
		.filter((file) => {
			if (file.path.startsWith("_templates/")) return false;
			if (file.path.startsWith("_inbox/")) return false;
			if (currentFile && file.path === currentFile.path) return false;
			const ts = mode === "created" ? file.stat.ctime : file.stat.mtime;
			return moment(ts).format("YYYY-MM-DD") === today;
		})
		.sort((a, b) => {
			const ta = mode === "created" ? a.stat.ctime : a.stat.mtime;
			const tb = mode === "created" ? b.stat.ctime : b.stat.mtime;
			return tb - ta || a.basename.localeCompare(b.basename);
		});
}

async function selectRecentNotes(
	app: App,
	mode: "created" | "modified",
	options: {
		currentFile?: TFile | null;
		associations?: NoteAssociations | null;
	},
): Promise<ResolvedNoteSelection | null> {
	const files = getRecentNotes(app, mode, options.currentFile);
	const label = mode === "created" ? "created" : "modified";
	if (files.length === 0) {
		new Notice(`No notes ${label} today`);
		return null;
	}
	const getTime = (file: TFile): string =>
		moment(mode === "created" ? file.stat.ctime : file.stat.mtime).format("HH:mm");
	const selected = await ConductorSelectorModal.show(app, {
		items: files,
		placeholder: `Select a note ${label} today...`,
		emptyText: `No notes ${label} today`,
		getText: (file) => file.basename,
		getTitlePrefix: getTime,
		getSearchText: (file) => `${getTime(file)} ${file.basename}`,
		sortItems: (a, b) => {
			const ta = mode === "created" ? a.stat.ctime : a.stat.mtime;
			const tb = mode === "created" ? b.stat.ctime : b.stat.mtime;
			return tb - ta || a.basename.localeCompare(b.basename);
		},
	});
	if (!selected) return null;
	return { kind: "note", file: selected, label: selected.basename };
}

function getRecentlyOpenedNotes(
	app: App,
	currentFile?: TFile | null,
): TFile[] {
	const seen = new Set<string>();
	const files: TFile[] = [];
	for (const path of app.workspace.getLastOpenFiles()) {
		if (!path || path.startsWith("_templates/")) continue;
		if (currentFile && path === currentFile.path) continue;
		if (seen.has(path)) continue;
		const file = app.vault.getFileByPath(path);
		if (!file) continue;
		seen.add(path);
		files.push(file);
	}
	return files;
}

async function selectRecentlyOpenedNotes(
	app: App,
	options: {
		currentFile?: TFile | null;
		associations?: NoteAssociations | null;
	},
): Promise<ResolvedNoteSelection | null> {
	const files = getRecentlyOpenedNotes(app, options.currentFile);
	if (files.length === 0) {
		new Notice("No recently opened notes found");
		return null;
	}
	const selected = await ConductorSelectorModal.show(app, {
		items: files,
		placeholder: "Select a recently opened note...",
		emptyText: "No recently opened notes found",
		getText: (file) => file.basename,
		getSubtext: (file) => file.path !== `${file.basename}.md` ? file.path : null,
		getSearchText: (file) => `${file.basename} ${file.path}`,
	});
	if (!selected) return null;
	return { kind: "note", file: selected, label: selected.basename };
}

// "Any Note" is the catch-all browse entry: every markdown note in the vault,
// with the same create-from-typed-value row the category flows provide.
async function selectAnyNote(
	app: App,
	options: {
		currentFile?: TFile | null;
		associations?: NoteAssociations | null;
	},
): Promise<CategoryNoteSelection | null> {
	const files = app.vault
		.getMarkdownFiles()
		.filter((file) => !file.path.startsWith("_templates/"));
	const base = buildCategoryNoteSelector(
		app,
		ANY_NOTE_CATEGORY,
		files,
		options.currentFile,
	);
	return selectWithCreateRow(app, base, ANY_NOTE_CATEGORY, (file: TFile) => ({
		file,
		label: base.getText(file),
	}));
}

async function selectNotesInCategory(
	app: App,
	category: string,
	options: {
		currentFile?: TFile | null;
		preselectCategory?: string;
		associations?: NoteAssociations | null;
	},
): Promise<CategoryNoteSelection | null> {
	const context = selectorContext(options);
	const built = getCategorySelectorConfig(category)?.buildOptions?.(
		app,
		context,
	);
	const base: ConductorSelectorOptions<any> = built
		? built.options
		: buildCategoryNoteSelector(
				app,
				category,
				getFilesWithCategory(app, category),
				options.currentFile,
			);
	const describe: (item: any) => SelectedNote | null = built
		? built.describe
		: (file: TFile) => ({ file, label: base.getText(file) });

	return canCreateCategory(category)
		? selectWithCreateRow(app, base, category, describe)
		: selectExistingWithOptions(app, base, describe);
}
