import { App, Notice } from "obsidian";

export const viewMusicListeningBacklog = async (app: App): Promise<void> => {
	const file = app.vault.getFiles().find((f) => f.name === "Listening Backlog.base");
	if (!file) {
		new Notice("Listening Backlog.base not found");
		return;
	}
	await app.workspace.getLeaf(false).openFile(file);
};
