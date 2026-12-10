import { App, Notice, MarkdownView } from "obsidian";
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

export const createYouTubeVideoNote = async (app: App): Promise<void> => {
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
	const editor = activeView?.editor;
	const selectedText = editor?.getSelection() ?? "";
	const selectedRange = editor?.listSelections()?.[0];

	const inVault = getVideoNotesBySource(app);

	let initialValue = "";
	const selectedUrl = extractYouTubeVideoId(selectedText.trim());
	if (selectedUrl) {
		initialValue = selectedText.trim();
	} else if (selectedText.trim()) {
		initialValue = selectedText.trim();
	} else {
		const clipboard = await readClipboardText();
		const clipboardUrl = extractYouTubeVideoId(clipboard.trim());
		if (clipboardUrl) initialValue = clipboard.trim();
	}

	await showVideoPicker(app, {
		initialValue,
		inVault,
		onSelectAsync: async (video: YouTubeVideo) => {
			const existing = inVault.get(canonicalYouTubeUrl(video.id));
			if (existing) {
				await app.workspace.getLeaf(false).openFile(existing);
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

				if (editor && selectedRange && selectedText.trim()) {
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

				await app.workspace.getLeaf(false).openFile(file);
				new Notice(`YouTube video note created: ${file.basename}`);
				return true;
			} catch (error) {
				if (error instanceof YouTubeVideoAlreadyExistsError) {
					const existingFile = error.notePath
						? app.vault.getFileByPath(error.notePath)
						: null;
					if (existingFile) {
						await app.workspace.getLeaf(false).openFile(existingFile);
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
};