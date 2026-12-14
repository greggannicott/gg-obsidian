import { App, TFile, parseFrontMatterStringArray } from "obsidian";
import type { BaseSelector, BreadcrumbCrumbItem } from "./types";

export function stripWikilink(value: string): string {
	return value
		.replace(/^\[\[|\]\]$/g, "")
		.split("|")[0]
		.trim();
}

export function getFrontmatterArray(
	app: App,
	file: TFile,
	key: string,
): string[] {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const values = parseFrontMatterStringArray(frontmatter, key);
	return Array.isArray(values) ? values : [];
}

export function getFrontmatterString(
	app: App,
	file: TFile,
	key: string,
): string | undefined {
	const value = app.metadataCache.getFileCache(file)?.frontmatter?.[key];
	return typeof value === "string" ? value : undefined;
}

export function getFrontmatterFlag(
	app: App,
	file: TFile,
	key: string,
): boolean {
	const value = app.metadataCache.getFileCache(file)?.frontmatter?.[key];
	if (typeof value === "boolean") return value;
	if (typeof value === "string") return value.trim().toLowerCase() === "true";
	return false;
}

export function getFirstWikilinkValue(
	app: App,
	file: TFile,
	key: string,
): string | null {
	for (const link of getFrontmatterArray(app, file, key)) {
		const stripped = stripWikilink(link);
		if (stripped) return stripped;
	}
	return null;
}

/** A person's type, taken from the first `type` wikilink. */
export function getPersonType(app: App, file: TFile): string | null {
	return getFirstWikilinkValue(app, file, "type");
}

export function linkedNames(app: App, file: TFile, key: string): string[] {
	return getFrontmatterArray(app, file, key).map(stripWikilink);
}

export function resolveBase(
	app: App,
	baseName: string,
	sourcePath: string,
): TFile | null {
	const candidate = app.metadataCache.getFirstLinkpathDest(baseName, sourcePath);
	if (candidate?.extension === "base") return candidate;
	return (
		app.vault.getFiles().find(
			(file) =>
				file.extension === "base" &&
				file.basename === baseName.replace(/\.base$/i, ""),
		) ?? null
	);
}

export function getFirstLinkedNote(
	app: App,
	file: TFile,
	property: string,
): TFile | null {
	for (const link of getFrontmatterArray(app, file, property)) {
		const name = stripWikilink(link);
		if (!name) continue;
		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) return target;
	}
	return null;
}

export function getLinkedNoteItems(
	app: App,
	file: TFile,
	property: string,
): BreadcrumbCrumbItem[] {
	const result: BreadcrumbCrumbItem[] = [];
	const seenFiles = new Set<string>();
	const seenMissing = new Set<string>();

	for (const link of getFrontmatterArray(app, file, property)) {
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

export function resolveCategoryBase(
	app: App,
	file: TFile,
	selector: BaseSelector,
): TFile | null {
	const baseName =
		typeof selector === "string" ? selector : selector(app, file);
	return baseName ? resolveBase(app, baseName, file.path) : null;
}
