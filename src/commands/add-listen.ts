import { App, Notice, TFile, moment } from "obsidian";
import { ConductorSelectorModal } from "src/conductor-selector-modal";
import { ConfirmModal } from "src/confirm-modal";
import { TextInputModal } from "src/text-input-modal";
import {
	copyToClipboard,
	createFileFromTemplate,
	sanitizeFileName,
} from "src/utilities";
import { showMusicReleasePicker } from "../choose-music-release-modal";
import { getReasonLinkableNotes } from "./add-to-backlog";
import {
	getFormats,
	getListenDatesForRelease,
	getMusicReleases,
	getReleaseFile,
	getReleaseSummary,
	getReleaseTitle,
} from "src/music-release";
import {
	BacklogItemStatus,
	getBacklogItemStatus,
	getBacklogItemsForRelease,
	getBacklogItemReleaseName,
	getLatestBacklogReasonForRelease,
	markBacklogItemsListened,
} from "src/backlog";

const MUSIC_ASSISTANT_FORMAT = "[[Music Assistant]]";
const SPOTIFY_FORMAT = "[[Spotify]]";

function formatDateTime(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	const yyyy = date.getFullYear();
	const mm = pad(date.getMonth() + 1);
	const dd = pad(date.getDate());
	const hh = pad(date.getHours());
	const mi = pad(date.getMinutes());
	const ss = pad(date.getSeconds());
	return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

function getUniqueFilePath(app: App, basePath: string): string {
	let filePath = basePath;
	let counter = 2;
	while (app.vault.getFileByPath(filePath)) {
		filePath = basePath.replace(/\.md$/, ` (${counter}).md`);
		counter++;
	}
	return filePath;
}

export const showAddListen = async (app: App): Promise<void> => {
	const releases = getMusicReleases(app);
	if (releases.length === 0) {
		new Notice("No music releases found");
		return;
	}

	let initialValue: string | undefined;
	const activeFile = app.workspace.activeEditor?.file;
	if (activeFile) {
		const metadata = app.metadataCache.getFileCache(activeFile);
		const categories = metadata?.frontmatter?.categories;
		const isMusicRelease =
			categories &&
			Array.isArray(categories) &&
			categories.includes("[[Music Release]]");
		if (isMusicRelease) {
			initialValue = getReleaseTitle(app, activeFile);
		}

		const isBacklogItem =
			categories &&
			Array.isArray(categories) &&
			categories.includes("[[Backlog Item]]");
		if (isBacklogItem) {
			const releaseName = getBacklogItemReleaseName(app, activeFile);
			if (releaseName) {
				const release = getReleaseFile(app, releaseName, activeFile.path);
				if (release) {
					initialValue = getReleaseTitle(app, release);
				}
			}
		}
	}

	const selected = await showMusicReleasePicker(app, { initialValue });
	if (!selected) return;
	await addListen(app, selected);
};

export const addListen = async (app: App, file: TFile): Promise<void> => {
	let listenCount: number | null = null;

	const now = new Date();
	const dateTime = formatDateTime(now);
	const title = `${dateTime} - Listen`;
	const fileName = `${title}.md`;
	const filePath = getUniqueFilePath(
		app,
		`_consumptions/${sanitizeFileName(fileName)}`,
	);

	const releaseFrontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const growing = releaseFrontmatter?.growing;
	const inRotation = releaseFrontmatter?.["in-rotation"];
	const rating = releaseFrontmatter?.rating;

	const priorListenDates = getListenDatesForRelease(app, file.basename);
	let daysSinceLastListen: number | null = null;
	if (priorListenDates.length > 0) {
		const last = moment(priorListenDates[0], "YYYY-MM-DD HH:mm:ss");
		if (last.isValid()) {
			daysSinceLastListen = Math.max(
				0,
				Math.floor(
					(now.getTime() - last.toDate().getTime()) / 86400000,
				),
			);
		}
	}

	const formatOptions = [
		...getFormats(app, file),
		MUSIC_ASSISTANT_FORMAT,
		SPOTIFY_FORMAT,
	];
	const format = await ConductorSelectorModal.show(app, {
		items: formatOptions,
		placeholder: "Select a format...",
		getText: (item) => item.replace(/^\[\[|\]\]$/g, "").trim(),
	});

	if (!format) return;

	await app.fileManager.processFrontMatter(file, (fm) => {
		fm["listens"] = (fm["listens"] ?? 0) + 1;
		listenCount =
			typeof fm["listens"] === "number" ? fm["listens"] : null;
	});

	// Must be resolved before markBacklogItemsListened below, which flips
	// "To Listen" items to "Listened" and empties the candidate set.
	const backlogReason = getLatestBacklogReasonForRelease(app, file.basename);

	// Inherit reason-links from backlog items for this release (prefer
	// unresolved "To Listen" items; fall back to all if none).
	const inheritedReasonLinkNames: string[] = [];
	const backlogItemsForRelease = getBacklogItemsForRelease(app, file.basename);
	const candidateItems = backlogItemsForRelease.filter(
		(item) => getBacklogItemStatus(app, item) === BacklogItemStatus.ToListen,
	);
	const sourceItems =
		candidateItems.length > 0 ? candidateItems : backlogItemsForRelease;
	for (const item of sourceItems) {
		const raw =
			app.metadataCache.getFileCache(item)?.frontmatter?.["reason-links"];
		const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
		for (const entry of arr) {
			const name = String(entry).replace(/^\[\[|\]\]$/g, "").trim();
			if (name) inheritedReasonLinkNames.push(name);
		}
	}
	const inheritedSet = new Set(inheritedReasonLinkNames);

	const reasonLinkableNotes = getReasonLinkableNotes(app).sort((a, b) => {
		const aInherited = inheritedSet.has(a.basename) ? 0 : 1;
		const bInherited = inheritedSet.has(b.basename) ? 0 : 1;
		if (aInherited !== bInherited) return aInherited - bInherited;
		return a.basename.localeCompare(b.basename);
	});

	const inheritedFiles = reasonLinkableNotes.filter((file) =>
		inheritedSet.has(file.basename),
	);

	const selectedReasonLinks = await ConductorSelectorModal.showMulti(app, {
		items: reasonLinkableNotes,
		placeholder: "Link notes as a reason... (optional)",
		getText: (item) => item.basename,
		getSubtext: (item) => item.path,
		allowEmptySelection: true,
		initialSelection: inheritedFiles,
	});

	const reasonLinkNames = [
		...new Set(selectedReasonLinks.map((f) => f.basename)),
	];

	const { value, cancelled } = await TextInputModal.show(app, {
		title: backlogReason
			? `Notes (from ${backlogReason.source.basename})`
			: "Notes",
		placeholder: "Anything noteworthy about this listen? (optional)",
		value: backlogReason?.reason,
		multiline: true,
	});
	const trimmedNotes = cancelled ? "" : value.trim();

	const markedItems = await markBacklogItemsListened(app, file.basename);

	const listenFile = await createFileFromTemplate(app, filePath, "Listen");
	if (!listenFile) {
		new Notice(
			"Failed to create listen note. Is the 'Listen' template available?",
		);
		return;
	}

	await app.fileManager.processFrontMatter(listenFile, (fm) => {
		fm["music-release"] = `[[${file.basename}]]`;
		fm["date-time"] = dateTime;
		fm["growing"] = typeof growing === "boolean" ? growing : null;
		fm["in-rotation"] = typeof inRotation === "boolean" ? inRotation : null;
		fm["format"] = format;
		fm["listen-no"] = listenCount;
		fm["rating-before"] = typeof rating === "number" ? rating : null;
		fm["days-since-last-listen"] = daysSinceLastListen;
		fm["notes"] = trimmedNotes.length > 0 ? trimmedNotes : null;
		fm["reason-links"] =
			reasonLinkNames.length > 0
				? reasonLinkNames.map((name) => `[[${name}]]`)
				: null;
		fm["backlog-listens"] =
			markedItems.length > 0
				? markedItems.map((item) => `[[${item.basename}]]`)
				: null;
	});

	if (markedItems.length > 0) {
		new Notice(`Marked ${markedItems.length} backlog item(s) as listened`);
	}

	new Notice(`Created listen note: ${listenFile.basename}`);

	// Offers the "Artist - Title" line for pasting elsewhere. Dismissing the
	// modal resolves false, so the default answer is no.
	const summary = getReleaseSummary(app, file);
	const shouldCopy = await ConfirmModal.show(app, {
		title: "Copy release details",
		message: `Copy "${summary}" to the clipboard?`,
		confirmLabel: "Copy",
	});
	if (shouldCopy) await copyToClipboard(summary);
};