import { App, TFile } from "obsidian";

export interface NoteContextPanelContext {
	app: App;
	file: TFile;
}

/**
 * Describes the Note Context Panel that sits between a note's properties and
 * its body. Panels are registered in `registry.ts`.
 */
export interface NoteContextPanelDefinition {
	/** Frontmatter category names this panel should appear for (e.g. "Task"). */
	categories: string[];

	/** Render the panel's contents into `container`. */
	render(container: HTMLElement, context: NoteContextPanelContext): void;
}
