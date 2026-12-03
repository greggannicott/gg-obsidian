import { setTaskPriority } from "../commands/set-priority";
import { setTaskStatus } from "../commands/set-status";
import {
	PRIORITY_EMOJI,
	STATUS_EMOJI,
	TASK_PRIORITIES,
	TASK_STATUSES,
} from "../tasks";
import { getPriorityDisplay, getStatusDisplay } from "../utilities";
import { breadcrumbControl } from "./controls/breadcrumb-control";
import { iconChoiceControl } from "./controls/choice-control";
import { noteLinkControl } from "./controls/note-link-control";
import type { NoteContextPanelDefinition } from "./types";

export const taskNoteContextPanel: NoteContextPanelDefinition = {
	categories: ["Task"],

	header: breadcrumbControl({ parentProperty: "parents" }),

	headerActions: [
		iconChoiceControl({
			label: "Status",
			property: "status",
			options: TASK_STATUSES.map((status) => ({
				value: status,
				label: getStatusDisplay(status),
				icon: STATUS_EMOJI[status],
			})),
			onSelect: (status, { app, file }) =>
				setTaskStatus(app, file, status),
		}),
		iconChoiceControl({
			label: "Priority",
			property: "priority",
			options: TASK_PRIORITIES.map((priority) => ({
				value: priority,
				label: getPriorityDisplay(priority),
				icon: PRIORITY_EMOJI[priority],
			})),
			onSelect: (priority, { app, file }) =>
				setTaskPriority(app, file, priority),
		}),
	],

	controls: [noteLinkControl({ label: "Epic", property: "epic" })],
};
