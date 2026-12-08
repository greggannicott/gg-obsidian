import { App, TFile, setIcon, setTooltip } from "obsidian";

import { ConductorSelectorModal } from "../conductor-selector-modal";
import { getNoteActionsForFile, resolveActionContext } from "../note-actions/registry";
import type { NoteAction, NoteActionContext } from "../note-actions/types";
import type { NoteContextPanelContext } from "./types";

function actionSurfaces(action: NoteAction): ("menu" | "panel")[] {
	return action.surfaces && action.surfaces.length > 0
		? action.surfaces
		: ["menu", "panel"];
}

export function getPanelNoteActions(
	app: App,
	file: TFile,
): NoteAction[] {
	return getNoteActionsForFile(app, file).filter((action) =>
		actionSurfaces(action).includes("panel"),
	);
}

export function renderNoteActionsArea(
	container: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const actions = getPanelNoteActions(context.app, context.file);
	if (actions.length === 0) return false;

	const areaEl = container.createDiv({
		cls: "gg-note-context-panel-actions",
	});

	for (const action of actions) {
		const ctx = resolveActionContext(context.app, context.file, action);
		if (!ctx) continue;
		renderPanelAction(areaEl, ctx, action);
	}
	return true;
}

function renderPanelAction(
	container: HTMLElement,
	ctx: NoteActionContext,
	action: NoteAction,
): void {
	if (action.kind === "toggle") {
		const rowEl = container.createDiv({
			cls: "gg-note-context-panel-action gg-note-context-panel-action--toggle",
		});
		const labelEl = rowEl.createEl("label", {
			cls: "gg-note-context-panel-action-label",
		});
		const checkboxEl = labelEl.createEl("input", { type: "checkbox" });
		checkboxEl.checked = action.get(ctx);
		checkboxEl.addEventListener("change", () => {
			void action.set(ctx, checkboxEl.checked);
		});
		if (action.icon) {
			const iconEl = labelEl.createSpan({
				cls: "gg-note-context-panel-action-icon",
			});
			setIcon(iconEl, action.icon);
		}
		if (!action.iconOnly) {
			labelEl.appendText(action.label);
		} else {
			setTooltip(labelEl, action.label);
		}
		return;
	}

	if (action.kind === "command") {
		const btnEl = container.createEl("button", {
			cls: "gg-note-context-panel-action gg-note-context-panel-action--command",
		});
		if (action.icon) {
			const iconEl = btnEl.createSpan({
				cls: "gg-note-context-panel-action-icon",
			});
			setIcon(iconEl, action.icon);
		}
		if (!action.iconOnly) {
			btnEl.appendText(action.label);
		} else {
			setTooltip(btnEl, action.label);
		}
		if (action.enabled && !action.enabled(ctx)) {
			btnEl.disabled = true;
		}
		btnEl.addEventListener("click", () => {
			void action.run(ctx);
		});
		return;
	}

	// choice
	const current = action.get(ctx);
	const currentLabel =
		current === null
			? "-"
			: (action.options.find((o) => o.value === current)?.label ??
				String(current));
	const btnEl = container.createEl("button", {
		cls: "gg-note-context-panel-action gg-note-context-panel-action--choice",
	});
	if (action.icon) {
		const iconEl = btnEl.createSpan({
			cls: "gg-note-context-panel-action-icon",
		});
		setIcon(iconEl, action.icon);
	}
	if (action.iconOnly) {
		setTooltip(btnEl, action.label);
		btnEl.appendText(currentLabel);
	} else {
		btnEl.appendText(`${action.label}: ${currentLabel}`);
	}
	btnEl.addEventListener("click", () => {
		void (async () => {
			const items: { value: string | number | null; label: string }[] = [
				...action.options,
			];
			if (action.clearable !== false) {
				items.push({
					value: null,
					label: action.clearLabel ?? "Clear",
				});
			}
			const choice = await ConductorSelectorModal.show(ctx.app, {
				items,
				placeholder: `Set ${action.label.toLowerCase()}...`,
				getText: (item: any) => item?.label ?? "",
				initialSelectedItem: items.find((i) => i.value === current) ?? null,
			});
			if (choice === null) return; // cancelled
			await action.set(ctx, choice.value);
		})();
	});
}
