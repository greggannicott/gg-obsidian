import { App, Notice } from "obsidian";
import { createJournalNote as createJournalNoteImpl, promptJournalNoteTitle } from "src/journal";

export const createJournalNote = async (app: App): Promise<void> => {
	const title = await promptJournalNoteTitle(app);
	if (!title) return;

	const file = await createJournalNoteImpl(app, title);
	if (!file) {
		new Notice("Failed to create journal note.");
	}
};
