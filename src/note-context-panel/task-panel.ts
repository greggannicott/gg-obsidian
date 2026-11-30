import { setTaskPriority } from "../commands/set-priority";
import { setTaskStatus } from "../commands/set-status";
import { TASK_PRIORITIES, TASK_STATUSES } from "../tasks";
import { getPriorityDisplay, getStatusDisplay } from "../utilities";
import { breadcrumbField } from "./fields/breadcrumb-field";
import { choiceField } from "./fields/choice-field";
import { noteLinkField } from "./fields/note-link-field";
import type { NoteContextPanelDefinition } from "./types";

export const taskNoteContextPanel: NoteContextPanelDefinition = {
	categories: ["Task"],

	header: breadcrumbField({ parentProperty: "parents" }),

	fields: [
		noteLinkField({ label: "Epic", property: "epic" }),
		choiceField({
			label: "Status",
			property: "status",
			options: TASK_STATUSES.map((status) => ({
				value: status,
				label: getStatusDisplay(status),
			})),
			onSelect: (status, { app, file }) =>
				setTaskStatus(app, file, status),
		}),
		choiceField({
			label: "Priority",
			property: "priority",
			options: TASK_PRIORITIES.map((priority) => ({
				value: priority,
				label: getPriorityDisplay(priority),
			})),
			onSelect: (priority, { app, file }) =>
				setTaskPriority(app, file, priority),
		}),
	],
};
