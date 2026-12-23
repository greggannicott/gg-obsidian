import { App, Notice, MarkdownView, TFile } from "obsidian";
import {
	createMovieNote as createMovieNoteRequest,
	IMDbMovie,
	MovieAlreadyExistsError,
	extractIMDbTitleId,
} from "../bff";
import { getMovieNotesByImdbId, showIMDbMoviePicker } from "../imdb-movies";
import { MovieFlagsModal } from "../movie-flags-modal";
import { readClipboardText } from "../utilities";
import { waitForVaultFile } from "../songs";

export type CreateMovieNoteOptions = {
	open?: boolean;
	replaceSelection?: boolean;
	query?: string;
};

export const createMovieNote = async (
	app: App,
	options: CreateMovieNoteOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const replaceSelection = options.replaceSelection ?? true;
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
	const editor = activeView?.editor;
	const selectedText = editor?.getSelection() ?? "";
	const selectedRange = editor?.listSelections()?.[0];

	const inVault = getMovieNotesByImdbId(app);

	let initialValue = "";
	const trimmedQuery = options.query?.trim();
	if (trimmedQuery) {
		initialValue = trimmedQuery;
	} else if (extractIMDbTitleId(selectedText)) {
		initialValue = selectedText.trim();
	} else {
		const clipboard = await readClipboardText();
		if (extractIMDbTitleId(clipboard)) {
			initialValue = clipboard.trim();
		}
	}

	let capturedFile: TFile | null = null;

	await showIMDbMoviePicker(app, {
		initialValue,
		inVault,
		onSelectAsync: async (movie: IMDbMovie) => {
			const existing =
				inVault.get(movie.id) ??
				(movie.notePath
					? (app.vault.getFileByPath(movie.notePath) as TFile | null)
					: null);
			if (existing) {
				capturedFile = existing;
				if (open) {
					await app.workspace.getLeaf(false).openFile(existing);
				}
				new Notice(`Movie note already exists: ${existing.basename}`);
				return true;
			}

			const flags = await MovieFlagsModal.show(app, movie.title);
			if (!flags) return false;

			try {
				const result = await createMovieNoteRequest(movie.url, flags);
				const file = await waitForVaultFile(app, result.notePath);
				if (!file) {
					new Notice(
						`Movie note was created at ${result.notePath} but could not be opened.`,
					);
					return true;
				}

				capturedFile = file;
				if (replaceSelection && editor && selectedRange && selectedText.trim()) {
					editor.replaceRange(
						`[[${file.basename}]]`,
						selectedRange.anchor,
						selectedRange.head,
					);
					try {
						await activeView?.save();
					} catch {
						// best effort
					}
				}

				if (open) {
					await app.workspace.getLeaf(false).openFile(file);
				}
				new Notice(`Movie note created: ${file.basename}`);
				return true;
			} catch (error) {
				if (error instanceof MovieAlreadyExistsError) {
					const existingFile = error.notePath
						? app.vault.getFileByPath(error.notePath)
						: null;
					if (existingFile) {
						capturedFile = existingFile;
						if (open) {
							await app.workspace.getLeaf(false).openFile(existingFile);
						}
						new Notice(
							`Movie note already exists: ${existingFile.basename}`,
						);
					} else {
						new Notice(error.message);
					}
					return true;
				}

				new Notice(
					`Could not create movie note: ${
						error instanceof Error ? error.message : String(error)
					}`,
				);
				return false;
			}
		},
	});
	return capturedFile;
};
