import { App, Notice, MarkdownView, TFile } from "obsidian";
import {
	createYouTubeVideoNote as createYouTubeVideoNoteRequest,
	YouTubeVideo,
	YouTubeVideoAlreadyExistsError,
} from "../bff";
import {
	getVideoNotesBySource,
	showVideoPicker,
	canonicalYouTubeUrl,
	extractYouTubeVideoId,
} from "../youtube";
import { readClipboardText } from "../utilities";
import { waitForVaultFile } from "../songs";

export type CreateYouTubeVideoNoteOptions = { open?: boolean; replaceSelection?: boolean; query?: string };

export const createYouTubeVideoNote = async (
	app: App,
	options: CreateYouTubeVideoNoteOptions = {},
): Promise<TFile | null> => {
	const open = options.open ?? true;
	const replaceSelection = options.replaceSelection ?? true;
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
	const editor = activeView?.editor;
	const selectedText = editor?.getSelection() ?? "";
	const selectedRange = editor?.listSelections()?.[0];

	const inVault = getVideoNotesBySource(app);

	let initialValue = "";
	const trimmedQuery = options.query?.trim();
	const selectedUrl = extractYouTubeVideoId(selectedText.trim());
	if (trimmedQuery) {
		initialValue = trimmedQuery;
	} else if (selectedUrl) {
		initialValue = selectedText.trim();
	} else if (selectedText.trim()) {
		initialValue = selectedText.trim();
	} else {
		const clipboard = await readClipboardText();
		const clipboardUrl = extractYouTubeVideoId(clipboard.trim());
		if (clipboardUrl) initialValue = clipboard.trim();
	}

	let capturedFile: TFile | null = null;

	await showVideoPicker(app, {
		initialValue,
		inVault,
		onSelectAsync: async (video: YouTubeVideo) => {
			const existing = inVault.get(canonicalYouTubeUrl(video.id));
			if (existing) {
				capturedFile = existing;
				if (open) {
					await app.workspace.getLeaf(false).openFile(existing);
				}
				new Notice(`YouTube video note already exists: ${existing.basename}`);
				return true;
			}

			try {
				const result = await createYouTubeVideoNoteRequest(video.url);
				const file = await waitForVaultFile(app, result.notePath);
				if (!file) {
					new Notice(
						`YouTube video note was created at ${result.notePath} but could not be opened.`,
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
				new Notice(`YouTube video note created: ${file.basename}`);
				return true;
			} catch (error) {
				if (error instanceof YouTubeVideoAlreadyExistsError) {
					const existingFile = error.notePath
						? app.vault.getFileByPath(error.notePath)
						: null;
					if (existingFile) {
						capturedFile = existingFile;
						if (open) {
							await app.workspace.getLeaf(false).openFile(existingFile);
						}
						new Notice(
							`YouTube video note already exists: ${existingFile.basename}`,
						);
					} else {
						new Notice(error.message);
					}
					return true;
				}

				new Notice(
					`Could not create YouTube video note: ${
						error instanceof Error ? error.message : String(error)
					}`,
				);
				return false;
			}
		},
	});
	return capturedFile;
};
