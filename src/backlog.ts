import { App, TFile, moment } from "obsidian";
import { getFilesWithCategory, isFileType } from "./utilities";
import { getLinkedReleaseName } from "./music-release";

export const BACKLOG_ITEM_CATEGORY = "Backlog Item";

export enum BacklogItemStatus {
	ToListen = "01 - To Listen",
	Listened = "02 - Listened",
	Skipped = "03 - Skipped",
}

export const BACKLOG_ITEM_STATUSES: BacklogItemStatus[] = [
	BacklogItemStatus.ToListen,
	BacklogItemStatus.Listened,
	BacklogItemStatus.Skipped,
];

function getFrontmatterValue(app: App, file: TFile, key: string): unknown {
	return app.metadataCache.getFileCache(file)?.frontmatter?.[key];
}

function getFrontmatterString(app: App, file: TFile, key: string): string | undefined {
	const value = getFrontmatterValue(app, file, key);
	return typeof value === "string" ? value : undefined;
}

// music-release is stored as a wikilink string in frontmatter, but tolerate
// array form too (mirrors how Obsidian's multi-valued fields behave).
function getFrontmatterWikilinks(app: App, file: TFile, key: string): string[] {
	const value = getFrontmatterValue(app, file, key);
	if (Array.isArray(value)) {
		return value.map(String);
	}
	return typeof value === "string" ? [value] : [];
}

export function getBacklogItems(app: App): TFile[] {
	return getFilesWithCategory(app, BACKLOG_ITEM_CATEGORY);
}

export function getBacklogItemsForRelease(app: App, releaseName: string): TFile[] {
	return getBacklogItems(app).filter((file) =>
		getFrontmatterWikilinks(app, file, "music-release").includes(
			`[[${releaseName}]]`,
		),
	);
}

export function getBacklogItemStatus(
	app: App,
	file: TFile,
): BacklogItemStatus | null {
	const status = getFrontmatterString(app, file, "status");
	return BACKLOG_ITEM_STATUSES.includes(status as BacklogItemStatus)
		? (status as BacklogItemStatus)
		: null;
}

export function getBacklogItemReleaseName(app: App, file: TFile): string | null {
	return getLinkedReleaseName(app, file);
}

// The reason recorded for wanting to listen. Empty strings count as absent:
// add-to-backlog writes `reason-comment: ""` when the prompt is left blank.
export function getBacklogItemReason(
	app: App,
	file: TFile,
): string | undefined {
	const reason = getFrontmatterString(app, file, "reason-comment")?.trim();
	return reason ? reason : undefined;
}

export function dateAddedValue(app: App, file: TFile): number {
	const date = getFrontmatterString(app, file, "date-added");
	if (!date) return 0;
	const value = moment(date, "YYYY-MM-DDTHH:mm:ss").valueOf();
	return Number.isFinite(value) ? value : 0;
}

// The most recent "To Listen" backlog item for the release that records a
// reason, so a listen can inherit it. Undefined when no unresolved item for
// the release carries one.
export function getLatestBacklogReasonForRelease(
	app: App,
	releaseName: string,
): { reason: string; source: TFile } | undefined {
	const candidates = getBacklogItemsForRelease(app, releaseName)
		.filter(
			(file) => getBacklogItemStatus(app, file) === BacklogItemStatus.ToListen,
		)
		.map((file) => ({ source: file, reason: getBacklogItemReason(app, file) }))
		.filter(
			(candidate): candidate is { source: TFile; reason: string } =>
				candidate.reason !== undefined,
		)
		.sort(
			(a, b) =>
				dateAddedValue(app, b.source) - dateAddedValue(app, a.source) ||
				b.source.basename.localeCompare(a.source.basename),
		);

	return candidates[0];
}

export async function setBacklogItemStatus(
	app: App,
	file: TFile,
	status: BacklogItemStatus,
): Promise<void> {
	const now = moment().format("YYYY-MM-DDTHH:mm:ss");
	await app.fileManager.processFrontMatter(file, (fm) => {
		fm["status"] = status;
		if (status === BacklogItemStatus.Listened) {
			fm["date-listened"] = now;
		} else if (status === BacklogItemStatus.Skipped) {
			fm["date-listened"] = null;
		}
	});
}

// Marks every "To Listen" backlog item for the release as listened, since the
// desire to listen has been fulfilled. Returns the items marked.
export async function markBacklogItemsListened(
	app: App,
	releaseName: string,
): Promise<TFile[]> {
	const items = getBacklogItemsForRelease(app, releaseName).filter(
		(file) => getBacklogItemStatus(app, file) === BacklogItemStatus.ToListen,
	);
	for (const item of items) {
		await setBacklogItemStatus(app, item, BacklogItemStatus.Listened);
	}
	return items;
}

// Marks every "To Listen" backlog item for the release as skipped. Returns the
// number marked.
export async function markBacklogItemsSkipped(
	app: App,
	releaseName: string,
): Promise<number> {
	const items = getBacklogItemsForRelease(app, releaseName).filter(
		(file) => getBacklogItemStatus(app, file) === BacklogItemStatus.ToListen,
	);
	for (const item of items) {
		await setBacklogItemStatus(app, item, BacklogItemStatus.Skipped);
	}
	return items.length;
}

// Backlog items (of type Listen) that are still to listen, sorted newest-first
// by date-added (then basename as a tiebreaker).
export function getToListenBacklogItems(app: App): TFile[] {
	return getBacklogItems(app)
		.filter((file) => isFileType(app, file, "Listen"))
		.filter(
			(file) => getBacklogItemStatus(app, file) === BacklogItemStatus.ToListen,
		)
		.sort(
			(a, b) =>
				dateAddedValue(app, b) - dateAddedValue(app, a) ||
				b.basename.localeCompare(a.basename),
		);
}

// True when the release has at least one "To Listen" backlog item.
export function hasUnresolvedBacklogItems(
	app: App,
	releaseName: string,
): boolean {
	return getBacklogItemsForRelease(app, releaseName).some(
		(file) => getBacklogItemStatus(app, file) === BacklogItemStatus.ToListen,
	);
}