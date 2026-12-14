import { App, Notice, TFile } from "obsidian";

import {
	getCategoryCreateDirectory,
	getCategoryCreateVariants,
	getCategoryDefinition,
	getCategoryTemplateName,
} from "./registry";
import type { CategoryCreateOptions } from "./types";

function normalizeDirectory(directory: string): string {
	return directory.replace(/^\/+|\/+$/g, "");
}

async function ensureFolder(app: App, directory: string): Promise<void> {
	const normalized = normalizeDirectory(directory);
	if (!normalized) return;
	const parts = normalized.split("/");
	let current = "";
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

function buildNotePath(directory: string, name: string): string {
	const normalized = normalizeDirectory(directory);
	return normalized ? `${normalized}/${name}` : name;
}

function getUniqueTemplateNotePath(
	app: App,
	directory: string,
	name: string,
): string {
	let path = buildNotePath(directory, `${name}.md`);
	let counter = 2;
	while (app.vault.getFileByPath(path)) {
		path = buildNotePath(directory, `${name} ${counter}.md`);
		counter += 1;
	}
	return path;
}

function addCategoryToFrontmatter(
	app: App,
	file: TFile,
	category: string,
	title: string,
): Promise<void> {
	return app.fileManager.processFrontMatter(file, (frontmatter) => {
		const existing: unknown = frontmatter.categories;
		const categories: string[] = Array.isArray(existing)
			? existing.filter(
					(value): value is string =>
						typeof value === "string" && value.trim() !== "",
				)
			: [];
		const wanted = `[[${category}]]`;
		if (!categories.includes(wanted)) categories.push(wanted);
		frontmatter.categories = categories;
		if (!frontmatter.title && title) frontmatter.title = title;
	});
}

async function createFromCategoryTemplate(
	app: App,
	category: string,
	title: string,
	directory: string,
): Promise<TFile | null> {
	const { createFileFromTemplate, sanitizeFileName } = await import(
		"src/utilities"
	);
	await ensureFolder(app, directory);
	const file = await createFileFromTemplate(
		app,
		getUniqueTemplateNotePath(
			app,
			directory,
			sanitizeFileName(title) || category,
		),
		getCategoryTemplateName(category),
	);
	if (!file) return null;
	await addCategoryToFrontmatter(app, file, category, title);
	return file;
}

async function createGenericCategoryNote(
	app: App,
	category: string,
	title: string,
	directory: string,
): Promise<TFile | null> {
	const { sanitizeFileName } = await import("src/utilities");
	const name = sanitizeFileName(title) || category;
	await ensureFolder(app, directory);
	const path = getUniqueTemplateNotePath(app, directory, name);
	const escapedCategory = category.replace(/"/g, '\\"');
	const content = `---\ncategories:\n  - "[[${escapedCategory}]]"\ntitle: ${JSON.stringify(title)}\n---\n`;
	const file = await app.vault.create(path, content);
	await addCategoryToFrontmatter(app, file, category, title);
	return file;
}

async function promptForTemplateTitle(
	app: App,
	category: string,
): Promise<string | null> {
	const { TextInputModal } = await import("src/text-input-modal");
	const result = await TextInputModal.show(app, {
		title: `Title for new ${category} note`,
		placeholder: `Enter a title...`,
	});
	if (result.cancelled) return null;
	const title = result.value.trim();
	if (!title) {
		new Notice("A title is required");
		return null;
	}
	return title;
}

/**
 * Creates a note of `category` from the typed value. A selected variant or the
 * default bespoke/Spotify creator runs first; all other categories use a
 * same-named template when one exists, then a plain note.
 */
export async function createNoteForCategory(
	app: App,
	category: string,
	query: string,
	options: CategoryCreateOptions = {},
): Promise<TFile | null> {
	const trimmed = query.trim();
	const definition = getCategoryDefinition(category);
	if (definition.creation.kind === "none") {
		new Notice(`Notes of category "${category}" cannot be created manually.`);
		return null;
	}

	const variant = getCategoryCreateVariants(category).find(
		(item) => item.id === options.variantId,
	);
	if (variant) return variant.create(app, trimmed, options);
	if (definition.creation.create) {
		return definition.creation.create(app, trimmed, options);
	}

	let title = trimmed;
	if (!title) {
		const prompted = await promptForTemplateTitle(app, category);
		if (!prompted) return null;
		title = prompted;
	}

	const directory = getCategoryCreateDirectory(category);
	const templateExists = app.vault.getFileByPath(
		`_templates/${getCategoryTemplateName(category)}.md`,
	);
	if (templateExists || definition.creation.kind === "template") {
		const file = await createFromCategoryTemplate(app, category, title, directory);
		if (file) return file;
		new Notice(`Could not create ${category} note from template.`);
	}
	return createGenericCategoryNote(app, category, title, directory);
}
