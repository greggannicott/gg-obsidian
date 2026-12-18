import { CATEGORY_DEFINITIONS, DEFAULT_DISPLAY_CONFIG } from "./definitions";
import type {
	CategoryBreadcrumbConfig,
	CategoryContextPanelConfig,
	CategoryCreateVariant,
	CategoryDefinition,
	CategoryGroup,
	CategorySelectorConfig,
	EffectiveCategoryDefinition,
} from "./types";
import {
	CATEGORY_GROUPS,
	DEFAULT_CATEGORY_DIRECTORY,
	DEFAULT_CATEGORY_GROUP,
} from "./types";

export * from "./types";

/** The raw canonical map. Use this when iterating defined categories. */
export function getCategoryDefinitionMap(): Record<string, CategoryDefinition> {
	return CATEGORY_DEFINITIONS;
}

export function getDefinedCategories(): string[] {
	return Object.keys(CATEGORY_DEFINITIONS);
}

// Category names are also the frontmatter values, so the picker shows a
// friendlier plural label instead. The "(Category)" qualifier used to
// disambiguate a few names is dropped since the context makes it redundant.
const PICKER_LABEL_IRREGULARS: Record<string, string> = {
	person: "People",
	wisdom: "Wisdom",
};

function pluralizePickerLabel(category: string): string {
	const base = category.replace(/\s*\(Category\)\s*$/i, "").trim();
	const irregular = PICKER_LABEL_IRREGULARS[base.toLowerCase()];
	if (irregular) return irregular;
	if (/(?:s|x|z|ch|sh)$/i.test(base)) return `${base}es`;
	if (/[^aeiou]y$/i.test(base)) return `${base.slice(0, -1)}ies`;
	return `${base}s`;
}

/** Label used for a category in the open/create picker. */
export function getCategoryPickerLabel(category: string): string {
	return getCategoryDefinition(category).pickerLabel;
}

/** Returns the effective definition, including defaults for unknown categories. */
export function getCategoryDefinition(
	category: string,
): EffectiveCategoryDefinition {
	const raw = CATEGORY_DEFINITIONS[category] ?? {};
	return {
		name: category,
		group: raw.group ?? DEFAULT_CATEGORY_GROUP,
		includeInPicker: raw.includeInPicker ?? true,
		standalone: raw.standalone ?? false,
		pickerLabel: raw.pickerLabel ?? pluralizePickerLabel(category),
		display: raw.display ?? DEFAULT_DISPLAY_CONFIG,
		selector: raw.selector ?? null,
		creation: {
			kind: raw.creation?.kind,
			create: raw.creation?.create,
			variants: raw.creation?.variants ?? [],
			label: raw.creation?.label,
			meta: raw.creation?.meta,
			template: raw.creation?.template,
			directory: raw.creation?.directory ?? DEFAULT_CATEGORY_DIRECTORY,
			labelFromCreatedNote: raw.creation?.labelFromCreatedNote,
		},
		contextPanel: raw.contextPanel ?? null,
		actions: raw.actions ?? [],
	};
}

export function getCategoryGroup(category: string): CategoryGroup {
	return getCategoryDefinition(category).group;
}

export function isCategoryIncludedInPicker(category: string): boolean {
	return getCategoryDefinition(category).includeInPicker;
}

export function getStandaloneCategories(): string[] {
	return getDefinedCategories().filter(
		(category) => CATEGORY_DEFINITIONS[category].standalone,
	);
}

export function canCreateCategory(category: string): boolean {
	return getCategoryDefinition(category).creation.kind !== "none";
}

export function getCategoryCreateDirectory(category: string): string {
	return getCategoryDefinition(category).creation.directory;
}

export function getCategoryCreateVariants(
	category: string,
): CategoryCreateVariant[] {
	return getCategoryDefinition(category).creation.variants;
}

export function getCategorySelectorConfig(
	category: string,
): CategorySelectorConfig | null {
	return getCategoryDefinition(category).selector;
}

export function getCategoryContextPanelConfig(
	category: string,
): CategoryContextPanelConfig | null {
	return getCategoryDefinition(category).contextPanel;
}

export function getCategoryBreadcrumbConfigForCategory(
	category: string,
): CategoryBreadcrumbConfig | undefined {
	return getCategoryContextPanelConfig(category)?.breadcrumbs;
}

export function getCategoryActions(category: string) {
	return getCategoryDefinition(category).actions;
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

	const label = getCategoryDefinition(category).creation.label;
	if (label) return label(query);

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
	return (
		getCategoryDefinition(category).creation.meta ??
		`Create a new ${category} note`
	);
}

export function getCategoryTemplateName(category: string): string {
	return (
		getCategoryDefinition(category).creation.template ?? category
	);
}
