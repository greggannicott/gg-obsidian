import { setTaskPriority } from "../commands/set-priority";
import { setTaskStatus } from "../commands/set-status";
import {
	PRIORITY_EMOJI,
	STATUS_EMOJI,
	TASK_PRIORITIES,
	TASK_STATUSES,
} from "../tasks";
import { getPriorityDisplay, getStatusDisplay } from "../utilities";
import { breadcrumbField } from "./fields/breadcrumb-field";
import { choiceField } from "./fields/choice-field";
import { noteLinkField } from "./fields/note-link-field";
import type { NoteContextPanelDefinition } from "./types";

export const taskNoteContextPanel: NoteContextPanelDefinition = {
	categories: ["Task"],

	header: breadcrumbField({ parentProperty: "parents" }),

	headerActions: [
		choiceField({
			label: "Status",
			property: "status",
			iconOnly: true,
			options: TASK_STATUSES.map((status) => ({
				value: status,
				label: getStatusDisplay(status),
				icon: STATUS_EMOJI[status],
			})),
			onSelect: (status, { app, file }) =>
				setTaskStatus(app, file, status),
		}),
		choiceField({
			label: "Priority",
			property: "priority",
			iconOnly: true,
			options: TASK_PRIORITIES.map((priority) => ({
				value: priority,
				label: getPriorityDisplay(priority),
				icon: PRIORITY_EMOJI[priority],
			})),
			onSelect: (priority, { app, file }) =>
				setTaskPriority(app, file, priority),
		}),
	],

	fields: [noteLinkField({ label: "Epic", property: "epic" })],
};
