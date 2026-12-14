import { App, Notice, TFile } from "obsidian";
import type { Epic } from "src/epics";
import { promptForOptionalEpic } from "src/choose-epic-modal";
import { promptForOptionalTaskGroup } from "src/choose-task-group-modal";
import { showProjectSelector } from "src/choose-project-modal";
import { TextInputModal, TextInputKeybinding } from "src/text-input-modal";
import {
	getProjects,
	getActiveProject,
	outstandingProjectTypes,
	Project,
	ProjectFilters,
	ProjectStatus,
} from "src/projects";
import {
	createNewTask,
	getTaskCreationDetails,
	Task,
	TaskStatus,
} from "src/tasks";

export type CreateTaskOptions = {
	open?: boolean;
	initialName?: string;
};

export const showCreateTaskFlow = async (
	app: App,
	options: CreateTaskOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const activeProject = getActiveProject(app);
	const filter: ProjectFilters = {
		or: [
			{
				ongoingIs: true,
				statusIsNot: [
					ProjectStatus.Done,
					ProjectStatus.Abandoned,
					ProjectStatus.WontDo,
				],
			},
			{ statusIs: outstandingProjectTypes },
		],
	};
	const projects = getProjects(app, filter);
	const project = await showProjectSelector(
		app,
		projects,
		activeProject?.name,
	);
	if (!project) return null;
	const epic = await promptForOptionalEpic(app, project.context);
	const taskGroup = await promptForOptionalTaskGroup(app);
	return await displayTaskNameInput(app, project, epic, taskGroup, open, options.initialName);
};

async function displayTaskNameInput(
	app: App,
	selectedProject: Project,
	epic: Epic | null,
	taskGroup: string | null,
	open: boolean,
	initialName?: string,
): Promise<TFile | null> {
	const keybindings: TextInputKeybinding[] = [
		{
			id: "shift-enter",
			commandText: "shift+↵",
			check: (e) => e.shiftKey && e.key === "Enter",
			instruction: "create task in background",
		},
		{
			id: "enter",
			commandText: "↵",
			check: (e) => e.key === "Enter",
			instruction: "create task",
		},
	];
	let lastCreated: TFile | null = null;
	await TextInputModal.show(app, {
		title: "Task Name",
		placeholder: `Enter task name for project '${selectedProject.name}'...`,
		value: initialName || undefined,
		keybindings,
		busyMessage: "Creating task…",
		// Keep the Task Name modal open with a spinner until the ID has been
		// minted and the note is ready, so the pause doesn't look like a failure.
		onSubmit: async (name, submitKeybinding) => {
			const { templateName, answer } = await getTaskCreationDetails(
				app,
				name,
			);
			let task: Task | null = null;
			try {
				task = await createNewTask(
					app,
					name,
					selectedProject,
					templateName,
					epic,
					taskGroup,
				);
			} catch (error) {
				console.error(error);
				new Notice(
					`Failed to create task [${name}]: ${error?.message ?? error}`,
				);
				return false;
			}
			if (!task) return false;

			await applyQuestionAnswerToTaskIfProvided(app, task.file, answer);
			new Notice(`New task [${task.name}] created...`);
			lastCreated = task.file;
			if (open) {
				switch (submitKeybinding) {
					case "enter":
						await app.workspace.getLeaf(false).openFile(task.file);
						break;
					case "shift-enter":
						break;
					default:
						console.error(
							`Unknown ConfirmationKeybinding type [${submitKeybinding}]`,
						);
						break;
				}
			}
			return true;
		},
	});
	return lastCreated;
}

async function applyQuestionAnswerToTaskIfProvided(
	app: App,
	taskFile: Parameters<App["vault"]["read"]>[0],
	answer: string | null,
): Promise<void> {
	if (!answer) return;

	await app.fileManager.processFrontMatter(taskFile, (fm) => {
		fm["answer"] = answer;
		fm["status"] = TaskStatus.Done;
	});
}
