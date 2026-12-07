import { App, TFile, parseFrontMatterStringArray } from "obsidian";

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

const EXCEPTION_CATEGORIES = new Set(["Project Note", "Task"]);

export function getCategoryBaseFile(
	app: App,
	file: TFile,
	visited: Set<string> = new Set(),
): TFile | null {
	if (visited.has(file.path)) return null;
	visited.add(file.path);

	const categories = getFrontmatterArray(app, file, "categories");
	for (const raw of categories) {
		const category = stripWikilink(raw);
		if (!category) continue;

		// Exception categories have no collection base of their own; resolve
		// through their parent note instead, so a preceding base crumb can be
		// derived automatically for any current or future exception.
		if (EXCEPTION_CATEGORIES.has(category)) {
			const parent = getFirstLinkedNoteFromCategories(app, file, "parents");
			if (parent) {
				const base = getCategoryBaseFile(app, parent, visited);
				if (base) return base;
			}
			return null;
		}

		const selector = CATEGORY_BASES[category];
		if (!selector) continue;
		const baseName =
			typeof selector === "string" ? selector : selector(app, file);
		if (!baseName) continue;
		const base = resolveBase(app, baseName, file.path);
		if (base) return base;
	}
	return null;
}

// Local helper to avoid importing note-link into this module's top-level
// (keeps the dependency direction one-way).
function getFirstLinkedNoteFromCategories(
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