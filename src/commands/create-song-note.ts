import { App, MarkdownView, Notice, TFile } from "obsidian";
import {
	createSongNote as createSongNoteRequest,
	SongAlreadyExistsError,
} from "src/bff";
import type { SelectionRange } from "src/editor-utils";
import {
	getTableDomSelection,
	replaceSelectionRangeOrInsert,
} from "src/editor-utils";
import {
	getSongNotesBySpotifyId,
	getTrackUrl,
	showSongPicker,
	waitForVaultFile,
} from "src/songs";

export const createSongNote = async (app: App): Promise<void> => {
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
	const editor = activeView?.editor ?? null;
	let selectedText = editor?.getSelection() ?? "";

	// Captured before the picker opens: once it takes focus the selection is no
	// longer the user's focus, so the range has to be read now.
	let selectedRange: SelectionRange | null =
		editor && selectedText
			? { from: editor.getCursor("from"), to: editor.getCursor("to") }
			: null;

	// A rendered Live Preview table owns its selection in DOM, not in the
	// editor: editor.getSelection() can be empty there, and its captured
	// positions go stale when the table reformats. Prefer the mapped range
	// whenever it validates against the same text.
	if (editor) {
		const tableSelection = getTableDomSelection(editor);
		if (
			tableSelection &&
			(!selectedText || tableSelection.text === selectedText)
		) {
			selectedText = tableSelection.text;
			selectedRange = tableSelection.range;
		}
	}

	// Replaces the original selection (when there was one) with a link to the
	// song note, whether it was just created or already existed. The source
	// note is saved before the active leaf navigates to the song so the edit is
	// never lost to the file switch.
	const openSongNote = async (
		file: TFile,
		message: string,
	): Promise<void> => {
		if (editor && selectedRange) {
			replaceSelectionRangeOrInsert(
				editor,
				selectedRange,
				selectedText,
				`[[${file.basename}]]`,
			);
			try {
				await activeView?.save();
			} catch {
				// Saving is best effort; the edit is still in the buffer.
			}
		}
		await app.workspace.getLeaf(false).openFile(file);
		new Notice(message);
	};

	const inVault = getSongNotesBySpotifyId(app);

	await showSongPicker(app, {
		// A selected song title (or artist/song text) seeds the search.
		initialValue: selectedText.trim(),
		inVault,
		onSelectAsync: async (track) => {
			const existing = inVault.get(track.id);
			if (existing) {
				await openSongNote(
					existing,
					`Song note already exists: ${existing.basename}`,
				);
				return true;
			}

			const url = getTrackUrl(track);
			if (!url) {
				new Notice("Spotify did not return a URL for that track.");
				return false;
			}

			try {
				const result = await createSongNoteRequest(url);
				const file = await waitForVaultFile(app, result.notePath);
				if (!file) {
					new Notice(
						`Song note was created at ${result.notePath} but could not be opened.`,
					);
					return true;
				}

				await openSongNote(
					file,
					`Song note created: ${file.basename}`,
				);
				return true;
			} catch (error) {
				// The BFF found the song while we were creating it (or the
				// in-vault map was stale): open the existing note.
				if (error instanceof SongAlreadyExistsError) {
					const existingFile = error.notePath
						? app.vault.getFileByPath(error.notePath)
						: null;
					if (existingFile) {
						await openSongNote(
							existingFile,
							`Song note already exists: ${existingFile.basename}`,
						);
					} else {
						new Notice(error.message);
					}
					return true;
				}

				new Notice(
					`Could not create song note: ${
						error instanceof Error ? error.message : String(error)
					}`,
				);
				// Keep the picker open so another attempt (or another track)
				// is possible.
				return false;
			}
		},
	});
};
