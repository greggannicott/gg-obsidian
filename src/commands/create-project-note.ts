import {
	App,
	Editor,
	Notice,
	TFile,
	parseFrontMatterStringArray,
} from "obsidian";
import { showEpicSelectorSingle } from "src/choose-epic-modal";
import { showProjectSelector } from "src/choose-project-modal";
import { getEpicForActiveFile } from "src/epics";
import { TextInputModal } from "src/text-input-modal";
import {
	Context,
	getActiveProject,
	getProjectFromFile,
	getProjects,
	Project,
} from "src/projects";
import {
	createFileFromTemplate,
	getCategory,
	sanitizeFileName,
	vaultFileExists,
	Category,
} from "src/utilities";
import { TemplateVars } from "src/template-vars";
import {
	normalizeProjectNoteTitle,
	formatProjectNoteName,
} from "src/project-note-naming";
import { ConductorSelectorModal } from "src/conductor-selector-modal";

const PROJECT_NOTE_TYPES = [
	"General Project Note",
	"Agent Response",
	"Analysis",
	"Brainstorming Notes",
	"Code Sample",
	"Design Note",
	"Log Sample",
] as const;

type ProjectNoteType = (typeof PROJECT_NOTE_TYPES)[number];

const PROJECT_NOTE_TYPE_TAG = "project-note/type";
const PROJECT_NOTE_TYPE_GROUP_FIELD = "project-note-type-group";
const GROUP_ORDER = ["General", "Outcome", "Reference"];
const GROUP_LABELS: Record<string, string> = { Outcome: "Outcomes" };

// Only used when a type note is missing or has no group set. The vault's type
// notes are the source of truth, as they are for the project-note bases.
const FALLBACK_GROUPS: Record<ProjectNoteType, string> = {
	"General Project Note": "General",
	"Agent Response": "Reference",
	Analysis: "Outcome",
	"Brainstorming Notes": "Outcome",
	"Code Sample": "Reference",
	"Design Note": "Outcome",
	"Log Sample": "Reference",
};

function getProjectNoteTypeGroup(
	app: App,
	noteType: ProjectNoteType,
): string {
	for (const file of app.vault.getMarkdownFiles()) {
		if (file.basename !== noteType || file.path.startsWith("_templates/")) {
			continue;
		}
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		const tags = parseFrontMatterStringArray(frontmatter, "tags") ?? [];
		if (
			!tags.some((tag) => tag.replace(/^#/, "") === PROJECT_NOTE_TYPE_TAG)
		) {
			continue;
		}
		const group = frontmatter?.[PROJECT_NOTE_TYPE_GROUP_FIELD];
		if (typeof group === "string" && group.trim()) return group.trim();
		break;
	}
	return FALLBACK_GROUPS[noteType];
}

type NoteContentContext = {
	language: string | null;
	content: string;
};

export type CreateProjectNoteOptions = {
	openCreated?: boolean;
	selectedText?: string;
	initialTitle?: string;
};

export async function createProjectNote(
	app: App,
	options: CreateProjectNoteOptions = {},
): Promise<TFile | null> {
	const editor = app.workspace.activeEditor?.editor;
	const selectedText = options.selectedText ?? editor?.getSelection() ?? "";
	const activeProject = getProjectForActiveFile(app);
	const inferredEpic = getEpicForActiveFile(app);

	const project = await chooseProject(app, activeProject);
	if (!project) return null;

	// Always ask, pre-filled from the active note; the picker has an explicit
	// "No epic" row, so skipping doesn't depend on pressing Esc.
	const epic = await showEpicSelectorSingle(app, inferredEpic);

	const noteType = await chooseProjectNoteType(app);
	if (!noteType) return null;

	const titleResult = await TextInputModal.show(app, {
		title: "Project Note Title",
		placeholder: `Enter a title for '${project.name}'...`,
		value: options.initialTitle || selectedText || undefined,
		preview: (value) => {
			const name = formatProjectNoteName(
				sanitizeFileName(value),
				project.id,
			);
			return name
				? `Saved as: ${name}.md`
				: project.id
					? `Saved as: Project Note - ${project.id} - .md`
					: "Saved as: Project Note - .md";
		},
	});
	if (titleResult.cancelled) return null;

	const title = normalizeProjectNoteTitle(sanitizeFileName(titleResult.value));
	if (!title) {
		new Notice("A project note title is required.");
		return null;
	}

	const requiresContent =
		noteType === "Code Sample" ||
		noteType === "Log Sample" ||
		noteType === "Agent Response";
	const noteContentContext = requiresContent
		? await gatherNoteContentContext(app, noteType)
		: null;
	if (requiresContent && noteContentContext === null) return null;

	const filePath = getUniqueProjectNotePath(
		app,
		project.context,
		title,
		project.id,
	);
	const templateVars = buildTemplateVars({
		project,
		noteType,
		title,
		selectedText,
		noteContentContext,
	});

	let note: TFile | null;
	try {
		note = await createFileFromTemplate(
			app,
			filePath,
			`Project Notes/${noteType}`,
			templateVars,
		);
	} catch (error) {
		console.error(error);
		new Notice(
			`Failed to create project note [${title}]: ${error?.message ?? error}`,
		);
		return null;
	}
	if (!note) {
		new Notice(`Project note template not found for ${noteType}.`);
		return null;
	}

	await app.fileManager.processFrontMatter(note, (frontmatter) => {
		frontmatter.categories = ["[[Project Note]]"];
		frontmatter.type = [`[[${noteType}]]`];
		frontmatter.parents = [`[[${project.name}]]`];
		if (epic) {
			frontmatter.epic = [`[[${epic.name}]]`];
		}
	});

	if (options.openCreated !== false) {
		await app.workspace.getLeaf(false).openFile(note);
	}

	return note;
}

// The vocabulary a `Project Notes/*` template can reference. Keys with no
// value are omitted so the placeholder stays literal, matching the
// unknown-name behaviour.
function buildTemplateVars(input: {
	project: Project;
	noteType: ProjectNoteType;
	title: string;
	selectedText: string;
	noteContentContext: NoteContentContext | null;
}): TemplateVars {
	const { project, noteType, title, selectedText } = input;
	const vars: TemplateVars = {
		title,
		// Kept for template compatibility now that no link is inserted;
		// defaults to the title.
		link_text: title,
		project: project.name,
		project_path: project.path,
		context: project.context,
		note_type: noteType,
	};

	// No selection means the value was never collected, so it stays literal.
	if (selectedText) vars.selected_text = selectedText;

	// Content and language were explicitly submitted, so an empty string here
	// is a real value and should substitute to nothing rather than survive
	// as a literal placeholder in the note.
	if (input.noteContentContext) {
		const { language, content } = input.noteContentContext;
		if (language !== null) vars.language = language;
		vars.content = content;
	}

	const optional: Array<[string, string | undefined | null]> = [
		["jira_id", project.jiraId],
		["branch", project.branch],
		["project_id", project.projectId],
		["repo_directory_name", project.repoDirectoryName],
		["status", project.status],
		["ongoing", project.ongoing ? "true" : null],
	];
	for (const [key, value] of optional) {
		if (value) vars[key] = value;
	}

	return vars;
}

function getProjectForActiveFile(app: App): Project | null {
	const activeProject = getActiveProject(app);
	if (activeProject) return activeProject;

	const file = app.workspace.activeEditor?.file;
	if (!file) return null;
	const parent = app.metadataCache.getFileCache(file)?.frontmatter?.parents;
	const link = Array.isArray(parent) ? parent[0] : parent;
	if (typeof link !== "string") return null;
	const linkedFile = app.metadataCache.getFirstLinkpathDest(
		link.replace(/^\[\[|\]\]$/g, "").split("|")[0],
		file.path,
	);
	return linkedFile && getCategory(app, linkedFile) === Category.Project
		? getProjectFromFile(app, linkedFile)
		: null;
}

function chooseProject(
	app: App,
	activeProject: Project | null,
): Promise<Project | null> {
	return showProjectSelector(
		app,
		getProjects(app),
		activeProject?.name,
	);
}

function chooseProjectNoteType(app: App): Promise<ProjectNoteType | null> {
	return ConductorSelectorModal.show(app, {
		items: [...PROJECT_NOTE_TYPES],
		placeholder: "Select a project note type...",
		getText: (noteType) => noteType,
		getSubtext: (noteType) =>
			noteType === "Design Note"
				? "Prescriptive"
				: noteType === "Analysis"
					? "Descriptive"
					: noteType === "Brainstorming Notes"
						? "Exploratory"
						: null,
		groupings: [
			{
				id: "kind",
				label: "By kind",
				buildGroups: (items) => {
					const buckets = new Map<string, ProjectNoteType[]>();
					for (const item of items) {
						const group = getProjectNoteTypeGroup(app, item);
						if (!buckets.has(group)) buckets.set(group, []);
						buckets.get(group)!.push(item);
					}

					const result: { header: string; items: ProjectNoteType[] }[] = [];
					for (const group of GROUP_ORDER) {
						const bucket = buckets.get(group);
						if (!bucket?.length) continue;
						result.push({
							header: GROUP_LABELS[group] ?? group,
							items: bucket.sort((a, b) => a.localeCompare(b)),
						});
						buckets.delete(group);
					}
					for (const [group, bucket] of [...buckets.entries()].sort(
						([a], [b]) => a.localeCompare(b),
					)) {
						result.push({
							header: GROUP_LABELS[group] ?? group,
							items: bucket.sort((a, b) => a.localeCompare(b)),
						});
					}
					return result;
				},
			},
		],
	});
}

function getUniqueProjectNotePath(
	app: App,
	context: Context,
	title: string,
	projectId?: string,
): string {
	const directory = `Projects/${context}`;
	const baseName = formatProjectNoteName(title, projectId);
	let suffix = 1;
	let path = `${directory}/${baseName}.md`;

	while (vaultFileExists(app, path)) {
		suffix += 1;
		path = `${directory}/${baseName} ${suffix}.md`;
	}

	return path;
}

// Exported so the insert flow can build the same wikilink.
export function createProjectNoteLink(note: TFile, displayText: string): string {
	return displayText === ""
		? `[[${note.basename}]]`
		: `[[${note.basename}|${displayText}]]`;
}

// Exported so the insert flow can reuse the original insertion semantics.
export function insertProjectNoteLink(
	editor: Editor,
	link: string,
	hasSelection: boolean,
): void {
	if (hasSelection) {
		editor.replaceSelection(link);
	} else {
		editor.replaceRange(link, editor.getCursor());
	}
}

async function gatherNoteContentContext(
	app: App,
	noteType: ProjectNoteType,
): Promise<NoteContentContext | null> {
	let language: string | null = null;
	if (noteType === "Code Sample") {
		language = await chooseCodeLanguage(app);
		// Cancelling the language picker cancels the whole flow, the same as
		// cancelling the content prompt does.
		if (language === null) return null;
	}
	const clipboardText = await readClipboardText();
	const result = await TextInputModal.show(app, {
		title: "Content",
		placeholder:
			noteType === "Code Sample"
				? "Paste your code..."
				: `Paste ${noteType.toLowerCase()} content...`,
		value: clipboardText || undefined,
		multiline: true,
	});
	if (result.cancelled) return null;

	return { language, content: result.value };
}

async function chooseCodeLanguage(app: App): Promise<string | null> {
	return ConductorSelectorModal.show(app, {
		items: getCodeBlockLanguages(),
		placeholder: "Select a programming language...",
		getText: (language) => language,
	});
}

type CodeMirrorModeInfo = {
	name?: unknown;
	mode?: unknown;
	alias?: unknown;
};

function getCodeBlockLanguages(): string[] {
	const codeMirror = (
		window as unknown as { CodeMirror?: { modeInfo?: CodeMirrorModeInfo[] } }
	).CodeMirror;
	const modeInfo = codeMirror?.modeInfo;
	if (!Array.isArray(modeInfo)) return [];

	const languages = new Set<string>();
	for (const mode of modeInfo) {
		if (typeof mode.name === "string" && mode.name.length > 0) {
			languages.add(mode.name);
		}
		if (typeof mode.mode === "string" && mode.mode.length > 0) {
			languages.add(mode.mode);
		}
		if (Array.isArray(mode.alias)) {
			for (const alias of mode.alias) {
				if (typeof alias === "string" && alias.length > 0) {
					languages.add(alias);
				}
			}
		}
	}
	return [...languages].sort();
}

async function readClipboardText(): Promise<string> {
	try {
		return await navigator.clipboard.readText();
	} catch {
		return "";
	}
}
