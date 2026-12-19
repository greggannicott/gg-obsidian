import { App, TFile } from "obsidian";
import { sanitizeFileName } from "src/utilities";

export type CreatePlainNoteOptions = {
	open?: boolean;
	inline?: boolean;
	title?: string;
};

// Creates a plain note. With no title this preserves two entry points: the
// palette uses Obsidian's built-in command, while the inline menu creates an
// empty, uniqued note so there is something to link to. A title is used as
// the filename so the combined open/create flow can seed it from the text the
// user typed in the selector.
export async function createPlainNote(
	app: App,
	options: CreatePlainNoteOptions = {},
): Promise<TFile | null> {
	const inline = options.inline ?? false;
	const title = options.title?.trim();

	if (!title) {
		if (!inline) {
			// Trigger Obsidian's built-in new-note command (respects default
			// new-note location).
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
