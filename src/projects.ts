import { App, parseFrontMatterStringArray, TFile } from "obsidian";
import { getTask } from "./tasks";
import {
	Category,
	getCategory,
	getFilesFromProjectsFolderWithCategory,
	getLinkTarget,
} from "./utilities";

export type Project = {
	name: string;
	path: string;
	context: Context;
	file: TFile;
	parents: Project[];
	id: string;
	jiraId: string;
	branch: string;
	ongoing: boolean;
	status: ProjectStatus;
	projectId: string;
	repoDirectoryName: string;
};

export type ProjectFilterCondition = {
	ongoingIs?: boolean;
	statusIs?: ProjectStatus[];
	statusIsNot?: ProjectStatus[];
};

export type ProjectFilters = {
	statusFilter?: Pick<ProjectFilterCondition, "statusIs">;
	ongoingFilter?: Pick<ProjectFilterCondition, "ongoingIs">;
	or?: ProjectFilterCondition[];
};

export function matchesFilter(
	project: Project,
	condition: ProjectFilterCondition,
): boolean {
	if (
		condition.ongoingIs !== undefined &&
		project.ongoing !== condition.ongoingIs
	) {
		return false;
	}
	if (condition.statusIs && !condition.statusIs.includes(project.status)) {
		return false;
	}
	if (
		condition.statusIsNot &&
		condition.statusIsNot.includes(project.status)
	) {
		return false;
	}
	return true;
}

export enum Context {
	Personal = "Personal",
	Work = "Work",
}

export enum ProjectStatus {
	ToDo = "01 - To Do",
	InProgress = "02 - In Progress",
	Done = "03 - Done",
	Abandoned = "04 - Abandoned",
	WontDo = "05 - Won't Do",
}

export const outstandingProjectTypes: ProjectStatus[] = [
	ProjectStatus.ToDo,
	ProjectStatus.InProgress,
];

export const closedProjectStatuses: ProjectStatus[] = [
	ProjectStatus.Done,
	ProjectStatus.Abandoned,
	ProjectStatus.WontDo,
];

// Rank projects for the standard picker ordering: active bands first, then
// alphabetical by name. Unknown/missing statuses sort last.
const PROJECT_STATUS_RANK: Record<ProjectStatus, number> = {
	[ProjectStatus.InProgress]: 0,
	[ProjectStatus.ToDo]: 1,
	[ProjectStatus.Done]: 2,
	[ProjectStatus.Abandoned]: 3,
	[ProjectStatus.WontDo]: 4,
};

export function compareProjects(a: Project, b: Project): number {
	const rankA = PROJECT_STATUS_RANK[a.status] ?? 5;
	const rankB = PROJECT_STATUS_RANK[b.status] ?? 5;
	if (rankA !== rankB) return rankA - rankB;
	return a.name.localeCompare(b.name);
}

// Fields matched independently by the picker, so a query must be satisfied
// within a single field rather than spanning across them.
export function getProjectSearchFields(project: Project): string[] {
	const fields = [
		project.context,
		project.name,
		project.jiraId,
		...(project.parents?.map((parent) => parent.name) ?? []),
	];
	if (project.status) {
		fields.push(project.status.replace(/^\d+ - /, ""));
	}
	return fields.filter(Boolean);
}

// Every project a file is associated with, using the same detection as
// getActiveProject: a project file is its own project, a task inherits its
// parents, and any other note resolves its `parents` frontmatter links.
export function getProjectsForFile(app: App, file: TFile): Project[] {
	switch (getCategory(app, file)) {
		case Category.Project:
			return [getProjectFromFile(app, file)];
		case Category.Task:
			return getTask(app, file.path)?.parents ?? [];
		default:
			return getProjectsFromLinkedParents(app, file);
	}
}

// The the project that is currently active.
// A project is active if the focussed file is a project, or if a task belonging to the project.
export function getActiveProject(app: App): Project | null {
	const activeFile = app.workspace.activeEditor?.file;
	return activeFile ? getProjectsForFile(app, activeFile)[0] ?? null : null;
}

function getProjectsFromLinkedParents(app: App, file: TFile): Project[] {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const links = parseFrontMatterStringArray(frontmatter, "parents") ?? [];
	const projects: Project[] = [];
	const seen = new Set<string>();
	for (const link of links) {
		const name = getLinkTarget(link);
		if (!name) continue;
		const linkedFile = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (!linkedFile || getCategory(app, linkedFile) !== Category.Project) {
			continue;
		}
		const project = getProjectFromFile(app, linkedFile);
		if (!seen.has(project.path)) {
			seen.add(project.path);
			projects.push(project);
		}
	}
	return projects;
}

// Get the ticket ID for the active file: the task's jira-id if present,
// otherwise the parent project's jira-id.
export function getRelatedTicketId(app: App): string | null {
	const activeFile = app.workspace.activeEditor?.file;
	if (!activeFile) return null;
	return getRelatedTicketIdForFile(app, activeFile);
}

// Get the ticket ID for a specific task or project file: the task's jira-id if
// present, otherwise the parent project's jira-id.
export function getRelatedTicketIdForFile(
	app: App,
	file: TFile,
): string | null {
	const category = getCategory(app, file);
	if (category === Category.Task) {
		const task = getTask(app, file.path);
		if (task?.jiraId) {
			return task.jiraId;
		}
		const project = task?.parents[0];
		if (project?.jiraId) {
			return project.jiraId;
		}
	} else if (category === Category.Project) {
		const project = getProjectFromFile(app, file);
		if (project?.jiraId) {
			return project.jiraId;
		}
	}

	// Any other file (e.g. a project note, meeting note, scratch note) inherits
	// its ticket ID from a parent project linked via `parents` frontmatter.
	// Pick the first parent project that actually has a jira-id, so a personal
	// project without a Linear ID listed first doesn't block a linked one.
	const parentProject = getProjectsForFile(app, file).find((p) => p.jiraId);
	return parentProject?.jiraId ?? null;
}

// Get a list of projects.
// A project is a file that includes a `categories` value of "[[Project]]"
export function getProjects(app: App, filter?: ProjectFilters): Project[] {
	let projects: Project[] = getFilesFromProjectsFolderWithCategory(app, "Project").map((f) => {
		return getProjectFromFile(app, f);
	});
	if (filter) {
		if (filter.statusFilter) {
			projects = projects.filter((p) =>
				matchesFilter(p, filter.statusFilter as ProjectFilterCondition),
			);
		}
		if (filter.ongoingFilter) {
			projects = projects.filter((p) =>
				matchesFilter(p, filter.ongoingFilter as ProjectFilterCondition),
			);
		}
		if (filter.or) {
			projects = projects.filter((p) =>
				filter.or!.some((condition) => matchesFilter(p, condition)),
			);
		}
	}
	return projects;
}

// Projects still worth working on: an outstanding status that isn't parked as
// ongoing, plus anything flagged ongoing regardless of status.
export function getOutstandingProjects(app: App): Project[] {
	return getProjects(app, {
		or: [
			{ statusIs: outstandingProjectTypes, ongoingIs: false },
			{ ongoingIs: true },
		],
	});
}

export function getProjectFromPath(app: App, path: string): Project | null {
	const file = app.vault.getFileByPath(path);
	if (file) {
		return getProjectFromFile(app, file);
	}
	return null;
}

export function getProjectFromFile(app: App, f: TFile): Project {
	const frontmatter = app.metadataCache.getFileCache(f)?.frontmatter;
	const context = f.path.startsWith("Projects/Work")
		? Context.Work
		: Context.Personal;
	const parents =
		frontmatter &&
		frontmatter["parents"]?.map((link: string) => {
			return getProjectFromLink(app, link, f.path);
		});
	const id = frontmatter && frontmatter["id"];
	const jiraId = frontmatter && frontmatter["jira-id"];
	const branch = frontmatter && frontmatter["branch"];
	const ongoing =
		frontmatter && frontmatter["ongoing"] === true ? true : false;
	const status = frontmatter && frontmatter["status"];
	const projectId = frontmatter && frontmatter["project-id"];
	const repoDirectoryName = frontmatter && frontmatter["repo-directory-name"];
	return {
		name: f.basename,
		path: f.path,
		context,
		file: f,
		parents,
		id,
		jiraId,
		branch,
		ongoing,
		status,
		projectId,
		repoDirectoryName,
	};
}

export function getProjectFromLink(
	app: App,
	link: string,
	path: string,
): Project | null {
	let project: Project | null = null;
	const cleanPath = link.replace(/^\[\[|\]\]$/g, "");
	const projectPath = app.metadataCache.getFirstLinkpathDest(cleanPath, path);
	if (projectPath) {
		project = getProjectFromPath(app, projectPath.path);
	}
	return project;
}

export async function updateProject(app: App, project: Project): Promise<void> {
	const file = app.vault.getFileByPath(project.path);
	if (file) {
		await app.fileManager.processFrontMatter(file, (fm) => {
			fm["status"] = project.status;
			fm["id"] = project.id;
			fm["jira-id"] = project.jiraId;
			fm["branch"] = project.branch;
			fm["ongoing"] = project.ongoing;
			fm["project-id"] = project.projectId;
			fm["repo-directory-name"] = project.repoDirectoryName;
		});
	}
}
