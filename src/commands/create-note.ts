import { App, Notice, TFile } from "obsidian";
import { ConductorSelectorModal } from "src/conductor-selector-modal";
import { createProject } from "./create-project";
import { createProjectNote } from "./create-project-note";
import { createEpic } from "./create-epic";
import { createMeeting } from "./create-meeting";
import { showCreateTaskFlow } from "./create-task";
import { createNewInboxNote } from "./create-new-inbox-note";
import { createJournalNote } from "./create-journal-note";
import { createJournalNoteForProblem } from "./create-journal-note-for-problem";
import { createJournalNoteForExperiment } from "./create-journal-note-for-experiment";
import { createSongNote } from "./create-song-note";
import { openGeneralRotationPlaylistNote } from "./create-song-note-from-general-rotation";
import { createYouTubeVideoNote } from "./create-youtube-video-note";
import { createYouTubeVideoNoteFromLiked } from "./create-youtube-video-note-from-liked";
import { createQuote } from "./create-quote";
import { sanitizeFileName } from "src/utilities";

export type CreateNoteMode = "palette" | "inline";

type CreateNoteItem = {
	label: string;
	group: string;
	run: (app: App, inline: boolean) => Promise<TFile | null>;
};

export type CreatePlainNoteOptions = {
	open?: boolean;
	inline?: boolean;
	title?: string;
};

// Creates a plain note. With no title this preserves the two existing entry
// points: the palette uses Obsidian's built-in command, while the inline menu
// creates an empty, uniqued note so there is something to link to. A title is
// used as the filename so the combined open/create flow can seed it from the
// text the user typed in the selector.
export async function createPlainNote(
	app: App,
	options: CreatePlainNoteOptions = {},
): Promise<TFile | null> {
	const inline = options.inline ?? false;
	const title = options.title?.trim();

	if (!title) {
		if (!inline) {
			// Trigger Obsidian's built-in new-note command (respects default new-note location).
			const cmd = (app as any).commands?.commands?.["file-explorer:new-file"];
			if (cmd) {
				(app as any).commands.executeCommandById("file-explorer:new-file");
				return null;
			}
			// Fallback: create an untitled note in vault root and open it.
			const file = await app.vault.create("Untitled.md", "");
			await app.workspace.getLeaf(false).openFile(file);
			return file;
		}

		// Inline mode: create an empty uniqued Untitled note so we can link to it.
		let base = "Untitled";
		let path = `${base}.md`;
		let counter = 2;
		while (app.vault.getFileByPath(path)) {
			path = `${base} ${counter}.md`;
			counter += 1;
		}
		const file = await app.vault.create(path, "");
		await app.workspace.getLeaf("tab").openFile(file);
		return file;
	}

	const base = sanitizeFileName(title) || "Untitled";
	let path = `${base}.md`;
	let counter = 2;
	while (app.vault.getFileByPath(path)) {
		path = `${base} ${counter}.md`;
		counter += 1;
	}
	const file = await app.vault.create(path, "");
	if (options.open ?? inline) {
		await app.workspace.getLeaf(inline ? "tab" : false).openFile(file);
	}
	return file;
}

const ITEMS: CreateNoteItem[] = [
	{ label: "Plain Note", group: "Capture", run: (app, inline) => createPlainNote(app, { inline }) },
	{ label: "Inbox Note", group: "Capture", run: (app, inline) => createNewInboxNote(app, { open: !inline }) },
	{ label: "Task", group: "Work", run: (app, inline) => showCreateTaskFlow(app, { open: !inline }) },
	{ label: "Epic", group: "Work", run: (app, inline) => createEpic(app, { open: !inline }) },
	{ label: "Project", group: "Work", run: (app, inline) => createProject(app, { open: !inline }) },
	{ label: "Project Note", group: "Work", run: (app, inline) => createProjectNote(app, { openCreated: !inline }) },
	{ label: "Meeting", group: "Work", run: (app, inline) => createMeeting(app, { open: !inline }) },
	{ label: "Journal", group: "Journal", run: async () => null },
	{ label: "Journal for a Problem", group: "Journal", run: (app, inline) => createJournalNoteForProblem(app, { open: !inline }) },
	{ label: "Journal for an Experiment", group: "Journal", run: (app, inline) => createJournalNoteForExperiment(app, { open: !inline }) },
	{ label: "Song", group: "Reference/Media", run: (app, inline) => createSongNote(app, { open: !inline, replaceSelection: !inline }) },
	{ label: "Song (via General Rotation Playlist)", group: "Reference/Media", run: (app, inline) => openGeneralRotationPlaylistNote(app, { open: !inline }) },
	{ label: "YouTube Video", group: "Reference/Media", run: (app, inline) => createYouTubeVideoNote(app, { open: !inline, replaceSelection: !inline }) },
	{ label: "YouTube Video (via Liked Videos)", group: "Reference/Media", run: (app, inline) => createYouTubeVideoNoteFromLiked(app, { open: !inline }) },
	{ label: "Quote", group: "Reference/Media", run: (app, inline) => createQuote(app, { open: !inline }) },
];

// Journal item needs title prompt; handle specially below by overriding.
// The above Journal entry is broken (async IIFE). Replace with proper implementation.
// We'll instead define a journal runner.

export async function createNote(
	app: App,
	mode: CreateNoteMode = "palette",
): Promise<TFile | null> {
	const inline = mode === "inline";

	// Build grouping
	const groups = ["Capture", "Work", "Journal", "Reference/Media"];
	const grouping = {
		id: "create-note-groups",
		label: "Group",
		buildGroups: (items: CreateNoteItem[]) =>
			groups.map((g) => ({ header: g, items: items.filter((i) => i.group === g) })),
	};

	const item = await ConductorSelectorModal.show<CreateNoteItem>(app, {
		items: ITEMS,
		placeholder: "Create note...",
		emptyText: "No options",
		getText: (i) => i.label,
		groupings: [grouping],
		initialGroupingId: "create-note-groups",
	});

	if (!item) return null;

	// Special-case Journal (plain) to prompt for title first.
	if (item.label === "Journal") {
		const { promptJournalNoteTitle } = await import("src/journal");
		const title = await promptJournalNoteTitle(app);
		if (!title) return null;
		return await (await import("src/journal")).createJournalNote(app, title, undefined, { open: !inline });
	}

	return await item.run(app, inline);
}
