import { App, Notice, parseFrontMatterStringArray, TFile } from "obsidian";
import {
	projectNoteSelectorOptions,
	ProjectNoteChoice,
} from "src/choose-project-note-modal";
import { ConductorSelectorModal } from "src/conductor-selector-modal";
import { getAssociationsForFile } from "src/note-associations";
import { getLinkTarget, getNoteTitle, isFileCategory } from "src/utilities";

type TaskNotesField = "task-inputs" | "task-outputs";
type ProjectNoteItem = Extract<ProjectNoteChoice, { kind: "note" }>;

const FIELD_LABELS: Record<TaskNotesField, string> = {
	"task-inputs": "inputs",
	"task-outputs": "outputs",
};

export async function setTaskInputs(app: App): Promise<void> {
	await setTaskNotes(app, "task-inputs");
}

export async function setTaskOutputs(app: App): Promise<void> {
	await setTaskNotes(app, "task-outputs");
}

async function setTaskNotes(app: App, field: TaskNotesField): Promise<void> {
	const file = app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No note is open");
		return;
	}
	if (!isFileCategory(app, file, "Task")) {
		new Notice(
			"Set Task Inputs and Set Task Outputs are only available on task notes.",
		);
		return;
	}

	const associations = getAssociationsForFile(app, file);
	const options = projectNoteSelectorOptions(app, {
		includeCreate: false,
		associations,
	});
	const noteItems = options.items.filter(
		(item): item is ProjectNoteItem => item.kind === "note",
	);
	const selectedPaths = getSelectedNotePaths(app, file, field);
	const initialSelection = noteItems.filter((item) =>
		selectedPaths.has(item.file.path),
	);

	const label = FIELD_LABELS[field];
	const hasAssociations =
		associations.projects.length > 0 || associations.epics.length > 0;
	const chosen = await ConductorSelectorModal.showMulti<ProjectNoteChoice>(app, {
		...options,
		placeholder: `Select task ${label}...`,
		emptyText: hasAssociations
			? "No linked project notes found."
			: "No project notes found.",
		allowEmptySelection: true,
		initialSelection,
	});

	const selectedFiles = chosen
		.filter((item): item is ProjectNoteItem => item.kind === "note")
		.map((item) => item.file);

	await app.fileManager.processFrontMatter(file, (fm) => {
		fm[field] = selectedFiles.map((note) => `[[${note.basename}]]`);
	});

	const title = getNoteTitle(app, file);
	new Notice(
		selectedFiles.length
			? `Set ${label} for "${title}" (${selectedFiles.length})`
			: `Cleared ${label} for "${title}"`,
	);
}

function getSelectedNotePaths(
	app: App,
	file: TFile,
	field: TaskNotesField,
): Set<string> {
	const links =
		parseFrontMatterStringArray(
			app.metadataCache.getFileCache(file)?.frontmatter,
			field,
		) ?? [];
	const paths = new Set<string>();
	for (const link of links) {
		const name = getLinkTarget(link);
		if (!name) continue;
		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) paths.add(target.path);
	}
	return paths;
}
