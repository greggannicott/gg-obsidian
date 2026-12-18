import { App } from "obsidian";
import {
	ConductorSelectorGrouping,
	ConductorSelectorModal,
	type ConductorSelectorOptions,
} from "./conductor-selector-modal";
import {
	Task,
	TaskPriority,
	TaskStatus,
	TASK_PRIORITIES,
	PRIORITY_EMOJI,
	STATUS_EMOJI,
} from "./tasks";

type GroupMode = "priority" | "status" | "project";
export type ShowTaskSelectorOptions = {
	initialGroupMode?: GroupMode;
	// Which groupings are registered and in what order; the first is the default.
	groupModes?: GroupMode[];
	// Caller-defined groupings, used instead of the standard group modes.
	groupings?: ConductorSelectorGrouping<Task>[];
	// Placeholder text for the selector input.
	placeholder?: string;
	// Override the default alphabetical ordering.
	sortItems?: (a: Task, b: Task) => number;
	// Optional fixed-width chip before the task title (e.g. creation time).
	getTitlePrefix?: (task: Task) => string | null;
};

// Order in which status buckets are displayed: In Progress first, then To Do,
// then the closed statuses in order.
const STATUS_ORDER: TaskStatus[] = [
	TaskStatus.InProgress,
	TaskStatus.ToDo,
	TaskStatus.Done,
	TaskStatus.Abandoned,
	TaskStatus.WontDo,
];

// Unknown priorities fall back to Low, matching the previous behaviour.
const priorityBucket = (priority?: string): TaskPriority =>
	priority === TaskPriority.High || priority === TaskPriority.Medium
		? (priority as TaskPriority)
		: TaskPriority.Low;

// Unknown statuses fall back to To Do, matching the previous behaviour.
const statusBucket = (status?: string): TaskStatus =>
	status !== undefined && (STATUS_ORDER as string[]).includes(status)
		? (status as TaskStatus)
		: TaskStatus.ToDo;

export function getTaskText(task: Task): string {
	// A parent link that does not resolve to an existing project note is
	// dropped rather than crashing on its name.
	const parents = task.parents?.filter((p) => p) ?? [];
	if (parents.length == 1) {
		return `${parents[0].name} -> ${task.name}`;
	} else if (parents.length > 1) {
		return `${parents.map((p) => p.name).join(", ")} -> ${task.name}`;
	} else {
		return task.name;
	}
}

// Used both as the "Group by Project" header and as the project meta line, so
// the two views label a task's project consistently.
function getTaskProjectLabel(task: Task): string {
	const parent = task.parents?.filter((p) => p)[0];
	if (!parent) return "Unknown Project";
	if (parent.jiraId) {
		return `${parent.context} -> ${parent.jiraId}: ${parent.name}`;
	}
	return `${parent.context} -> ${parent.name}`;
}

export function taskSelectorOptions(
	app: App,
	tasks: (Task | null)[],
	options?: ShowTaskSelectorOptions,
): ConductorSelectorOptions<Task> {
	const validTasks = (tasks ?? []).filter((t): t is Task => t !== null);
	const projectCount = new Set(validTasks.map(getTaskProjectLabel)).size;
	// Only show per-task project details when the list mixes projects; a list
	// scoped to one project already makes that context obvious.
	const spansMultipleProjects = projectCount > 1;
	const byName = (a: Task, b: Task) =>
		getTaskText(a).localeCompare(getTaskText(b));

	const priorityGrouping: ConductorSelectorGrouping<Task> = {
		id: "priority",
		label: "Group by Priority",
		toggleKey: "p",
		buildGroups: (items) => {
			const buckets = new Map<string, Task[]>();
			for (const task of items) {
				const key = priorityBucket(task.priority);
				if (!buckets.has(key)) buckets.set(key, []);
				buckets.get(key)!.push(task);
			}
			return TASK_PRIORITIES.map((priority) => ({
				header: `${PRIORITY_EMOJI[priority]} ${priority}`,
				items: buckets.get(priority) ?? [],
			}));
		},
	};

	const statusGrouping: ConductorSelectorGrouping<Task> = {
		id: "status",
		label: "Group by Status",
		toggleKey: "s",
		buildGroups: (items) => {
			const buckets = new Map<string, Task[]>();
			for (const task of items) {
				const key = statusBucket(task.status);
				if (!buckets.has(key)) buckets.set(key, []);
				buckets.get(key)!.push(task);
			}
			return STATUS_ORDER.map((status) => ({
				header: `${STATUS_EMOJI[status]} ${status}`,
				items: buckets.get(status) ?? [],
			}));
		},
	};

	const projectGrouping: ConductorSelectorGrouping<Task> = {
		id: "project",
		label: "Group by Project",
		toggleKey: "j",
		buildGroups: (items) => {
			const buckets = new Map<string, Task[]>();
			for (const task of items) {
				const header = getTaskProjectLabel(task);
				if (!buckets.has(header)) buckets.set(header, []);
				buckets.get(header)!.push(task);
			}
			return [...buckets.entries()]
				.sort(([headerA], [headerB]) => headerA.localeCompare(headerB))
				.map(([header, bucket]) => ({ header, items: bucket }));
		},
	};

	// First grouping is always the default; order follows the requested mode.
	const groupingById: Record<GroupMode, ConductorSelectorGrouping<Task>> = {
		priority: priorityGrouping,
		status: statusGrouping,
		project: projectGrouping,
	};
	const requestedModes: GroupMode[] =
		options?.groupModes ??
		(options?.initialGroupMode === "priority"
			? ["priority", "status"]
			: ["status", "priority"]);
	// A project grouping is only useful when the list actually spans projects.
	// Keep the requested order (so Status stays the default) and append the
	// project option when the caller hasn't already asked for it.
	const modes: GroupMode[] = spansMultipleProjects
		? requestedModes.includes("project")
			? requestedModes
			: [...requestedModes, "project"]
		: requestedModes.filter((mode) => mode !== "project");
	const groupings =
		options?.groupings ?? modes.map((mode) => groupingById[mode]);

	return {
		items: validTasks,
		placeholder: options?.placeholder ?? "Select a task...",
		getText: (task) => task.name,
		getSearchText: getTaskText,
		getMeta: (task, ctx) =>
			spansMultipleProjects && ctx?.activeGrouping !== "project"
				? [{ value: getTaskProjectLabel(task) }]
				: null,
		getTitlePrefix: options?.getTitlePrefix,
		sortItems: options?.sortItems ?? byName,
		groupings,
	};
}

export function showTaskSelector(
	app: App,
	tasks: (Task | null)[],
	options?: ShowTaskSelectorOptions,
): Promise<Task | null> {
	return ConductorSelectorModal.show<Task>(
		app,
		taskSelectorOptions(app, tasks, options),
	);
}
