import type { NoteContextPanelDefinition } from "./types";

export const taskNoteContextPanel: NoteContextPanelDefinition = {
	categories: ["Task"],

	render(container) {
		container.createDiv({
			cls: "gg-note-context-panel-body",
			text: "N/A",
		});
	},
};
