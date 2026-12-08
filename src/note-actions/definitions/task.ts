import { App, TFile } from "obsidian";

import {
	outstandingTaskTypes,
	PRIORITY_EMOJI,
	STATUS_EMOJI,
	TASK_PRIORITIES,
	TASK_SIZES,
	TASK_STATUSES,
} from "../../tasks";
import {
	getPriorityDisplay,
	getSizeDisplay,
	getStatusDisplay,
} from "../../utilities";
import { setTaskPriority } from "../../commands/set-priority";
import { setTaskSize } from "../../commands/set-size";
import { setTaskStatus } from "../../commands/set-status";
import { assignEpicToTask } from "../../commands/assign-epic-to-task";
import { assignTaskGroupToTask } from "../../commands/assign-task-group-to-task";
import { touchTaskFiles } from "../../commands/touch-task";
import type {
	ChoiceNoteAction,
	CommandNoteAction,
	LinkNoteAction,
} from "../types";

export const taskActions: (ChoiceNoteAction | CommandNoteAction | LinkNoteAction)[] = [
	{
		id: "status",
		label: "Status",
		kind: "choice",
		clearable: false,
		menuSeparatorIndex: outstandingTaskTypes.length - 1,
		panelPlacement: "header",
		placement: { kind: "group", name: "Task" },
		order: 0,
		surfaces: ["menu", "panel"],
		options: TASK_STATUSES.map((status) => ({
			value: status,
			label: getStatusDisplay(status),
			icon: STATUS_EMOJI[status],
		})),
		get: (ctx) => {
			// resolved via task lookup; fall back to frontmatter
			const fm = ctx.app.metadataCache.getFileCache(ctx.target)?.frontmatter;
			return fm?.status ?? null;
		},
		set: (ctx, value) => {
			void setTaskStatus(ctx.app, ctx.target, value as any);
		},
	},
	{
		id: "priority",
		label: "Priority",
		kind: "choice",
		clearable: false,
		panelPlacement: "header",
		placement: { kind: "group", name: "Task" },
		order: 0,
		surfaces: ["menu", "panel"],
		options: TASK_PRIORITIES.map((priority) => ({
			value: priority,
			label: getPriorityDisplay(priority),
			icon: PRIORITY_EMOJI[priority],
		})),
		get: (ctx) => {
			const fm = ctx.app.metadataCache.getFileCache(ctx.target)?.frontmatter;
			return fm?.priority ?? null;
		},
		set: (ctx, value) => {
			void setTaskPriority(ctx.app, ctx.target, value as any);
		},
	},
	{
		id: "epic",
		label: "Epic",
		kind: "link",
		panelPlacement: "meta",
		surfaces: ["panel"],
		order: 0,
		get: (ctx) => {
			const fm = ctx.app.metadataCache.getFileCache(ctx.target)?.frontmatter;
			const value = fm?.epic;
			if (value == null) return null;
			if (Array.isArray(value)) return value.map(String);
			return String(value);
		},
	},
	{
		id: "task-group",
		label: "Task Group",
		kind: "link",
		panelPlacement: "meta",
		surfaces: ["panel"],
		order: 1,
		get: (ctx) => {
			const fm = ctx.app.metadataCache.getFileCache(ctx.target)?.frontmatter;
			const value = fm?.["task-groups"] ?? fm?.["task-group"];
			if (value == null) return null;
			if (Array.isArray(value)) return value.map(String);
			return String(value);
		},
	},
	{
		id: "size",
		label: "Size",
		kind: "choice",
		clearable: false,
		panelPlacement: "meta",
		placement: { kind: "group", name: "Task" },
		order: 2,
		surfaces: ["menu", "panel"],
		options: TASK_SIZES.map((size) => ({
			value: size,
			label: getSizeDisplay(size),
		})),
		get: (ctx) => {
			const fm = ctx.app.metadataCache.getFileCache(ctx.target)?.frontmatter;
			return fm?.size ?? null;
		},
		set: (ctx, value) => {
			void setTaskSize(ctx.app, ctx.target, value as any);
		},
	},
	{
		id: "assign-epic",
		label: "Assign Epic",
		kind: "command",
		placement: { kind: "group", name: "Task" },
		order: 2,
		surfaces: ["menu"],
		run: (ctx) => {
			void assignEpicToTask(ctx.app, ctx.target);
		},
	},
	{
		id: "assign-task-group",
		label: "Assign Task Group",
		kind: "command",
		placement: { kind: "group", name: "Task" },
		order: 2,
		surfaces: ["menu"],
		run: (ctx) => {
			void assignTaskGroupToTask(ctx.app, ctx.target);
		},
	},
	{
		id: "touch-task",
		label: "Touch Task",
		kind: "command",
		placement: { kind: "group", name: "Task" },
		order: 2,
		surfaces: ["menu"],
		run: (ctx) => {
			void touchTaskFiles(ctx.app, [ctx.target]);
		},
	},
];
