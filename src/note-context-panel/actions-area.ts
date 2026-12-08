import { App, TFile, setIcon, setTooltip } from "obsidian";

import { ConductorSelectorModal } from "../conductor-selector-modal";
import { getNoteActionsForFile, resolveActionContext } from "../note-actions/registry";
import type { NoteAction, NoteActionContext, NoteActionPlacement } from "../note-actions/types";
import type { NoteContextPanelContext } from "./types";

function actionSurfaces(action: NoteAction): ("menu" | "panel")[] {
	return action.surfaces && action.surfaces.length > 0
		? action.surfaces
		: ["menu", "panel"];
}

function placementOf(action: NoteAction): "header" | "meta" {
	return action.panelPlacement ?? "meta";
}

export function getPanelNoteActions(
	app: App,
	file: TFile,
	placement?: "header" | "meta",
): NoteAction[] {
	return getNoteActionsForFile(app, file).filter((action) => {
		if (!actionSurfaces(action).includes("panel")) return false;
		if (placement && placementOf(action) !== placement) return false;
		return true;
	});
}

/**
 * Render header-placed (symbol-only) actions into `container`. Returns true if
 * any were rendered.
 */
export function renderHeaderNoteActions(
	container: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const actions = getPanelNoteActions(context.app, context.file, "header");
	let rendered = false;
	for (const action of actions) {
		const ctx = resolveActionContext(context.app, context.file, action);
		if (!ctx) continue;
		renderHeaderAction(container, ctx, action);
		rendered = true;
	}
	return rendered;
}

/**
 * Render meta-placed (label + actionable value) actions into `container`.
 * Returns true if any were rendered.
 */
export function renderMetaNoteActions(
	container: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const actions = getPanelNoteActions(context.app, context.file, "meta");
	let rendered = false;
	for (const action of actions) {
		const ctx = resolveActionContext(context.app, context.file, action);
		if (!ctx) continue;
		// Add a dot separator if there's already content in the row.
		if (container.childElementCount > 0) {
			container.createSpan({
				cls: "gg-note-context-panel-control-separator",
				text: "·",
			});
		}
		renderMetaAction(container, ctx, action);
		rendered = true;
	}
	return rendered;
}

// Back-compat: render all panel actions (used nowhere now, kept for safety).
export function renderNoteActionsArea(
	container: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const header = renderHeaderNoteActions(container, context);
	const meta = renderMetaNoteActions(container, context);
	return header || meta;
}

function renderHeaderAction(
	container: HTMLElement,
	ctx: NoteActionContext,
	action: NoteAction,
): void {
	const btnEl = container.createEl("button", {
		cls: "gg-note-context-panel-header-action gg-note-context-panel-action--header",
	});
	if (action.icon) {
		const iconEl = btnEl.createSpan({
			cls: "gg-note-context-panel-action-icon",
		});
		setIcon(iconEl, action.icon);
	}
	setTooltip(btnEl, action.label);
	if (action.kind === "command") {
		if (action.enabled && !action.enabled(ctx)) btnEl.disabled = true;
		btnEl.addEventListener("click", () => {
			void action.run(ctx);
		});
	} else if (action.kind === "toggle") {
		const isOn = action.get(ctx);
		btnEl.toggleClass("is-active", isOn);
		btnEl.addEventListener("click", () => {
			void action.set(ctx, !action.get(ctx));
		});
	} else if (action.kind === "choice") {
		btnEl.addEventListener("click", () => {
			void (async () => {
				const items: { value: string | number | null; label: string }[] = [...action.options];
				if (action.clearable !== false) {
					items.push({ value: null, label: action.clearLabel ?? "Clear" });
				}
				const current = action.get(ctx);
				const choice = await ConductorSelectorModal.show(ctx.app, {
					items,
					placeholder: `Set ${action.label.toLowerCase()}...`,
					getText: (item: any) => item?.label ?? "",
					initialSelectedItem: items.find((i) => i.value === current) ?? null,
				});
				if (choice === null) return;
				await action.set(ctx, choice.value);
			})();
		});
	}
}

function renderMetaAction(
	container: HTMLElement,
	ctx: NoteActionContext,
	action: NoteAction,
): void {
	const controlEl = container.createDiv({
		cls: "gg-note-context-panel-control",
	});
	const labelEl = controlEl.createSpan({
		cls: "gg-note-context-panel-control-label",
		text: action.label,
	});

	if (action.kind === "choice") {
		const current = action.get(ctx);
		const currentLabel =
			current === null
				? "-"
				: (action.options.find((o) => o.value === current)?.label ??
					String(current));
		const btnEl = controlEl.createEl("button", {
			cls: "gg-note-context-panel-control-value gg-note-context-panel-choice",
			text: currentLabel,
		});
		btnEl.addEventListener("click", () => {
			void (async () => {
				const items: { value: string | number | null; label: string }[] = [...action.options];
				if (action.clearable !== false) {
					items.push({ value: null, label: action.clearLabel ?? "Clear" });
				}
				const choice = await ConductorSelectorModal.show(ctx.app, {
					items,
					placeholder: `Set ${action.label.toLowerCase()}...`,
					getText: (item: any) => item?.label ?? "",
					initialSelectedItem: items.find((i) => i.value === current) ?? null,
				});
				if (choice === null) return;
				await action.set(ctx, choice.value);
			})();
		});
	} else if (action.kind === "toggle") {
		const checkboxEl = controlEl.createEl("input", { type: "checkbox" });
		checkboxEl.checked = action.get(ctx);
		checkboxEl.addEventListener("change", () => {
			void action.set(ctx, checkboxEl.checked);
		});
		checkboxEl.addClass("gg-note-context-panel-control-value");
	} else if (action.kind === "command") {
		const btnEl = controlEl.createEl("button", {
			cls: "gg-note-context-panel-control-value",
			text: action.label,
		});
		if (action.icon) {
			const iconEl = btnEl.createSpan({
				cls: "gg-note-context-panel-action-icon",
			});
			setIcon(iconEl, action.icon);
		}
		if (action.enabled && !action.enabled(ctx)) btnEl.disabled = true;
		btnEl.addEventListener("click", () => {
			void action.run(ctx);
		});
	}
}
