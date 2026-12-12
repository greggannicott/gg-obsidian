import { App, TFile } from "obsidian";
import { showEpicSelectorSingle } from "src/choose-epic-modal";
import { getEpicForActiveFile } from "src/epics";
import { createJournalNote, promptJournalNoteTitle } from "src/journal";

export type CreateJournalNoteForEpicOptions = { open?: boolean };

export const createJournalNoteForEpic = async (
	app: App,
	options: CreateJournalNoteForEpicOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const epic = await showEpicSelectorSingle(app, getEpicForActiveFile(app));
	if (!epic) return null;

	const title = await promptJournalNoteTitle(app);
	if (!title) return null;

	return await createJournalNote(app, title, (fm) => {
		fm.topics = [`[[${epic.name}]]`];
	}, { open });
};
