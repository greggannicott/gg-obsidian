import { App, TFile } from "obsidian";
import { showProblemSelector } from "src/choose-problem-modal";
import { isNoteProblem } from "src/problems";
import { createJournalNote, promptJournalNoteTitle } from "src/journal";

export type CreateJournalNoteForProblemOptions = { open?: boolean; initialTitle?: string };

export const createJournalNoteForProblem = async (
	app: App,
	options: CreateJournalNoteForProblemOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const activeFile = app.workspace.activeEditor?.file;
	const preselectedFiles =
		activeFile && isNoteProblem(app, activeFile) ? [activeFile] : [];

	const problems = await showProblemSelector(app, preselectedFiles);
	if (problems.length === 0) return null;

	const title = await promptJournalNoteTitle(app, options.initialTitle);
	if (!title) return null;

	return await createJournalNote(app, title, (fm) => {
		fm.problems = problems.map((problem) => `[[${problem.name}]]`);
	}, { open });
};
