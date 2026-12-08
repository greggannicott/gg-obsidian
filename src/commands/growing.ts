import { App, Notice, TFile } from "obsidian";
import { getRateableRelease, getReleaseSummary } from "src/music-release";

export function isGrowing(app: App, file: TFile): boolean {
	const target = getRateableRelease(app, file);
	if (!target) return false;
	return (
		app.metadataCache.getFileCache(target)?.frontmatter?.growing === true
	);
}

export const toggleGrowing = async (
	app: App,
	targetFile?: TFile,
): Promise<void> => {
	const file = targetFile ?? app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No note is open");
		return;
	}
	const target = getRateableRelease(app, file);
	if (!target) {
		new Notice("Not a music release");
		return;
	}

	const next = !isGrowing(app, file);
	const summary = getReleaseSummary(app, target);
	await app.fileManager.processFrontMatter(target, (fm) => {
		fm.growing = next;
	});
	new Notice(`Set 'Grower' to ${next ? "true" : "false"} for ${summary}`);
};

export const setGrowingToTrue = async (
	app: App,
	targetFile?: TFile,
): Promise<void> => {
	const file = targetFile ?? app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No note is open");
		return;
	}
	const target = getRateableRelease(app, file);
	if (!target) {
		new Notice("Not a music release");
		return;
	}

	const summary = getReleaseSummary(app, target);
	await app.fileManager.processFrontMatter(target, (fm) => {
		fm.growing = true;
	});
	new Notice(`Set 'Grower' to true for ${summary}`);
};

export const setGrowingToFalse = async (
	app: App,
	targetFile?: TFile,
): Promise<void> => {
	const file = targetFile ?? app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No note is open");
		return;
	}
	const target = getRateableRelease(app, file);
	if (!target) {
		new Notice("Not a music release");
		return;
	}

	const summary = getReleaseSummary(app, target);
	await app.fileManager.processFrontMatter(target, (fm) => {
		fm.growing = false;
	});
	new Notice(`Set 'Grower' to false for ${summary}`);
};