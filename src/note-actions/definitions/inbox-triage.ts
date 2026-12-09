import { Notice } from "obsidian";

import {
	convertNoteToTask,
	isNoteConvertible,
} from "../../commands/convert-note-to-task";
import {
	createTaskFromNote,
	isNoteTaskCreatable,
} from "../../commands/create-task-from-note";
import { renameNote } from "../../commands/rename-note";
import { fileHasTag, removeTag, toggleTag } from "../../utilities";
import type { CommandNoteAction, NoteAction, ToggleNoteAction } from "../types";

/**
 * Tag-driven actions for notes carrying #inbox. These are the single source of
 * truth for inbox triage: rendered as header icon buttons in the note context
 * panel and as a "Triage" submenu in the file menu, and consumed by the Inbox
 * Triage base view.
 */
export const inboxTriageActions: NoteAction[] = [
	{
		id: "inbox-remove-tag",
		label: "Remove #inbox Tag",
		kind: "command",
		icon: "tag",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Triage" },
		block: "tag",
		order: -100,
		run: (ctx) => {
			void removeTag(ctx.app, ctx.target, "inbox");
		},
	},
	{
		id: "inbox-requires-thought",
		label: "Requires thought",
		kind: "toggle",
		icon: "brain",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Triage" },
		block: "tag",
		order: -99,
		get: (ctx) => fileHasTag(ctx.app, ctx.target, "requires-thought"),
		set: async (ctx, next) => {
			const isSet = fileHasTag(ctx.app, ctx.target, "requires-thought");
			if (isSet === next) return;
			await toggleTag(ctx.app, ctx.target, "requires-thought");
			new Notice(
				next ? "Added #requires-thought" : "Removed #requires-thought",
			);
		},
	},
	{
		id: "inbox-rename",
		label: "Rename Note",
		kind: "command",
		icon: "pencil",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Triage" },
		block: "tag",
		order: -98,
		run: (ctx) => {
			void renameNote(ctx.app, ctx.target);
		},
	},
	{
		id: "inbox-convert-to-task",
		label: "Convert to Task",
		kind: "command",
		icon: "circle-arrow-right",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Triage" },
		block: "tag",
		order: -97,
		enabled: (ctx) => isNoteConvertible(ctx.app, ctx.target),
		run: (ctx) => {
			void convertNoteToTask(ctx.app, ctx.target);
		},
	},
	{
		id: "inbox-create-task-from-note",
		label: "Create Task from Note",
		kind: "command",
		icon: "file-plus",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Triage" },
		block: "tag",
		order: -96,
		enabled: (ctx) => isNoteTaskCreatable(ctx.app, ctx.target),
		run: (ctx) => {
			void createTaskFromNote(ctx.app, ctx.target);
		},
	},
	{
		id: "inbox-delete",
		label: "Delete Note",
		kind: "command",
		icon: "trash",
		iconOnly: true,
		panelPlacement: "header",
		placement: { kind: "group", name: "Triage" },
		block: "tag",
		order: -95,
		warning: true,
		run: (ctx) => {
			void ctx.app.fileManager.trashFile(ctx.target);
		},
	},
];
