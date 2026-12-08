import { App, Notice, TFile, moment, parseFrontMatterStringArray } from "obsidian";
import { mintId } from "./bff";
import type { Epic } from "./epics";
import { Context, getProjectFromLink, Project } from "./projects";
import { TextInputModal } from "./text-input-modal";
import {
	Category,
	createFileFromTemplate,
	getCategory,
	getFilesFromProjectsFolderWithCategory,
	vaultFileExists,
} from "./utilities";

export type Task = {
	name: string;
	path: string;
	file: TFile;
	parents: Project[];
	status: TaskStatus;
	jiraId: string;
	impeded: boolean;
	priority: TaskPriority;
	size?: number;
	branch: string;
	type: TaskType[];
	taskGroups?: string[];
};

export enum TaskStatus {
	ToDo = "01 - To Do",
	InProgress = "02 - In Progress",
	Done = "03 - Done",
	Abandoned = "04 - Abandoned",
	WontDo = "05 - Won't Do",
}

// Canonical status list and emoji map. ProjectStatus values intentionally
// mirror TaskStatus values, so these apply to projects as well.
export const TASK_STATUSES: TaskStatus[] = [
	TaskStatus.ToDo,
	TaskStatus.InProgress,
	TaskStatus.Done,
	TaskStatus.Abandoned,
	TaskStatus.WontDo,
];

export const STATUS_EMOJI: Record<string, string> = {
	[TaskStatus.ToDo]: "circle",
	[TaskStatus.InProgress]: "loader",
	[TaskStatus.Done]: "circle-check",
	[TaskStatus.Abandoned]: "circle-x",
	[TaskStatus.WontDo]: "ban",
};

export const outstandingTaskTypes: TaskStatus[] = [
	TaskStatus.ToDo,
	TaskStatus.InProgress,
];

export const closedTaskTypes: TaskStatus[] = [
	TaskStatus.Done,
	TaskStatus.Abandoned,
	TaskStatus.WontDo,
];

export enum TaskPriority {
	High = "01 - High",
	Medium = "02 - Medium",
	Low = "03 - Low",
}

export const TASK_PRIORITIES: TaskPriority[] = [
	TaskPriority.High,
	TaskPriority.Medium,
	TaskPriority.Low,
];

export const PRIORITY_EMOJI: Record<TaskPriority, string> = {
	[TaskPriority.High]: "🔴",
	[TaskPriority.Medium]: "🟡",
	[TaskPriority.Low]: "🟢",
};

export const TASK_SIZES: number[] = [1, 2, 3];

export const SIZE_EMOJI: Record<number, string> = {
	1: "🔵",
	2: "🟠",
	3: "🟣",
};

export const SIZE_LABELS: Record<number, string> = {
	1: "Quick win",
	2: "Medium",
	3: "Weekend project",
};

export enum TaskType {
	BlogPost = "[[Blog Post]]",
	QuestionTask = "[[Question Task]]",
}

export type TaskFilters = {
	projectFilter?: ProjectFilter;
	statusFilter?: StatusFilter;
	typeFilter?: TypeFilter;
	impededFilter?: ImpededFilter;
};

type ProjectFilter = {
	projectIs: string[];
};

type StatusFilter = {
	statusIs: TaskStatus[];
};

type TypeFilter = {
	typeIncludes?: TaskType[];
	typeExcludes?: TaskType[];
};

type ImpededFilter = {
	impededIs: boolean;
};

export async function createNewTask(
	app: App,
	taskName: string,
	selectedProject: Project,
	templateName = "Task",
	epic: Epic | null = null,
	taskGroup: string | null = null,
): Promise<Task | null> {
	const uniqueFileName = getUniqueTaskFileName(
		app,
		taskName,
		selectedProject.context,
	);
	const filePath = `Projects/${selectedProject.context}/${uniqueFileName}.md`;

	let id: string;
	try {
		id = await mintId();
	} catch (error) {
		new Notice(
			`Could not get a task ID: ${error instanceof Error ? error.message : error}`,
		);
		return null;
	}

	const file = await createFileFromTemplate(app, filePath, templateName);

	if (file) {
		const createdDt = moment().format("YYYY-MM-DDTHH:mm:ss");
		await app.fileManager.processFrontMatter(file, (fm) => {
			fm["id"] = id;
			fm["parents"] = [`[[${selectedProject.name}]]`];
			fm["meta-last-priority-change-dt"] = createdDt;
			fm["meta-last-status-change-dt"] = createdDt;
			// The epic is optional, so the template's empty value is left alone
			// when none was chosen.
			if (epic) fm["epic"] = [`[[${epic.name}]]`];
			if (taskGroup) fm["task-groups"] = [taskGroup];
		});
		const newTask = getTask(app, filePath);
		return newTask;
	} else {
		console.error(`Task file [${filePath}] does not exist`);
		return null;
	}
}

function getUniqueTaskFileName(
	app: App,
	taskName: string,
	context: Context,
): string {
	const sanitizedName = taskName.replace(/[:\\/]/g, "");
	const path = `Projects/${context}/${sanitizedName}.md`;
	if (!vaultFileExists(app, path)) {
		return sanitizedName;
	}

	// Name is already taken. Find the next available one.
	let postfix = 0;
	let proposedTaskName = "";
	let taken = true;
	while (taken == true) {
		postfix++;
		proposedTaskName = `${sanitizedName} - ${postfix}`;
		const proposedPath = `Projects/${context}/${proposedTaskName}.md`;
		if (!vaultFileExists(app, proposedPath)) {
			taken = false;
		}
	}
	return proposedTaskName;
}

export function getTask(app: App, filePath: string): Task | null {
	const file = app.vault.getFileByPath(filePath);
	if (file) {
		const name = file.basename;
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const parents =
		frontmatter &&
		frontmatter["parents"]?.map((link: string) => {
			return getProjectFromLink(app, link, filePath);
		});
	const taskGroups =
		parseFrontMatterStringArray(frontmatter, "task-groups") ??
		parseFrontMatterStringArray(frontmatter, "task-group") ??
		undefined;
		const status = frontmatter && frontmatter["status"];
		const jiraId = frontmatter && frontmatter["jira-id"];
		const impeded =
			frontmatter && frontmatter["impeded"] === true ? true : false;
		const priority = frontmatter && frontmatter["priority"];
		const size =
			frontmatter && typeof frontmatter["size"] === "number"
				? frontmatter["size"]
				: undefined;
		const branch = frontmatter && frontmatter["branch"];
		const types = frontmatter && frontmatter["type"];
		return {
			name,
			path: filePath,
			parents,
			file,
			status,
			jiraId,
			impeded,
			priority,
			size,
			branch,
			type: types,
			taskGroups,
		};
	} else {
		console.error(`Unable to create task from file [${filePath}]`);
		return null;
	}
}

// Get a list of tasks.
// A task is a file that includes a `categories` value of "[[Task]]".
// By default, only incomplete tasks are returned.
export function getTasks(
	app: App,
	overideFilters?: TaskFilters,
): (Task | null)[] {
	let filters: TaskFilters = {
		projectFilter: undefined,
		statusFilter: {
			statusIs: outstandingTaskTypes,
		},
		typeFilter: undefined,
		impededFilter: undefined,
	};
	if (overideFilters) {
		filters = {
			...filters,
			...overideFilters,
		};
	}
	const tasks = getFilesFromProjectsFolderWithCategory(app, "Task")
		.map((t: TFile): Task | null => {
			return getTask(app, t.path);
		})
		.filter((t: Task) => {
			if (filters.projectFilter) {
				return (
					t?.parents &&
					t.parents[0] &&
					filters.projectFilter.projectIs.includes(t.parents[0].name)
				);
			}
			return true;
		})
		.filter((t: Task) => {
			if (filters.statusFilter) {
				const result =
					t &&
					t.status &&
					filters.statusFilter.statusIs.includes(t.status);
				return result;
			}
			return true;
		})
		.filter((t: Task) => {
			if (filters.typeFilter?.typeIncludes) {
				for (
					let i = 0;
					i < filters.typeFilter.typeIncludes.length;
					i++
				) {
					const includeType = filters.typeFilter.typeIncludes[i];
					for (let j = 0; j < t.type?.length; j++) {
						const taskType = t.type[j];
						if (taskType === includeType) {
							return true;
						}
					}
				}
				return false;
			}
			return true;
		})
		.filter((t: Task) => {
			if (filters.typeFilter?.typeExcludes) {
				if (!t.type) {
					return true;
				}
				for (
					let i = 0;
					i < filters.typeFilter.typeExcludes.length;
					i++
				) {
					const excludeType = filters.typeFilter.typeExcludes[i];
					for (let j = 0; j < t.type.length; j++) {
						const taskType = t.type[j];
						if (taskType === excludeType) {
							return false;
						}
					}
				}
			}
			return true;
		})
		.filter((t: Task) => {
			if (filters.impededFilter) {
				return t.impeded === filters.impededFilter.impededIs;
			}
			return true;
		});
	return tasks;
}

export async function updateTask(app: App, task: Task): Promise<void> {
	const file = app.vault.getFileByPath(task.path);
	if (file) {
		await app.fileManager.processFrontMatter(file, (fm) => {
			fm["status"] = task.status;
			fm["jira-id"] = task.jiraId;
			fm["impeded"] = task.impeded;
			fm["priority"] = task.priority;
			fm["branch"] = task.branch;
		});
	}
}

// The task that is currently active.
// A task is active if the focussed file is a task.
export function getActiveTask(app: App): Task | null {
	const activeFile = app.workspace.activeEditor?.file;
	let activeTask!: Task | null;
	if (activeFile) {
		if (getCategory(app, activeFile) == Category.Task) {
			activeTask = getTask(app, activeFile.path);
		}
	}
	return activeTask;
}

export function getTaskGroups(app: App): string[] {
	const tasks = getTasks(app, {
		statusFilter: undefined,
	});
	const seen = new Set<string>();
	const groups: string[] = [];
	for (const task of tasks) {
		if (!task) continue;
		for (const group of task.taskGroups ?? []) {
			const value = group?.trim();
			if (!value) continue;
			const key = value.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			groups.push(value);
		}
	}
	return groups.sort((a, b) => a.localeCompare(b));
}

export function getTaskGroupsForProject(app: App, projectName: string): string[] {
	const tasks = getTasks(app, {
		projectFilter: { projectIs: [projectName] },
		statusFilter: undefined,
	});
	const seen = new Set<string>();
	const groups: string[] = [];
	for (const task of tasks) {
		if (!task) continue;
		for (const group of task.taskGroups ?? []) {
			const value = group?.trim();
			if (!value) continue;
			const key = value.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			groups.push(value);
		}
	}
	return groups.sort((a, b) => a.localeCompare(b));
}

export function getTaskGroupForActiveFile(app: App): string | null {
	const activeTask = getActiveTask(app);
	return activeTask?.taskGroups?.[0]?.trim() || null;
}

export function isQuestionTaskName(taskName: string): boolean {
	return taskName.trim().endsWith("?");
}

export function isQuestionTask(task: Task): boolean {
	return (
		(task.type ?? []).includes(TaskType.QuestionTask) ||
		isQuestionTaskName(task.name)
	);
}

export function taskHasAnswer(app: App, taskFile: TFile): boolean {
	const answer =
		app.metadataCache.getFileCache(taskFile)?.frontmatter?.["answer"];
	return typeof answer === "string" && answer.trim().length > 0;
}

export async function promptForOptionalQuestionAnswer(
	app: App,
	taskName: string,
): Promise<string | null> {
	const { value } = await TextInputModal.show(app, {
		title: "Answer (Optional)",
		placeholder: `Provide an answer for '${taskName.trim()}' (or leave blank)...`,
	});
	const answer = value.trim();
	return answer.length > 0 ? answer : null;
}

export async function getTaskCreationDetails(
	app: App,
	taskName: string,
): Promise<{
	templateName: string;
	answer: string | null;
}> {
	if (!isQuestionTaskName(taskName)) {
		return { templateName: "Task", answer: null };
	}

	const answer = await promptForOptionalQuestionAnswer(app, taskName);
	return { templateName: "Question Task", answer };
}
