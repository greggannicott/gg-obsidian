import { App, TFile, parseFrontMatterStringArray } from "obsidian";

/**
 * A single item in a breadcrumb crumb. Missing links are kept so the user can
 * see the intended relationship even when the target note doesn't exist.
 */
export type BreadcrumbCrumbItem =
	| { kind: "file"; file: TFile }
	| { kind: "missing"; label: string };

/**
 * A single crumb in a breadcrumb chain. A crumb may contain several items
 * (e.g. all of a song's artists), rendered inline with `separator`.
 */
export interface BreadcrumbCrumb {
	items: BreadcrumbCrumbItem[];
	separator?: string;
}

type BaseSelector = string | ((app: App, file: TFile) => string | null);

function stripWikilink(value: string): string {
	return value
		.replace(/^\[\[|\]\]$/g, "")
		.split("|")[0]
		.trim();
}

function getFrontmatterArray(app: App, file: TFile, key: string): string[] {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const values = parseFrontMatterStringArray(frontmatter, key);
	return Array.isArray(values) ? values : [];
}

function getFrontmatterFlag(app: App, file: TFile, key: string): boolean {
	const value = app.metadataCache.getFileCache(file)?.frontmatter?.[key];
	if (typeof value === "boolean") return value;
	if (typeof value === "string") return value.trim().toLowerCase() === "true";
	return false;
}

function linkedNames(app: App, file: TFile, key: string): string[] {
	return getFrontmatterArray(app, file, key).map(stripWikilink);
}

function resolveBase(app: App, baseName: string, sourcePath: string): TFile | null {
	const candidate = app.metadataCache.getFirstLinkpathDest(baseName, sourcePath);
	if (candidate?.extension === "base") return candidate;
	return (
		app.vault.getFiles().find(
			(f) =>
				f.extension === "base" &&
				f.basename === baseName.replace(/\.base$/i, ""),
		) ?? null
	);
}

export const CATEGORY_BASES: Record<string, BaseSelector> = {
	App: "Apps.base",
	Artist: "Artists.base",
	Award: "Awards.base",
	"Backlog Item": (app, file) =>
		linkedNames(app, file, "type").includes("Listen")
			? "Listening Backlog.base"
			: null,
	Book: "Books.base",
	Channel: "Channels.base",
	Clipping: "Clippings.base",
	Company: "Companies.base",
	Consumption: (app, file) => {
		const types = linkedNames(app, file, "type");
		if (types.includes("Listen")) return "Listens.base";
		if (types.includes("Viewing")) return "Viewings.base";
		return null;
	},
	Drink: "Drinks.base",
	"Epic (Category)": "Epics.base",
	Event: (app, file) =>
		linkedNames(app, file, "type").includes("Run") ? "Runs.base" : "Events.base",
	"Exercise Routine": "Exercise Routines.base",
	Exercise: "Exercises.base",
	Experiment: "Experiments.base",
	"Food (Category)": "Food.base",
	Genre: "Genres.base",
	Goal: "Goals.base",
	Habit: "Habits.base",
	Identity: "Identities.base",
	Journal: "Journals.base",
	Label: "Labels.base",
	Law: "Laws.base",
	List: "Lists.base",
	Meeting: "Meetings.base",
	"Monthly Note": "Monthly Notes.base",
	Movie: "Movies.base",
	"Music Release": (app, file) =>
		getFrontmatterFlag(app, file, "to-buy")
			? "Music to Buy.base"
			: "Music Releases.base",
	Musing: "Musings.base",
	Person: "People.base",
	Place: "Places.base",
	Problem: "Problems.base",
	"Productivity Tactic": "Productivity Tactics.base",
	Project: "Projects.base",
	Quote: "Quotes.base",
	"Run Type": "Run Types.base",
	"Running Plan": "Running Plans.base",
	Show: "Shows.base",
	Slogan: "Slogans.base",
	Song: "Songs.base",
	"Sports Team": "Sports Teams.base",
	Trait: "Traits.base",
	"Web Site": "Web Sites.base",
	"Weekly Review": "Weekly Reviews.base",
	Wisdom: "Wisdom.base",
	Year: "Years.base",
};

// --- Category breadcrumbs ---

type BreadcrumbAncestorInput =
	| string
	| { property: string; all?: boolean; separator?: string };

export interface CategoryBreadcrumbConfig {
	/** Ancestor properties, outermost first, rendered after the base crumb. */
	ancestors: BreadcrumbAncestorInput[];
	/** Property whose linked note supplies the base when this category has none. */
	baseVia?: string;
}

export const CATEGORY_BREADCRUMBS: Record<string, CategoryBreadcrumbConfig> = {
	Task: { baseVia: "parents", ancestors: ["parents"] },
	"Project Note": { baseVia: "parents", ancestors: ["parents"] },
	Song: { ancestors: [{ property: "artists", all: true }, "release"] },
	"Music Release": { ancestors: [{ property: "artists", all: true }] },
};

export function getCategoryBreadcrumbConfig(
	app: App,
	file: TFile,
): CategoryBreadcrumbConfig | null {
	for (const raw of getFrontmatterArray(app, file, "categories")) {
		const config = CATEGORY_BREADCRUMBS[stripWikilink(raw)];
		if (config) return config;
	}
	return null;
}

function getOwnCategoryBaseFile(app: App, file: TFile): TFile | null {
	for (const raw of getFrontmatterArray(app, file, "categories")) {
		const selector = CATEGORY_BASES[stripWikilink(raw)];
		if (!selector) continue;
		const baseName =
			typeof selector === "string" ? selector : selector(app, file);
		if (!baseName) continue;
		const base = resolveBase(app, baseName, file.path);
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

// Local helper to avoid importing note-link into this module's top-level
// (keeps the dependency direction one-way).
function getFirstLinkedNote(
	app: App,
	file: TFile,
	property: string,
): TFile | null {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const links = parseFrontMatterStringArray(frontmatter, property) ?? [];
	for (const link of links) {
		const name = stripWikilink(link);
		if (!name) continue;
		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) return target;
	}
	return null;
}

function getLinkedNoteItems(
	app: App,
	file: TFile,
	property: string,
): BreadcrumbCrumbItem[] {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const links = parseFrontMatterStringArray(frontmatter, property) ?? [];
	const result: BreadcrumbCrumbItem[] = [];
	const seenFiles = new Set<string>();
	const seenMissing = new Set<string>();
	for (const link of links) {
		const name = stripWikilink(link);
		if (!name) continue;
		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) {
			if (seenFiles.has(target.path)) continue;
			seenFiles.add(target.path);
			result.push({ kind: "file", file: target });
		} else {
			const key = name.toLowerCase();
			if (seenMissing.has(key)) continue;
			seenMissing.add(key);
			result.push({ kind: "missing", label: name });
		}
	}
	return result;
}

function normalizeAncestor(raw: BreadcrumbAncestorInput): {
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