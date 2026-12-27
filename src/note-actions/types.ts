import { App, TFile } from "obsidian";

export type NoteActionSurface = "menu" | "panel";

export interface NoteActionContext {
	app: App;
	/** The note the action is being invoked on (clicked/opened note). */
	file: TFile;
	/** The note the action actually operates on (defaults to `file`). */
	target: TFile;
}

export type NoteActionPlacement =
	| { kind: "top-level" }
	| { kind: "group"; name: string; submenu?: string };

export interface NoteActionBase {
	id: string;
	label: string;
	kind: "toggle" | "command" | "choice" | "link";
	/** Surfaces this action renders on. Defaults to both. */
	surfaces?: NoteActionSurface[];
	/** Where it appears in the file menu. Defaults to top-level. */
	placement?: NoteActionPlacement;
	/** Optional section within a group; a separator is inserted when it changes. */
	section?: string;
	/** Display order within a surface zone (lower first). Defaults to 0. */
	order?: number;
	icon?: string;
	/**
	 * When true, the panel renders the icon instead of the text label
	 * (the label is kept as a tooltip). The menu always shows icon+text.
	 */
	iconOnly?: boolean;
	/**
	 * Where the action renders in the note context panel:
	 *  - "header": top bar, symbol-only (icon + tooltip).
	 *  - "meta": metadata row, label + actionable value (default).
	 */
	panelPlacement?: "header" | "meta";
	/**
	 * Logical source block for panel header rendering. Tag-driven actions use
	 * "tag" so they can be rendered as a leading group separated from
	 * category/global actions by a divider.
	 */
	block?: "tag" | "default";
	/** Marks the action as destructive (e.g. delete) for warning styling. */
	warning?: boolean;
	/**
	 * Resolve the note the action operates on. Return null when the action
	 * doesn't apply to this note (hides the action entirely).
	 */
	resolveTarget?: (app: App, file: TFile) => TFile | null;
	/** Extra visibility gate evaluated with the resolved context. */
	when?: (ctx: NoteActionContext) => boolean;
}

export interface ToggleNoteAction extends NoteActionBase {
	kind: "toggle";
	get: (ctx: NoteActionContext) => boolean;
	set: (ctx: NoteActionContext, next: boolean) => void | Promise<void>;
}

export interface CommandNoteAction extends NoteActionBase {
	kind: "command";
	run: (ctx: NoteActionContext) => void | Promise<void>;
	/** When false, the item is shown but disabled (menu) / button disabled (panel). */
	enabled?: (ctx: NoteActionContext) => boolean;
}

export interface ChoiceOption {
	value: string | number;
	label: string;
	/** Optional glyph (emoji or lucide icon name) for this option. */
	icon?: string;
}

export interface ChoiceNoteAction extends NoteActionBase {
	kind: "choice";
	options: ChoiceOption[];
	clearable?: boolean;
	clearLabel?: string;
	/** Optional index in `options` after which a separator is inserted in the menu submenu. */
	menuSeparatorIndex?: number;
	get: (ctx: NoteActionContext) => string | number | null;
	set: (ctx: NoteActionContext, value: string | number | null) => void | Promise<void>;
}

export interface LinkNoteAction extends NoteActionBase {
	kind: "link";
	get: (ctx: NoteActionContext) => string | string[] | null;
}

export type NoteAction = ToggleNoteAction | CommandNoteAction | ChoiceNoteAction | LinkNoteAction;

export const DEFAULT_SURFACES: NoteActionSurface[] = ["menu", "panel"];

export function actionSurfaces(action: NoteAction): NoteActionSurface[] {
	return action.surfaces && action.surfaces.length > 0
		? action.surfaces
		: DEFAULT_SURFACES;
}

export function resolveActionContext(
	app: App,
	file: TFile,
	action: NoteAction,
): NoteActionContext | null {
	const resolver = action.resolveTarget ?? ((_app, f) => f);
	const target = resolver(app, file);
	if (!target) return null;
	const ctx: NoteActionContext = { app, file, target };
	if (action.when && !action.when(ctx)) return null;
	return ctx;
}
