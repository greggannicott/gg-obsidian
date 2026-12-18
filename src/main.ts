import { Plugin, Notice } from "obsidian";

import { checkBffStatus, configureBff } from "./bff";
import {
	createNewTasksFromCheckboxes,
} from "./commands/create-tasks-from-checkboxes";
import { createNewNotesFromBullets } from "./commands/create-notes-from-bullets";
import { createNewInboxNote } from "./commands/create-new-inbox-note";
import {
	createTaskFromNote,
	isNoteTaskCreatable,
} from "./commands/create-task-from-note";
import { openInboxNote } from "./commands/open-inbox-note";
import { openTomorrowsDailyNote } from "./commands/open-tomorrows-daily-note";
import { viewTasksOverview } from "./commands/view-tasks-overview";
import { viewInbox } from "./commands/view-inbox";
import { viewMusicCollection } from "./commands/view-music-collection";
import { viewMusicListeningBacklog } from "./commands/view-music-listening-backlog";
import { viewTasksCreatedToday } from "./commands/view-tasks-created-today";
import { createQuote, createQuoteUsingCurrentNoteAsSource } from "./commands/create-quote";
import { createNote } from "./commands/create-note";
import { createMeeting } from "./commands/create-meeting";
import { createEpic } from "./commands/create-epic";
import { createSongNote } from "./commands/create-song-note";
import { createYouTubeVideoNote } from "./commands/create-youtube-video-note";
import { createYouTubeVideoNoteFromLiked } from "./commands/create-youtube-video-note-from-liked";
import { openGeneralRotationPlaylistNote } from "./commands/create-song-note-from-general-rotation";
import {
	convertNoteToSong,
	isNoteConvertibleToSong,
} from "./commands/convert-note-to-song";
import {
	convertNoteToTask,
	isNoteConvertible,
} from "./commands/convert-note-to-task";
import {
	convertJournalNoteToExperimentJournalNote,
	isJournalNoteConvertibleToExperiment,
} from "./commands/convert-journal-note-to-experiment-journal-note";
import {
	convertJournalNoteToEpicJournalNote,
	isJournalNoteConvertibleToEpic,
} from "./commands/convert-journal-note-to-epic-journal-note";
import { showCreateTaskFlow } from "./commands/create-task";
import {
	setActiveTaskStatus,
	setActiveProjectStatus,
} from "./commands/set-status";
import { setActiveTaskPriority } from "./commands/set-priority";
import { setActiveTaskSize } from "./commands/set-size";
import { assignEpicToActiveTask } from "./commands/assign-epic-to-task";
import { assignTaskGroupToActiveTask } from "./commands/assign-task-group-to-task";
import { touchTask } from "./commands/touch-task";
import { insertTaskLinks } from "./commands/insert-task-links";
import { insertProjectLink } from "./commands/insert-project-link";
import { insertInboxLink } from "./commands/insert-inbox-link";
import { insertRecentlyCreatedNote } from "./commands/insert-recently-created-note";
import { insertExperiment } from "./commands/insert-experiment";
import { insertLinkByTopic } from "./commands/insert-link-by-topic";
import { createJournalNoteForExperiment } from "./commands/create-journal-note-for-experiment";
import { createJournalNoteForProblem } from "./commands/create-journal-note-for-problem";
import { createJournalNoteForEpic } from "./commands/create-journal-note-for-epic";
import { createJournalNote } from "./commands/create-journal-note";
import { openNoteByTopic } from "./commands/open-note-by-topic";
import { openTopic } from "./commands/open-topic";
import { insertLinkByCategory } from "./commands/insert-link-by-category";
import { openNoteByCategory } from "./commands/open-link-by-category";
import { runOpenOrCreateNote } from "./commands/open-or-create-note";
import {
	openRandom,
	openRandomAnything,
	repeatLastOpenRandom,
} from "./commands/open-random";
import { addRun } from "./commands/add-run";
import { createProject } from "./commands/create-project";
import { createProjectNote } from "./commands/create-project-note";
import { insertProjectNote } from "./commands/insert-project-note";
import { showAddListen } from "./commands/add-listen";
import { showAddViewing } from "./commands/add-viewing";
import { showAddToBacklog } from "./commands/add-to-backlog";
import { showRateCurrentNote } from "./commands/rate-current-note";
import { showSetDescriptionForCurrentNote } from "./commands/set-description";
import {
	setTaskInputs,
	setTaskOutputs,
} from "./commands/set-task-notes";
import { answerQuestion } from "./commands/answer-question";
import {
	setForFocusingToTrue,
	toggleForFocusing,
} from "./commands/for-focusing";
import {
	setGrowingToTrue,
	toggleGrowing,
} from "./commands/growing";
import { chooseRandomMusicReleaseForHyperfocus } from "./commands/choose-random-music-release-for-hyperfocus";
import { markNoteAsConsumed } from "./commands/mark-note-as-consumed";
import { showAddToRotation } from "./commands/add-to-rotation";
import { openMusicRelease } from "./commands/open-music-release";
import { openMusicReleaseFromListeningBacklog } from "./commands/open-music-release-from-listening-backlog";
import { openMusicReleaseInRotation } from "./commands/open-music-release-in-rotation";
import { openRecentListen } from "./commands/open-recent-listen";
import { openMovie } from "./commands/open-movie";
import { openArtist } from "./commands/open-artist";
import { copyArtistAndReleaseName } from "./commands/copy-artist-and-release-name";
import { isActiveFileMusicRelease, getRateableRelease } from "./music-release";
import { hasUnresolvedBacklogItems, markBacklogItemsSkipped } from "./backlog";
import {
	isTaskImpedeable,
	isTaskUnimpedeable,
	impedeActiveTask,
	unimpeadeActiveTask,
} from "./commands/impede-task";
import {
	openProject,
	openOutstandingProject,
	openParentProject,
} from "./commands/open-project";
import {
	openTask,
	openInProgressTask,
	openTaskFromAnyProject,
	openRecentlyCreatedTask,
	openTaskFromAnOutstandingProject,
	openInProgressTaskFromInProgressProject,
} from "./commands/open-task";
import {
	copyRelatedLinearId,
	copyRelatedLinearURL,
} from "./commands/jira";
import { openRelatedLinearTicket } from "./commands/linear";
import { TaskStatus, TaskPriority } from "./tasks";
import { ProjectStatus } from "./projects";
import {
	addTag,
	hasActiveFileTag,
	isActiveFileCategory,
	removeTag,
	toggleTag,
	isActiveFileProject,
	isActiveFileTask,
} from "./utilities";
import { INBOX_TRIAGE_VIEW_TYPE, InboxTriageView } from "./base-views/inbox-triage";
import {
	JOURNAL_TRIAGE_VIEW_TYPE,
	JournalTriageView,
} from "./base-views/journal-triage";
import { createFileMenuHandler } from "./events/file-menu";
import { createFilesMenuHandler } from "./events/files-menu";
import { registerClosedLinkStrikethrough } from "./events/strikethrough-closed-links";
import { registerInsertLinkSuggest } from "./insert-link-suggest";
import { trackTableSelections } from "./editor-utils";
import { registerNoteContextPanel } from "./note-context-panel/register";
import { GgSettingsTab } from "./settings-tab";

interface ConductorSettings {
	linearBaseUrl?: string;
	bffUrl?: string;
	lastOpenRandomOption?: string;
}

const DEFAULT_SETTINGS: ConductorSettings = {
	linearBaseUrl: "https://linear.app/precisely",
	bffUrl: "http://localhost:8082",
};

export default class ConductorObsidian extends Plugin {
	settings: ConductorSettings;
	private bffStatusEl: HTMLElement | null = null;

	async onload() {
		await this.loadSettings();
		configureBff(this.settings.bffUrl);
		this.setupBffStatusIndicator();
		this.addSettingTab(new GgSettingsTab(this.app, this));

		this.addCommand({
			id: "open-project",
			name: "Open Project",
			callback: () => openProject(this.app),
		});

		this.addCommand({
			id: "open-outstanding-project",
			name: "Open an Outstanding Project",
			callback: () => openOutstandingProject(this.app),
		});

		this.addCommand({
			id: "open-task",
			name: "Open Task",
			callback: () => openTask(this.app),
		});

		this.addCommand({
			id: "open-in-progress-task",
			name: "Open an In Progress Task",
			callback: () => openInProgressTask(this.app),
		});

		this.addCommand({
			id: "open-task-from-any-project",
			name: "Open Task From Any Project",
			callback: () => openTaskFromAnyProject(this.app),
		});

		this.addCommand({
			id: "open-recently-created-task",
			name: "Open Recently Created Task",
			callback: () => openRecentlyCreatedTask(this.app),
		});

		this.addCommand({
			id: "open-task-from-an-outstanding-project",
			name: "Open Task From an Outstanding Project",
			callback: () => openTaskFromAnOutstandingProject(this.app),
		});

		this.addCommand({
			id: "open-in-progress-task-from-an-in-progress-project",
			name: "Open In Progress Task From an In Progress Project",
			callback: () => openInProgressTaskFromInProgressProject(this.app),
		});

		this.addCommand({
			id: "open-parent",
			name: "Open Parent Project",
			callback: () => openParentProject(this.app),
		});

		this.addCommand({
			id: "create-new-task",
			name: "Create New Task",
			callback: () => void showCreateTaskFlow(this.app),
		});

		this.addCommand({
			id: "create-project",
			name: "Create New Project",
			callback: () => void createProject(this.app),
		});

		this.addCommand({
			id: "create-project-note",
			name: "Create New Project Note",
			callback: () => void createProjectNote(this.app),
		});

		this.addCommand({
			id: "insert-project-note",
			name: "Insert Project Note",
			callback: () => void insertProjectNote(this.app),
		});

		this.addCheckedCommand(
			"set-task-to-todo",
			"Set Task Status to '⭕ 01 - To Do'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskStatus(this.app, TaskStatus.ToDo),
		);

		this.addCheckedCommand(
			"set-task-to-in-progress",
			"Set Task Status to '🔄 02 - In Progress'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskStatus(this.app, TaskStatus.InProgress),
		);

		this.addCheckedCommand(
			"set-task-to-doing",
			"Set Task Status to '🔄 02 - Doing'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskStatus(this.app, TaskStatus.InProgress),
		);

		this.addCheckedCommand(
			"set-task-to-done",
			"Set Task Status to '✅ 03 - Done'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskStatus(this.app, TaskStatus.Done),
		);

		this.addCheckedCommand(
			"set-task-to-abandoned",
			"Set Task Status to '❌ 04 - Abandoned'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskStatus(this.app, TaskStatus.Abandoned),
		);

		this.addCheckedCommand(
			"set-task-to-wont-do",
			"Set Task Status to '🙅🏼‍♂️ 05 - Won't Do'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskStatus(this.app, TaskStatus.WontDo),
		);

		this.addCheckedCommand(
			"set-project-to-todo",
			"Set Project Status to '⭕ 01 - To Do'",
			() => isActiveFileProject(this.app),
			() => setActiveProjectStatus(this.app, ProjectStatus.ToDo),
		);

		this.addCheckedCommand(
			"set-project-to-in-progress",
			"Set Project Status to '🔄 02 - In Progress'",
			() => isActiveFileProject(this.app),
			() => setActiveProjectStatus(this.app, ProjectStatus.InProgress),
		);

		this.addCheckedCommand(
			"set-project-to-doing",
			"Set Project Status to '🔄 02 - Doing'",
			() => isActiveFileProject(this.app),
			() => setActiveProjectStatus(this.app, ProjectStatus.InProgress),
		);

		this.addCheckedCommand(
			"set-project-to-done",
			"Set Project Status to '✅ 03 - Done'",
			() => isActiveFileProject(this.app),
			() => setActiveProjectStatus(this.app, ProjectStatus.Done),
		);

		this.addCheckedCommand(
			"set-project-to-abandoned",
			"Set Project Status to '❌ 04 - Abandoned'",
			() => isActiveFileProject(this.app),
			() => setActiveProjectStatus(this.app, ProjectStatus.Abandoned),
		);

		this.addCheckedCommand(
			"set-project-to-wont-do",
			"Set Project Status to '🙅🏼‍♂️ 05 - Won't Do'",
			() => isActiveFileProject(this.app),
			() => setActiveProjectStatus(this.app, ProjectStatus.WontDo),
		);

		this.addCheckedCommand(
			"impede-task",
			"Impede Task",
			() => isTaskImpedeable(this.app),
			() => void impedeActiveTask(this.app),
		);

		this.addCheckedCommand(
			"unimpede-task",
			"Unimpede Task",
			() => isTaskUnimpedeable(this.app),
			() => void unimpeadeActiveTask(this.app),
		);

		this.addCommand({
			id: "create-tasks-from-checkboxes",
			name: "Create New Tasks from Checkboxes",
			callback: () => void createNewTasksFromCheckboxes(this.app),
		});

		this.addCommand({
			id: "create-notes-from-bullets",
			name: "Create New Notes from Bullets",
			callback: () => void createNewNotesFromBullets(this.app),
		});

		this.addCommand({
			id: "create-new-inbox-note",
			name: "Create New Inbox Note",
			hotkeys: [
				{
					modifiers: ["Mod", "Ctrl", "Alt", "Shift"],
					key: "I",
				},
			],
			callback: () => void createNewInboxNote(this.app),
		});

		this.addCheckedCommand(
			"set-task-to-high-priority",
			"Set Task Priority to '🔴 01 - High'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskPriority(this.app, TaskPriority.High),
		);

		this.addCheckedCommand(
			"set-task-to-medium-priority",
			"Set Task Priority to '🟡 02 - Medium'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskPriority(this.app, TaskPriority.Medium),
		);

		this.addCheckedCommand(
			"set-task-to-low-priority",
			"Set Task Priority to '🟢 03 - Low'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskPriority(this.app, TaskPriority.Low),
		);

		this.addCheckedCommand(
			"set-task-to-quick-win-size",
			"Set Task Size to '🔵 1 - Quick win'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskSize(this.app, 1),
		);

		this.addCheckedCommand(
			"set-task-to-medium-size",
			"Set Task Size to '🟠 2 - Medium'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskSize(this.app, 2),
		);

		this.addCheckedCommand(
			"set-task-to-weekend-project-size",
			"Set Task Size to '🟣 3 - Weekend project'",
			() => isActiveFileTask(this.app),
			() => setActiveTaskSize(this.app, 3),
		);

		this.addCheckedCommand(
			"assign-epic-to-task",
			"Assign Epic to Task",
			() => isActiveFileTask(this.app),
			() => void assignEpicToActiveTask(this.app),
		);

		this.addCheckedCommand(
			"assign-task-group-to-task",
			"Assign Task Group to Task",
			() => isActiveFileTask(this.app),
			() => void assignTaskGroupToActiveTask(this.app),
		);

		for (const tagName of ["inbox", "reflected", "review", "requires-thought"]) {
			this.addActiveFileTagCommands(tagName);
		}

		this.addCheckedCommand(
			"add-details-migrated-tag",
			"Add #details-migrated Tag",
			() =>
				isActiveFileCategory(
					this.app,
					"Music Release",
					"Artist",
					"Label",
				) && !hasActiveFileTag(this.app, "details-migrated"),
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file) addTag(this.app, file, "details-migrated");
			},
		);

		this.addCheckedCommand(
			"add-reason-done-tag",
			"Add #reason-done Tag",
			() =>
				isActiveFileCategory(
					this.app,
					"Music Release",
					"Artist",
					"Label",
				) && !hasActiveFileTag(this.app, "reason-done"),
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file) addTag(this.app, file, "reason-done");
			},
		);

		this.addCommand({
			id: "open-related-linear-ticket",
			name: "Open Related Linear Ticket",
			callback: () =>
				openRelatedLinearTicket(this.app, this.settings.linearBaseUrl),
		});

		this.addCommand({
			id: "copy-related-linear-id",
			name: "Copy Related Linear ID",
			callback: () => copyRelatedLinearId(this.app),
		});

		this.addCommand({
			id: "copy-related-linear-url",
			name: "Copy Related Linear URL",
			callback: () =>
				copyRelatedLinearURL(this.app, this.settings.linearBaseUrl),
		});

		this.addCommand({
			id: "create-quote",
			name: "Create New Quote",
			callback: () => void createQuote(this.app),
		});

		this.addCommand({
			id: "create-note",
			name: "Create Note...",
			callback: () => void createNote(this.app, "palette"),
		});

		this.addCommand({
			id: "open-or-create-note",
			name: "Open/Create Note...",
			callback: () => void runOpenOrCreateNote(this.app, "open"),
		});

		this.addCommand({
			id: "create-quote-using-current-note-as-source",
			name: "Create New Quote Using Current Note as Source",
			callback: () => void createQuoteUsingCurrentNoteAsSource(this.app),
		});

		this.addCommand({
			id: "create-meeting",
			name: "Create New Meeting",
			callback: () => void createMeeting(this.app),
		});

		this.addCommand({
			id: "create-epic",
			name: "Create New Epic",
			callback: () => void createEpic(this.app),
		});

		this.addCommand({
			id: "create-song-note",
			name: "Create Song Note",
			callback: () => void createSongNote(this.app),
		});

		this.addCommand({
			id: "create-youtube-video-note",
			name: "Create YouTube Video Note",
			callback: () => void createYouTubeVideoNote(this.app),
		});
		this.addCommand({
			id: "create-youtube-video-note-from-liked",
			name: "Create YouTube Video Note from Liked Videos",
			callback: () => void createYouTubeVideoNoteFromLiked(this.app),
		});

		this.addCommand({
			id: "open-general-rotation-playlist-note",
			name: "Open General Rotation Playlist Note",
			callback: () => void openGeneralRotationPlaylistNote(this.app),
		});

		this.addCheckedCommand(
			"convert-note-to-song",
			"Convert to Song Note",
			() => {
				const file = this.app.workspace.getActiveFile();
				return Boolean(file && isNoteConvertibleToSong(this.app, file));
			},
			() => void convertNoteToSong(this.app),
		);

		this.addCommand({
			id: "add-listen",
			name: "Record Listen",
			callback: () => void showAddListen(this.app),
		});

		this.addCommand({
			id: "add-viewing",
			name: "Record Viewing",
			callback: () => void showAddViewing(this.app),
		});

		this.addCommand({
			id: "add-to-backlog",
			name: "Add to Listening Backlog",
			callback: () => void showAddToBacklog(this.app),
		});

		this.addCommand({
			id: "rate-current-note",
			name: "Rate Current Note",
			callback: () => void showRateCurrentNote(this.app),
		});

		this.addCommand({
			id: "set-description-for-current-note",
			name: "Set Description for Current Note",
			callback: () => void showSetDescriptionForCurrentNote(this.app),
		});

		this.addCheckedCommand(
			"set-task-inputs",
			"Set Task Inputs",
			() => isActiveFileTask(this.app),
			() => void setTaskInputs(this.app),
		);

		this.addCheckedCommand(
			"set-task-outputs",
			"Set Task Outputs",
			() => isActiveFileTask(this.app),
			() => void setTaskOutputs(this.app),
		);

		this.addCheckedCommand(
			"set-for-focusing-to-true",
			"Set 'For Focusing' to True",
			() => isActiveFileMusicRelease(this.app),
			() => void setForFocusingToTrue(this.app),
		);

		this.addCheckedCommand(
			"toggle-grower",
			"Toggle 'Grower'",
			() => !!getRateableRelease(this.app, this.app.workspace.activeEditor?.file as any),
			() => void toggleGrowing(this.app),
		);

		this.addCheckedCommand(
			"set-grower-to-true",
			"Set 'Grower' to True",
			() => !!getRateableRelease(this.app, this.app.workspace.activeEditor?.file as any),
			() => void setGrowingToTrue(this.app),
		);

		this.addCommand({
			id: "choose-random-music-release-for-hyperfocus",
			name: "Choose Random Music Release for Hyperfocus",
			callback: () =>
				void chooseRandomMusicReleaseForHyperfocus(this.app),
		});

		this.addCheckedCommand(
			"mark-note-as-consumed",
			"Mark Note as Consumed",
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (!file) return false;
				const frontmatter =
					this.app.metadataCache.getFileCache(file)?.frontmatter;
				return Boolean(
					frontmatter &&
						Object.prototype.hasOwnProperty.call(
							frontmatter,
							"consumed",
						),
				);
			},
			() => void markNoteAsConsumed(this.app),
		);

		this.addCommand({
			id: "add-to-rotation",
			name: "Add to Rotation",
			callback: () => void showAddToRotation(this.app),
		});

		this.addCommand({
			id: "open-music-release",
			name: "Open Music Release",
			callback: () => void openMusicRelease(this.app),
		});

		this.addCommand({
			id: "open-music-release-from-listening-backlog",
			name: "Open Music Release from Listening Backlog",
			callback: () => void openMusicReleaseFromListeningBacklog(this.app),
		});

		this.addCommand({
			id: "open-music-release-in-rotation",
			name: "Open Music Release In Rotation",
			callback: () => void openMusicReleaseInRotation(this.app),
		});

		this.addCommand({
			id: "open-recent-listen",
			name: "Open Recent Listen",
			callback: () => void openRecentListen(this.app),
		});

		this.addCommand({
			id: "open-movie",
			name: "Open Movie",
			callback: () => void openMovie(this.app),
		});

		this.addCommand({
			id: "open-artist",
			name: "Open Artist",
			callback: () => void openArtist(this.app),
		});

		this.addCheckedCommand(
			"copy-artist-and-release-name",
			"Copy Artist and Release Name",
			() => isActiveFileMusicRelease(this.app),
			() => void copyArtistAndReleaseName(this.app),
		);

		this.addCheckedCommand(
			"skip-backlog-items",
			"Skip Backlog Items",
			() => {
				const file = this.app.workspace.activeEditor?.file;
				return Boolean(
					file &&
						isActiveFileMusicRelease(this.app) &&
						hasUnresolvedBacklogItems(this.app, file.basename),
				);
			},
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file) {
					void markBacklogItemsSkipped(
						this.app,
						file.basename,
					).then((count) => {
						new Notice(`Marked ${count} backlog item(s) as skipped`);
					});
				}
			},
		);

		this.addCommand({
			id: "add-run",
			name: "Add Run",
			callback: () => void addRun(this.app),
		});

		this.addCheckedCommand(
			"convert-note-to-task",
			"Convert Note to Task",
			() => {
				const file = this.app.workspace.activeEditor?.file;
				return Boolean(file && isNoteConvertible(this.app, file));
			},
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file) void convertNoteToTask(this.app, file);
			},
		);

		this.addCheckedCommand(
			"create-task-from-note",
			"Create New Task from Note",
			() => {
				const file = this.app.workspace.activeEditor?.file;
				return Boolean(file && isNoteTaskCreatable(this.app, file));
			},
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file) void createTaskFromNote(this.app, file);
			},
		);

		this.addCheckedCommand(
			"convert-journal-note-to-experiment-journal-note",
			"Convert Journal Note to Experiment Journal Note",
			() => {
				const file = this.app.workspace.activeEditor?.file;
				return Boolean(
					file &&
						isJournalNoteConvertibleToExperiment(this.app, file),
				);
			},
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file)
					void convertJournalNoteToExperimentJournalNote(
						this.app,
						file,
					);
			},
		);

		this.addCheckedCommand(
			"convert-journal-note-to-epic-journal-note",
			"Convert Journal Note to Epic Journal Note",
			() => {
				const file = this.app.workspace.activeEditor?.file;
				return Boolean(
					file && isJournalNoteConvertibleToEpic(this.app, file),
				);
			},
			() => {
				const file = this.app.workspace.activeEditor?.file;
				if (file)
					void convertJournalNoteToEpicJournalNote(this.app, file);
			},
		);

		this.addCheckedCommand(
			"touch-task",
			"Touch Task",
			() => isActiveFileTask(this.app),
			() => void touchTask(this.app),
		);

		this.addCommand({
			id: "insert-task-links",
			name: "Insert Tasks",
			callback: () => void insertTaskLinks(this.app),
		});

		this.addCommand({
			id: "insert-project-link",
			name: "Insert Projects",
			callback: () => void insertProjectLink(this.app),
		});

		this.addCommand({
			id: "insert-inbox-link",
			name: "Insert Inbox Link",
			callback: () => void insertInboxLink(this.app),
		});

		this.addCommand({
			id: "insert-recently-created-note",
			name: "Insert Recently Created Note",
			callback: () => void insertRecentlyCreatedNote(this.app),
		});

		this.addCommand({
			id: "insert-experiment",
			name: "Insert Experiment",
			callback: () => void insertExperiment(this.app),
		});

		this.addCommand({
			id: "insert-link-by-topic",
			name: "Insert Link by Topic",
			callback: () => insertLinkByTopic(this.app),
		});

		this.addCommand({
			id: "create-journal-note-for-experiment",
			name: "Create New Journal Note for Experiment",
			callback: () => void createJournalNoteForExperiment(this.app),
		});

		this.addCommand({
			id: "create-journal-note-for-problem",
			name: "Create New Journal Note for Problem",
			callback: () => void createJournalNoteForProblem(this.app),
		});

		this.addCommand({
			id: "create-journal-note-for-epic",
			name: "Create New Journal Note for Epic",
			callback: () => void createJournalNoteForEpic(this.app),
		});

		this.addCommand({
			id: "create-journal-note",
			name: "Create New Journal Note",
			callback: () => void createJournalNote(this.app),
		});

		this.addCommand({
			id: "open-note-by-topic",
			name: "Open Note by Topic",
			callback: () => openNoteByTopic(this.app),
		});

		this.addCommand({
			id: "open-topic",
			name: "Open Topic",
			callback: () => void openTopic(this.app),
		});

		this.addCommand({
			id: "open-inbox-note",
			name: "Open Inbox Note",
			callback: () => void openInboxNote(this.app),
		});

		this.addCommand({
			id: "open-tomorrows-daily-note",
			name: "Open Tomorrow's Daily Note",
			callback: () => void openTomorrowsDailyNote(this.app),
		});

		this.addCommand({
			id: "view-tasks-overview",
			name: "View Tasks > Overview",
			callback: () => void viewTasksOverview(this.app),
		});

		this.addCommand({
			id: "view-inbox",
			name: "View Inbox",
			callback: () => void viewInbox(this.app),
		});

		this.addCommand({
			id: "view-music-collection",
			name: "View Music Collection",
			callback: () => void viewMusicCollection(this.app),
		});

		this.addCommand({
			id: "view-music-listening-backlog",
			name: "View Music Listening Backlog",
			callback: () => void viewMusicListeningBacklog(this.app),
		});

		this.addCommand({
			id: "view-tasks-created-today",
			name: "View Tasks > Created Today",
			callback: () => void viewTasksCreatedToday(this.app),
		});

		this.addCommand({
			id: "answer-question",
			name: "Answer Question",
			callback: () => void answerQuestion(this.app),
		});

		this.addCommand({
			id: "insert-link-by-category",
			name: "Insert Link by Category",
			callback: () => void insertLinkByCategory(this.app),
		});

		this.addCommand({
			id: "open-note-by-category",
			name: "Open Note by Category",
			callback: () => void openNoteByCategory(this.app),
		});

		this.addCommand({
			id: "open-random",
			name: "Open Random...",
			callback: () => void openRandom(this.app, this.openRandomMemory),
		});

		this.addCommand({
			id: "open-random-anything",
			name: "Open Random... Anything",
			callback: () =>
				void openRandomAnything(this.app, this.openRandomMemory),
		});

		this.addCommand({
			id: "repeat-last-open-random",
			name: "Repeat Last Open Random...",
			callback: () =>
				void repeatLastOpenRandom(this.app, this.openRandomMemory),
		});

		this.registerEvent(
			this.app.workspace.on(
				"file-menu",
				createFileMenuHandler(this.app, this.settings.linearBaseUrl),
			),
		);

		this.registerEvent(
			this.app.workspace.on(
				"files-menu" as any,
				createFilesMenuHandler(this.app) as any,
			),
		);

		registerClosedLinkStrikethrough(this);
		registerInsertLinkSuggest(this);
		registerNoteContextPanel(this);
		this.register(trackTableSelections());

		if (typeof this.registerBasesView === "function") {
			const registeredInbox = this.registerBasesView(
				INBOX_TRIAGE_VIEW_TYPE,
				{
					name: "Inbox Triage",
					icon: "inbox",
					factory: (controller, containerEl) =>
						new InboxTriageView(controller, containerEl),
				},
			);
			if (!registeredInbox) {
				console.warn(
					"Conductor: Bases is not enabled; 'Inbox Triage' view was not registered.",
				);
			}

			const registeredJournal = this.registerBasesView(
				JOURNAL_TRIAGE_VIEW_TYPE,
				{
					name: "Journal Triage",
					icon: "book-open",
					factory: (controller, containerEl) =>
						new JournalTriageView(controller, containerEl),
				},
			);
			if (!registeredJournal) {
				console.warn(
					"Conductor: Bases is not enabled; 'Journal Triage' view was not registered.",
				);
			}
		}
	}

	// Show go-bff availability in the status bar. The BFF is required for ID
	// minting, so a red indicator is a useful warning before a create command
	// fails. Check immediately, then every 30 seconds for the life of the plugin.
	private setupBffStatusIndicator(): void {
		const el = this.addStatusBarItem();
		el.setText("BFF …");
		el.setAttr("title", "go-bff status: checking");
		this.bffStatusEl = el;

		const refresh = async () => {
			const up = await checkBffStatus();
			const statusEl = this.bffStatusEl;
			if (!statusEl) return; // plugin was unloaded while the request was in flight
			statusEl.setText("BFF ●");
			statusEl.style.color = up
				? "var(--text-success, green)"
				: "var(--text-error, red)";
			statusEl.setAttr("title", up ? "go-bff: up" : "go-bff: down");
		};

		void refresh();
		this.registerInterval(window.setInterval(() => void refresh(), 30_000));
	}

	private addCheckedCommand(
		id: string,
		name: string,
		check: () => boolean,
		run: () => void,
	): void {
		this.addCommand({
			id,
			name,
			checkCallback: (checking: boolean) => {
				if (!check()) return false;
				if (!checking) run();
				return true;
			},
		});
	}

	private addActiveFileTagCommands(tagName: string): void {
		const verbs = [
			{ verb: "add", apply: addTag },
			{ verb: "remove", apply: removeTag },
			{ verb: "toggle", apply: toggleTag },
		] as const;

		for (const { verb, apply } of verbs) {
			const Verb = verb.charAt(0).toUpperCase() + verb.slice(1);
			this.addCommand({
				id: `${verb}-${tagName}-tag`,
				name: `${Verb} #${tagName} Tag`,
				callback: () => {
					const file = this.app.workspace.activeEditor?.file;
					if (file) apply(this.app, file, tagName);
				},
			});
		}
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData(),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	// Shared by the Open Random commands so both record (and can repeat)
	// whichever option was used last.
	private get openRandomMemory() {
		return {
			getLast: () => this.settings.lastOpenRandomOption,
			setLast: async (title: string) => {
				this.settings.lastOpenRandomOption = title;
				await this.saveSettings();
			},
		};
	}
}
