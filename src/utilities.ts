import { App, Notice, TFile, parseFrontMatterStringArray, moment } from "obsidian";
import type { ConductorSelectorGrouping } from "src/conductor-selector-modal";
import {
	TaskStatus,
	TaskPriority,
	PRIORITY_EMOJI,
	STATUS_EMOJI,
	SIZE_EMOJI,
	SIZE_LABELS,
} from "./tasks";
import { ProjectStatus } from "./projects";
import {
	substituteTemplateBody,
	TemplateVars,
} from "./template-vars";

export const enum Category {
	Unknown,
	Project,
	Task,
}

export async function createFileFromTemplate(
	app: App,
	newFilePath: string,
	templateName: string,
	substitutions?: TemplateVars,
): Promise<TFile | null> {
	const templatesFolder = "_templates";
	const template = app.vault.getFileByPath(
		`${templatesFolder}/${templateName}.md`,
	);
	if (template) {
		const content = await app.vault.read(template);
		await app.vault.create(
			newFilePath,
			substitutions ? substituteTemplateBody(content, substitutions) : content,
		);
		return app.vault.getFileByPath(newFilePath);
	} else {
		console.error(
			`Unable to create file template. Unknown template [${templateName}]`,
		);
		return null;
	}
}

export function vaultFileExists(app: App, path: string): boolean {
	const file = app.vault.getFileByPath(path);
	if (file) {
		return true;
	}
	const normalizedPath = path.toLowerCase();
	return app.vault
		.getFiles()
		.some((f) => f.path.toLowerCase() === normalizedPath);
}

export function sanitizeFileName(name: string): string {
	// Newlines and tabs collapse to single spaces, since a multi-line editor
	// selection can otherwise carry them straight into the filename.
	return name
		.replace(/[:\\/*?"<>|]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

// Copies text to the clipboard, reporting the outcome in a notice.
export async function copyToClipboard(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		new Notice(`Copied "${text}" to clipboard`);
	} catch {
		new Notice("Failed to copy to clipboard");
	}
}

export async function readClipboardText(): Promise<string> {
	try {
		return await navigator.clipboard.readText();
	} catch {
		return "";
	}
}

export function getFilesFromProjectsFolderWithCategory(app: App, category: string): TFile[] {
	const files = app.vault.getMarkdownFiles();
	const filesInProjectFolder = files.filter(
		(f) =>
			f.path.startsWith("Projects/Personal") ||
			f.path.startsWith("Projects/Work"),
	);
	return filesInProjectFolder.filter((f) => {
		const frontmatter = app.metadataCache.getFileCache(f)?.frontmatter;
		const categories = parseFrontMatterStringArray(frontmatter, "categories");
		return categories?.includes(`[[${category}]]`) ?? false;
	});
}

export function getInboxFiles(app: App): TFile[] {
	return app.vault.getMarkdownFiles().filter((file) => {
		if (file.path.startsWith("_templates/")) return false;
		if (fileHasTag(app, file, "inbox")) return true;
		const cache = app.metadataCache.getFileCache(file);
		return (cache?.tags ?? []).some((t) => t.tag === "#inbox");
	});
}

// The calendar day ("YYYY-MM-DD") an inbox note belongs to, used for grouping.
export function getInboxNoteDay(app: App, file: TFile): string {
	const nameMatch = file.basename.match(/^(\d{4}-\d{2}-\d{2})/);
	if (nameMatch) return nameMatch[1];

	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const created =
		frontmatter?.created ?? frontmatter?.date ?? frontmatter?.["date-created"];
	if (typeof created === "string" && created.trim()) {
		const parsed = moment(created.trim(), ["YYYY-MM-DD", "YYYY-MM-DDTHH:mm:ss", "YYYY-MM-DD HH:mm"], true);
		if (parsed.isValid()) return parsed.format("YYYY-MM-DD");
	}

	return moment(file.stat.ctime).format("YYYY-MM-DD");
}

export function formatInboxDateHeader(day: string): string {
	const parsed = moment(day, "YYYY-MM-DD");
	return parsed.isValid()
		? `${parsed.format("YYYY-MM-DD")} (${parsed.format("dddd")})`
		: day;
}

export function getInboxDateGrouping(
	app: App,
): ConductorSelectorGrouping<TFile> {
	return {
		id: "date",
		label: "Group by Date",
		buildGroups: (files) => {
			const buckets = new Map<string, TFile[]>();
			for (const file of files) {
				const day = getInboxNoteDay(app, file);
				if (!buckets.has(day)) buckets.set(day, []);
				buckets.get(day)!.push(file);
			}
			// Newest first.
			return [...buckets.entries()]
				.sort(([a], [b]) => b.localeCompare(a))
				.map(([day, items]) => ({
					header: formatInboxDateHeader(day),
					items: items.sort((a, b) => a.basename.localeCompare(b.basename)),
				}));
		},
	};
}

export function getFilesWithCategory(app: App, category: string): TFile[] {
	return app.vault.getMarkdownFiles().filter((f) => {
		if (f.path.startsWith("_templates/")) return false;
		const frontmatter = app.metadataCache.getFileCache(f)?.frontmatter;
		const categories = parseFrontMatterStringArray(frontmatter, "categories");
		return categories?.includes(`[[${category}]]`) ?? false;
	});
}

export function getFilesWithCategoryAndType(
	app: App,
	category: string,
	type: string,
): TFile[] {
	return app.vault.getMarkdownFiles().filter((f) => {
		if (f.path.startsWith("_templates/")) return false;
		const frontmatter = app.metadataCache.getFileCache(f)?.frontmatter;
		const categories = parseFrontMatterStringArray(frontmatter, "categories");
		const types = parseFrontMatterStringArray(frontmatter, "type");
		return (
			(categories?.includes(`[[${category}]]`) ?? false) &&
			(types?.includes(`[[${type}]]`) ?? false)
		);
	});
}

export function getAllCategories(app: App): string[] {
	const categories = new Set<string>();
	for (const file of app.vault.getMarkdownFiles()) {
		if (file.path.startsWith("_templates/")) continue;
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		const cats = parseFrontMatterStringArray(frontmatter, "categories");
		if (cats) {
			for (const cat of cats) {
				const stripped = cat.replace(/^\[\[|\]\]$/g, "").trim();
				// Ignore nil-ish placeholder values (e.g. "<nil>" written by
				// data imports) so they never surface as categories.
				if (
					!stripped ||
					stripped === "<nil>" ||
					stripped === "null" ||
					stripped === "nil" ||
					stripped === "~"
				) {
					continue;
				}
				categories.add(stripped);
			}
		}
	}
	return [...categories].sort();
}

// Display name for a note: its `title` frontmatter when set, else the basename.
// Titles are the safe display form — a basename carries the uniqueness escaping
// the vault needs (e.g. the note "ACDC" for the artist "AC/DC").
export function getNoteTitle(app: App, file: TFile): string {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const title = frontmatter?.title;
	return typeof title === "string" && title.trim()
		? title.trim()
		: file.basename;
}

// Target name/path from a frontmatter wikilink: strips the wrappers, display
// text and heading anchor so the value can be resolved as a linkpath.
export function getLinkTarget(link: string): string {
	return link
		.replace(/^\[\[|\]\]$/g, "")
		.split("|")[0]
		.split("#")[0]
		.trim();
}

// Bare names from a frontmatter array field holding wikilinks or plain strings.
// Wikilink wrappers (e.g. "[[The Velvet Underground]]") and display-text
// suffixes (e.g. "[[X|Y]]" yields "X") are stripped, so either form resolves to
// a name that can be looked up as a linkpath.
export function getLinkedNames(
	app: App,
	file: TFile,
	field: string,
): string[] {
	const value = app.metadataCache.getFileCache(file)?.frontmatter?.[field];
	if (!Array.isArray(value)) return [];
	return value
		.map((name) =>
			String(name)
				.replace(/^\[\[|\]\]$/g, "")
				.split("|")[0]
				.trim(),
		)
		.filter(Boolean);
}

// The same names as display titles: each is resolved to its note and rendered
// title-first, so a note's `title` is preferred over its basename. A name that
// doesn't resolve to a note falls back to the text as written.
export function getLinkedNamesAsTitles(
	app: App,
	file: TFile,
	field: string,
): string[] {
	return getLinkedNames(app, file, field).map((name) => {
		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		return target ? getNoteTitle(app, target) : name;
	});
}

export function getPeople(app: App): TFile[] {
	return getFilesWithCategory(app, "Person");
}

export function getCategory(app: App, file: TFile): Category {
	const categories: string[] = app.metadataCache.getCache(file.path)
		?.frontmatter?.categories;

	if (categories?.includes("[[Project]]")) {
		return Category.Project;
	} else if (categories?.includes("[[Task]]")) {
		return Category.Task;
	} else {
		return Category.Unknown;
	}
}

/**
 * Helper function to process tags in frontmatter.
 * Ensures tags property exists and is an array.
 * @param app - The Obsidian App instance
 * @param file - The TFile to modify
 * @param processCallback - Callback function that modifies the tags array
 */
async function processTagsInFrontmatter(
	app: App,
	file: TFile,
	processCallback: (tags: string[]) => void,
): Promise<void> {
	await app.fileManager.processFrontMatter(file, (frontmatter) => {
		// Initialize tags array if it doesn't exist
		if (!frontmatter.tags) {
			frontmatter.tags = [];
		}

		// Ensure tags is an array
		if (!Array.isArray(frontmatter.tags)) {
			frontmatter.tags = [frontmatter.tags];
		}

		// Execute the specific tag operation
		processCallback(frontmatter.tags);
	});
}

/**
 * Toggles a tag in the file's frontmatter.
 * If the tag exists, it will be removed. If it doesn't exist, it will be added.
 * Creates frontmatter if it doesn't exist.
 * @param app - The Obsidian App instance
 * @param file - The TFile to modify
 * @param tagName - Tag name without the # symbol (e.g., "inbox")
 */
export async function toggleTag(
	app: App,
	file: TFile,
	tagName: string,
): Promise<void> {
	await processTagsInFrontmatter(app, file, (tags) => {
		const tagIndex = tags.indexOf(tagName);
		if (tagIndex !== -1) {
			tags.splice(tagIndex, 1);
		} else {
			tags.push(tagName);
		}
	});
}

/**
 * Adds a tag to the file's frontmatter.
 * If the tag already exists, no action is taken.
 * Creates frontmatter if it doesn't exist.
 * @param app - The Obsidian App instance
 * @param file - The TFile to modify
 * @param tagName - Tag name without the # symbol (e.g., "inbox")
 */
export async function addTag(
	app: App,
	file: TFile,
	tagName: string,
): Promise<void> {
	await processTagsInFrontmatter(app, file, (tags) => {
		if (!tags.includes(tagName)) {
			tags.push(tagName);
		}
	});
}

/**
 * Removes a tag from the file's frontmatter.
 * If the tag doesn't exist, no action is taken.
 * Creates frontmatter if it doesn't exist.
 * @param app - The Obsidian App instance
 * @param file - The TFile to modify
 * @param tagName - Tag name without the # symbol (e.g., "inbox")
 */
export async function removeTag(
	app: App,
	file: TFile,
	tagName: string,
): Promise<void> {
	await processTagsInFrontmatter(app, file, (tags) => {
		const tagIndex = tags.indexOf(tagName);
		if (tagIndex !== -1) {
			tags.splice(tagIndex, 1);
		}
	});
}

// Enum values look like "01 - To Do" / "01 - High"; the label is what follows.
const valueLabel = (value: string): string => value.replace(/^\d+ - /, "");

export function getPriorityDisplay(priority: TaskPriority): string {
	const emoji = PRIORITY_EMOJI[priority];
	return emoji ? `${emoji} - ${valueLabel(priority)}` : priority;
}

export function getStatusDisplay(status: TaskStatus | ProjectStatus): string {
	const emoji = STATUS_EMOJI[status];
	return emoji ? `${emoji} - ${valueLabel(status)}` : status;
}

export function getSizeDisplay(size: number): string {
	const emoji = SIZE_EMOJI[size];
	const label = SIZE_LABELS[size];
	if (emoji && label) return `${emoji} ${size} - ${label}`;
	return String(size);
}

// True when the file's frontmatter type field contains any of the given names.
export function isFileType(
	app: App,
	file: TFile,
	...typeNames: string[]
): boolean {
	const types = parseFrontMatterStringArray(
		app.metadataCache.getFileCache(file)?.frontmatter,
		"type",
	);
	const wanted = new Set(typeNames.map((name) => `[[${name}]]`));
	return types?.some((type) => wanted.has(type)) ?? false;
}

export function isActiveFileProject(app: App): boolean {
	const activeFile = app.workspace.activeEditor?.file;
	if (!activeFile) return false;
	const metadata = app.metadataCache.getFileCache(activeFile);
	const categories = metadata?.frontmatter?.categories;
	return (
		categories &&
		Array.isArray(categories) &&
		categories.includes("[[Project]]")
	);
}

export function isActiveFileTask(app: App): boolean {
	const activeFile = app.workspace.activeEditor?.file;
	if (!activeFile) return false;
	const metadata = app.metadataCache.getFileCache(activeFile);
	const categories = metadata?.frontmatter?.categories;
	return (
		categories &&
		Array.isArray(categories) &&
		categories.includes("[[Task]]")
	);
}

// True when the file's frontmatter categories contain any of the given names.
export function isFileCategory(
	app: App,
	file: TFile,
	...categoryNames: string[]
): boolean {
	const categories = parseFrontMatterStringArray(
		app.metadataCache.getFileCache(file)?.frontmatter,
		"categories",
	);
	const wanted = new Set(categoryNames.map((name) => `[[${name}]]`));
	return categories?.some((category) => wanted.has(category)) ?? false;
}

export function isActiveFileCategory(
	app: App,
	...categoryNames: string[]
): boolean {
	const activeFile = app.workspace.activeEditor?.file;
	return Boolean(activeFile && isFileCategory(app, activeFile, ...categoryNames));
}

// True when the file's frontmatter tags contain the given tag name.
export function fileHasTag(app: App, file: TFile, tagName: string): boolean {
	const tags = parseFrontMatterStringArray(
		app.metadataCache.getFileCache(file)?.frontmatter,
		"tags",
	);
	// Tags may be written with a leading "#" (e.g. `- "#topic"`), which
	// Obsidian preserves in the frontmatter, so compare without it.
	return tags?.some((tag) => tag.replace(/^#/, "") === tagName) ?? false;
}

export function hasActiveFileTag(app: App, tagName: string): boolean {
	const activeFile = app.workspace.activeEditor?.file;
	return Boolean(activeFile && fileHasTag(app, activeFile, tagName));
}
