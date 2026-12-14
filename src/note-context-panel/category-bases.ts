import { App, TFile } from "obsidian";

import {
	getFirstLinkedNote,
	getFrontmatterArray,
	getLinkedNoteItems,
	resolveCategoryBase,
	stripWikilink,
} from "../categories/frontmatter";
import {
	getCategoryDefinition,
	getDefinedCategories,
} from "../categories/registry";
import type {
	BaseSelector,
	BreadcrumbCrumb,
	BreadcrumbCrumbItem,
	CategoryBreadcrumbConfig,
} from "../categories/types";

export type {
	BaseSelector,
	BreadcrumbCrumb,
	BreadcrumbCrumbItem,
	CategoryBreadcrumbConfig,
} from "../categories/types";

/**
 * Compatibility views over the canonical category definitions. New behaviour
 * should be declared in `src/categories/definitions.ts`, not here.
 */
export const CATEGORY_BASES: Record<string, BaseSelector> = {};
export const CATEGORY_BREADCRUMBS: Record<string, CategoryBreadcrumbConfig> = {};

for (const category of getDefinedCategories()) {
	const config = getCategoryDefinition(category).contextPanel;
	if (config?.base) CATEGORY_BASES[category] = config.base;
	if (config?.breadcrumbs) CATEGORY_BREADCRUMBS[category] = config.breadcrumbs;
}

export function getCategoryBreadcrumbConfig(
	app: App,
	file: TFile,
): CategoryBreadcrumbConfig | null {
	for (const raw of getFrontmatterArray(app, file, "categories")) {
		const config = getCategoryDefinition(
			stripWikilink(raw),
		).contextPanel?.breadcrumbs;
		if (config) return config;
	}
	return null;
}

function getOwnCategoryBaseFile(app: App, file: TFile): TFile | null {
	for (const raw of getFrontmatterArray(app, file, "categories")) {
		const selector = getCategoryDefinition(stripWikilink(raw)).contextPanel?.base;
		if (!selector) continue;
		const base = resolveCategoryBase(app, file, selector);
		if (base) return base;
	}
	return null;
}

export function getCategoryBaseFile(
	app: App,
	file: TFile,
	visited: Set<string> = new Set(),
): TFile | null {
	if (visited.has(file.path)) return null;
	visited.add(file.path);

	const own = getOwnCategoryBaseFile(app, file);
	if (own) return own;

	const baseVia = getCategoryBreadcrumbConfig(app, file)?.baseVia;
	if (!baseVia) return null;
	const parent = getFirstLinkedNote(app, file, baseVia);
	return parent ? getCategoryBaseFile(app, parent, visited) : null;
}

function normalizeAncestor(raw: CategoryBreadcrumbConfig["ancestors"][number]): {
	property: string;
	all: boolean;
	separator: string;
} {
	if (typeof raw === "string") {
		return { property: raw, all: false, separator: ", " };
	}
	return {
		property: raw.property,
		all: raw.all ?? false,
		separator: raw.separator ?? ", ",
	};
}

function crumbItemKey(item: BreadcrumbCrumbItem): string {
	return item.kind === "file"
		? `file:${item.file.path}`
		: `missing:${item.label.toLowerCase()}`;
}

export function getCategoryBreadcrumbCrumbs(
	app: App,
	file: TFile,
): BreadcrumbCrumb[] {
	const crumbs: BreadcrumbCrumb[] = [];

	const base = getCategoryBaseFile(app, file);
	if (base) crumbs.push({ items: [{ kind: "file", file: base }] });

	const config = getCategoryBreadcrumbConfig(app, file);
	if (!config) return crumbs;

	const seen = new Set(crumbs.flatMap((crumb) => crumb.items.map(crumbItemKey)));
	for (const raw of config.ancestors) {
		const { property, all, separator } = normalizeAncestor(raw);
		const items = getLinkedNoteItems(app, file, property);
		const selected = all ? items : items.slice(0, 1);
		const newItems = selected.filter((item) => !seen.has(crumbItemKey(item)));
		if (newItems.length === 0) continue;
		crumbs.push({ items: newItems, separator });
		for (const item of newItems) seen.add(crumbItemKey(item));
	}
	return crumbs;
}
