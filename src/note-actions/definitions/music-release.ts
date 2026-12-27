import { App, Notice, TFile } from "obsidian";

import { addTag, copyToClipboard, fileHasTag, isFileCategory, isFileType } from "../../utilities";
import {
	getRateableRelease,
	getReleaseInRotation,
	getReleaseListenCount,
	getReleaseSummary,
} from "../../music-release";
import {
	isMusicToBuy,
	MUSIC_TO_BUY_STORES,
	openStoreSearch,
} from "../../music-to-buy";
import { isGrowing, toggleGrowing } from "../../commands/growing";
import { isForFocusing, toggleForFocusing } from "../../commands/for-focusing";
import { showAddToBacklog } from "../../commands/add-to-backlog";
import { addListen } from "../../commands/add-listen";
import { showRemoveFromRotation } from "../../commands/add-to-rotation";
import {
	BacklogItemStatus,
	getBacklogItemReleaseName,
	getBacklogItemStatus,
	hasUnresolvedBacklogItems,
	markBacklogItemsSkipped,
	setBacklogItemStatus,
} from "../../backlog";
import { getReleaseFile } from "../../music-release";
import type { CommandNoteAction, LinkNoteAction, ToggleNoteAction } from "../types";

export const musicToBuyActions: CommandNoteAction[] = MUSIC_TO_BUY_STORES.map(
	(store) => ({
		id: `search-${store.id}`,
		label: store.label,
		kind: "command",
		icon: "external-link",
		panelPlacement: "meta",
		placement: { kind: "group", name: "Music", submenu: "Search to Buy" },
		resolveTarget: (app, file) => (isMusicToBuy(app, file) ? file : null),
		run: (ctx) => {
			openStoreSearch(ctx.app, ctx.target, store);
		},
	}),
);

const musicReleaseActions: (CommandNoteAction | ToggleNoteAction | LinkNoteAction)[] = [
	{
		id: "year",
		label: "Year",
		kind: "link",
		surfaces: ["panel"],
		panelPlacement: "meta",
		order: 1,
		get: (ctx) => {
			const fm = ctx.app.metadataCache.getFileCache(ctx.target)?.frontmatter;
			const value = fm?.year;
			if (value == null) return null;
			if (Array.isArray(value)) return value.map(String);
			return String(value);
		},
	},
	{
		id: "listens",
		label: "Listens",
		kind: "link",
		surfaces: ["panel"],
		panelPlacement: "meta",
		order: 3,
		get: (ctx) => {
			const count = getReleaseListenCount(ctx.app, ctx.target);
			return count == null ? null : String(count);
		},
	},
	{
		id: "add-to-listening-backlog",
		label: "Add to Listening Backlog",
		kind: "command",
		icon: "list-plus",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Music" },
		section: "backlog",
		resolveTarget: (app, file) =>
			isFileCategory(app, file, "Music Release") ? file : null,
		run: (ctx) => {
			void showAddToBacklog(ctx.app, ctx.target, true);
		},
	},
	{
		id: "record-listen",
		label: "Record Listen",
		kind: "command",
		icon: "headphones",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Music" },
		section: "backlog",
		resolveTarget: (app, file) => {
			if (isFileCategory(app, file, "Music Release")) return file;
			if (isFileCategory(app, file, "Backlog Item") && isFileType(app, file, "Listen")) {
				const status = getBacklogItemStatus(app, file);
				const isUnresolved = status === null || status === BacklogItemStatus.ToListen;
				if (!isUnresolved) return null;
				const releaseName = getBacklogItemReleaseName(app, file);
				if (!releaseName) return null;
				return getReleaseFile(app, releaseName, file.path);
			}
			return null;
		},
		run: (ctx) => {
			void addListen(ctx.app, ctx.target);
		},
	},
	{
		id: "copy-artist-and-release-name",
		label: "Copy Artist and Release Name",
		kind: "command",
		icon: "copy",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Music" },
		section: "backlog",
		resolveTarget: (app, file) =>
			isFileCategory(app, file, "Music Release") ? file : null,
		run: (ctx) => {
			void copyToClipboard(getReleaseSummary(ctx.app, ctx.target));
		},
	},
	{
		id: "mark-as-skipped",
		label: "Mark as Skipped",
		kind: "command",
		icon: "skip-forward",
		panelPlacement: "header",
		placement: { kind: "group", name: "Music" },
		section: "backlog",
		resolveTarget: (app, file) => {
			if (isFileCategory(app, file, "Music Release")) {
				return hasUnresolvedBacklogItems(app, file.basename) ? file : null;
			}
			if (isFileCategory(app, file, "Backlog Item") && isFileType(app, file, "Listen")) {
				const status = getBacklogItemStatus(app, file);
				const isUnresolved = status === null || status === BacklogItemStatus.ToListen;
				return isUnresolved ? file : null;
			}
			return null;
		},
		run: (ctx) => {
			if (isFileCategory(ctx.app, ctx.target, "Music Release")) {
				void markBacklogItemsSkipped(ctx.app, ctx.target.basename).then((count: number) => {
					new Notice(`Marked ${count} backlog item(s) as skipped`);
				});
			} else {
				void setBacklogItemStatus(ctx.app, ctx.target, BacklogItemStatus.Skipped).then(() => {
					new Notice("Backlog item marked as skipped");
				});
			}
		},
	},
	{
		id: "add-to-rotation",
		label: "Add to Rotation",
		kind: "command",
		icon: "rotate-cw-square",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Music" },
		section: "rotation",
		resolveTarget: (app, file) => getRateableRelease(app, file),
		enabled: (ctx) => !getReleaseInRotation(ctx.app, ctx.target),
		run: (ctx) => {
			void showRemoveFromRotation(ctx.app, ctx.target);
		},
	},
	{
		id: "growing",
		label: "Grower",
		kind: "toggle",
		order: 4,
		placement: { kind: "group", name: "Music" },
		section: "rotation",
		resolveTarget: (app, file) => getRateableRelease(app, file),
		get: (ctx) => isGrowing(ctx.app, ctx.target),
		set: (ctx, next) => {
			if (isGrowing(ctx.app, ctx.target) !== next) {
				void toggleGrowing(ctx.app, ctx.target);
			}
		},
	},
	{
		id: "for-focusing",
		label: "For Focusing",
		kind: "toggle",
		order: 5,
		placement: { kind: "group", name: "Music" },
		section: "focus",
		resolveTarget: (app, file) =>
			isFileCategory(app, file, "Music Release") ? file : null,
		get: (ctx) => isForFocusing(ctx.app, ctx.target),
		set: (ctx, next) => {
			if (isForFocusing(ctx.app, ctx.target) !== next) {
				void toggleForFocusing(ctx.app, ctx.target);
			}
		},
	},
	{
		id: "add-reason-done-tag",
		label: "Add '#reason-done' Tag",
		kind: "command",
		icon: "tag",
		panelPlacement: "header",
		placement: { kind: "group", name: "Music" },
		section: "tags",
		resolveTarget: (app, file) => {
			if (file.path.startsWith("_templates/")) return null;
			if (!isFileCategory(app, file, "Music Release", "Artist", "Label")) return null;
			if (fileHasTag(app, file, "reason-done")) return null;
			return file;
		},
		run: (ctx) => {
			addTag(ctx.app, ctx.target, "reason-done");
		},
	},
	...musicToBuyActions,
];

export { musicReleaseActions };
