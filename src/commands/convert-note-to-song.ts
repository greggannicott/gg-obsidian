import { App, Notice, TFile } from "obsidian";
import {
	createSongNote as createSongNoteRequest,
	SongAlreadyExistsError,
} from "src/bff";
import {
	getSongNotesBySpotifyId,
	getTrackUrl,
	showSongPicker,
} from "src/songs";
import {
	getNoteTitle,
	isFileCategory,
	sanitizeFileName,
	vaultFileExists,
} from "src/utilities";

const SONG_DIRECTORY = "References";

const getConversionBlockReason = (
	app: App,
	file: TFile,
): string | null => {
	if (file.extension !== "md") {
		return `[${file.name}] is not a markdown note.`;
	}
	if (file.path.startsWith("_templates/")) {
		return "Templates cannot be converted to song notes.";
	}
	if (isFileCategory(app, file, "Song")) {
		return `[${file.name}] is already a song note.`;
	}
	if (isFileCategory(app, file, "Task")) {
		return `[${file.name}] is a task and cannot be converted to a song note.`;
	}
	if (isFileCategory(app, file, "Project")) {
		return `[${file.name}] is a project and cannot be converted to a song note.`;
	}
	return null;
};

export const isNoteConvertibleToSong = (app: App, file: TFile): boolean => {
	return getConversionBlockReason(app, file) === null;
};

// Finds a free path in References. Colliding non-song notes are never
// overwritten: the song falls back to "<name> (song).md", then
// "<name> (song 2).md", mirroring the BFF's create behaviour. A note that is
// already exactly where it should be keeps its path.
const getUniqueReferencePath = (
	app: App,
	file: TFile,
	trackName: string,
): string => {
	const base = sanitizeFileName(trackName) || "untitled";

	for (let attempt = 1; attempt <= 100; attempt++) {
		const name =
			attempt === 1
				? base
				: attempt === 2
					? `${base} (song)`
					: `${base} (song ${attempt - 1})`;
		const path = `${SONG_DIRECTORY}/${name}.md`;
		if (path === file.path) return path;
		if (!vaultFileExists(app, path)) return path;
	}

	return `${SONG_DIRECTORY}/${base}.md`;
};

const ensureSongDirectory = async (app: App): Promise<void> => {
	if (!app.vault.getAbstractFileByPath(SONG_DIRECTORY)) {
		await app.vault.createFolder(SONG_DIRECTORY);
	}
};

// Records the pre-convert basename as an alias when the note is about to be
// renamed, so links and searches for the old name still land on the song.
const addPreviousNameAsAlias = async (
	app: App,
	file: TFile,
): Promise<void> => {
	await app.fileManager.processFrontMatter(file, (frontmatter) => {
		const existing = Array.isArray(frontmatter["aliases"])
			? (frontmatter["aliases"] as unknown[]).map(String)
			: [];
		if (existing.includes(file.basename)) return;
		frontmatter["aliases"] = [...existing, file.basename];
	});
};

export const convertNoteToSong = async (
	app: App,
	targetFile?: TFile,
): Promise<void> => {
	const file = targetFile ?? app.workspace.activeEditor?.file;
	if (!file) {
		new Notice("No active note to convert.");
		return;
	}

	const blockReason = getConversionBlockReason(app, file);
	if (blockReason) {
		new Notice(blockReason);
		return;
	}

	const inVault = getSongNotesBySpotifyId(app);

	await showSongPicker(app, {
		// The note's title is the best guess at the song it represents.
		initialValue: getNoteTitle(app, file),
		inVault,
		onSelectAsync: async (track) => {
			const existing = inVault.get(track.id);
			if (existing && existing.path !== file.path) {
				new Notice(
					`[${file.basename}] not converted: this song already has a note ([${existing.basename}]).`,
				);
				await app.workspace.getLeaf(false).openFile(existing);
				return true;
			}

			const url = getTrackUrl(track);
			if (!url) {
				new Notice("Spotify did not return a URL for that track.");
				return false;
			}

			// Decided before writing anything, so a BFF failure leaves the note
			// exactly as it was.
			const targetPath = getUniqueReferencePath(app, file, track.name);
			const nameChanges = targetPath !== file.path;

			try {
				if (nameChanges) {
					await addPreviousNameAsAlias(app, file);
				}
				await createSongNoteRequest(url, { notePath: file.path });
			} catch (error) {
				if (error instanceof SongAlreadyExistsError) {
					const existingFile = error.notePath
						? app.vault.getFileByPath(error.notePath)
						: null;
					if (existingFile && existingFile.path !== file.path) {
						new Notice(
							`[${file.basename}] not converted: this song already has a note ([${existingFile.basename}]).`,
						);
						await app.workspace.getLeaf(false).openFile(existingFile);
					} else {
						new Notice(error.message);
					}
					return true;
				}

				new Notice(
					`Could not convert to a song note: ${
						error instanceof Error ? error.message : String(error)
					}`,
				);
				return false;
			}

			if (nameChanges) {
				await ensureSongDirectory(app);
				await app.fileManager.renameFile(file, targetPath);
			}

			const songFile = app.vault.getFileByPath(targetPath) ?? file;
			await app.workspace.getLeaf(false).openFile(songFile);
			new Notice(`Converted [${songFile.basename}] to a song note.`);
			return true;
		},
	});
};
