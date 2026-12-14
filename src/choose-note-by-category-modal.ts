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
	getCategorySelectorConfig,
	getCreateChoiceLabel,
	getCreateChoiceMeta,
	getStandaloneCategories,
	isCategoryIncludedInPicker,
} from "./category-config";
import type { CategorySelectorContext, SelectedNote } from "./category-config";
import { getAllCategories, getFilesWithCategory } from "./utilities";
import type { NoteAssociations } from "./note-associations";

export type { SelectedNote };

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
				? [{ value: getCreateChoiceMeta(category, choice.variantId) }]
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
						items: items.filter(
							(category) => getCategoryGroup(category) === header,
						),
					})),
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
