import { App, TFile } from "obsidian";
import { showExperimentSelector } from "src/choose-experiment-modal";
import { isNoteExperiment } from "src/experiments";
import { createJournalNote, promptJournalNoteTitle } from "src/journal";

export type CreateJournalNoteForExperimentOptions = {
	open?: boolean;
	initialTitle?: string;
};

export const createJournalNoteForExperiment = async (
	app: App,
	options: CreateJournalNoteForExperimentOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const activeFile = app.workspace.activeEditor?.file;
	const preselectedFiles =
		activeFile && isNoteExperiment(app, activeFile) ? [activeFile] : [];

	const experiments = await showExperimentSelector(app, preselectedFiles);
	if (experiments.length === 0) return null;

	const title = await promptJournalNoteTitle(app, options.initialTitle);
	if (!title) return null;

	return await createJournalNote(app, title, (fm) => {
		fm.topics = experiments.map((experiment) => `[[${experiment.name}]]`);
	}, { open });
};
