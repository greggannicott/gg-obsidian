import { App, TFile, parseFrontMatterStringArray } from "obsidian";

import {
	createFileFromTemplate,
	sanitizeFileName,
	vaultFileExists,
} from "./utilities";

export type Topic = {
	name: string;
	path: string;
	file: TFile;
};

export function getTopics(app: App): Topic[] {
	return app.vault
		.getMarkdownFiles()
		.filter((file) => isTopicFile(app, file))
		.map((file) => ({
			name: file.basename,
			path: file.path,
			file,
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export function getNotesForTopic(app: App, topic: Topic): TFile[] {
	return app.vault
		.getMarkdownFiles()
		.filter((file) => {
			if (file.path.startsWith("_templates/")) return false;
			const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
			const topics = parseFrontMatterStringArray(frontmatter, "topics");
			if (!topics || topics.length === 0) return false;
			return topics.some((link) =>
				linkResolvesToFile(app, link, file.path, topic.path),
			);
		})
		.sort((a, b) => a.basename.localeCompare(b.basename));
}

export function getTopicNamesForNote(app: App, file: TFile): string[] {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const topics = parseFrontMatterStringArray(frontmatter, "topics");
	if (!topics || topics.length === 0) return [];
	return topics
		.map((link) => link.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim())
		.filter((name) => name.length > 0);
}

/** Resolve a note's `topics` frontmatter links to Topic notes. */
export function getTopicsForNote(
	app: App,
	file: TFile,
	allTopics: Topic[] = getTopics(app),
): Topic[] {
	const byPath = new Map(allTopics.map((topic) => [topic.path, topic]));
	const byName = new Map(
		allTopics.map((topic) => [topic.name.toLowerCase(), topic]),
	);

	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const links = parseFrontMatterStringArray(frontmatter, "topics");
	if (!links || links.length === 0) return [];

	const result: Topic[] = [];
	const seenPaths = new Set<string>();
	for (const rawLink of links) {
		const link = rawLink
			.replace(/^\[\[|\]\]$/g, "")
			.split("|")[0]
			.trim();
		if (!link) continue;

		const resolved = app.metadataCache.getFirstLinkpathDest(link, file.path);
		const topic =
			(resolved ? byPath.get(resolved.path) : undefined) ??
			byName.get(link.toLowerCase());
		if (!topic || seenPaths.has(topic.path)) continue;

		seenPaths.add(topic.path);
		result.push(topic);
	}
	return result;
}

export async function setTopicsForNote(
	app: App,
	file: TFile,
	topics: Topic[],
): Promise<void> {
	const links: string[] = [];
	const seenPaths = new Set<string>();
	for (const topic of topics) {
		if (!topic.name || seenPaths.has(topic.path)) continue;
		seenPaths.add(topic.path);
		links.push(`[[${topic.name}]]`);
	}
	await app.fileManager.processFrontMatter(file, (frontmatter) => {
		frontmatter.topics = links;
	});
}

function getUniqueTopicName(app: App, name: string): string {
	if (!vaultFileExists(app, `${name}.md`)) return name;
	let postfix = 0;
	while (true) {
		postfix++;
		const candidate = `${name} - ${postfix}`;
		if (!vaultFileExists(app, `${candidate}.md`)) return candidate;
	}
}

export async function createTopicFromQuery(
	app: App,
	query: string,
): Promise<Topic | null> {
	const sanitized = sanitizeFileName(query);
	if (!sanitized) return null;

	const name = getUniqueTopicName(app, sanitized);
	const file = await createFileFromTemplate(app, `${name}.md`, "Topic");
	if (!file) return null;
	return { name: file.basename, path: file.path, file };
}

function isTopicFile(app: App, file: TFile): boolean {
	if (file.path.startsWith("_templates/")) return false;
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const tags = parseFrontMatterStringArray(frontmatter, "tags");
	// Tags may be written with a leading "#" (e.g. `- "#topic"`), which
	// Obsidian preserves in the frontmatter, so compare without it.
	return tags?.some((tag) => tag.replace(/^#/, "") === "topic") ?? false;
}

function linkResolvesToFile(
	app: App,
	link: string,
	sourcePath: string,
	targetPath: string,
): boolean {
	const cleanPath = link.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();
	if (!cleanPath) return false;
	const dest = app.metadataCache.getFirstLinkpathDest(cleanPath, sourcePath);
	return dest?.path === targetPath;
}
