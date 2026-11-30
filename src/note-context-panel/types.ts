import { App, TFile } from "obsidian";

export interface NoteContextPanelContext {
	app: App;
	file: TFile;
}

/** A single property rendered inside a Note Context Panel. */
export interface NoteContextPanelField {
	render(container: HTMLElement, context: NoteContextPanelContext): void;
}

/**
 * Describes the Note Context Panel that sits between a note's properties and
 * its body. Panels are registered in `registry.ts`.
 */
export interface NoteContextPanelDefinition {
	/** Frontmatter category names this panel should appear for (e.g. "Task"). */
	categories: string[];

	/** Pinned top row, e.g. a breadcrumb. Rendered above `fields`. */
	header?: NoteContextPanelField;

	/** Compact controls shown at the right of the header row. */
	headerActions?: NoteContextPanelField[];

	/** Fields shown in the panel, in order. */
	fields?: NoteContextPanelField[];

	/** Extra panel content that isn't expressed as a field. */
	render?(container: HTMLElement, context: NoteContextPanelContext): void;
}
