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

function placementOf(action: NoteAction): "header" | "meta" {
	return action.panelPlacement ?? "meta";
}

function isTagBlockAction(action: NoteAction): boolean {
	return action.block === "tag";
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

export function renderHeaderNoteActions(
	container: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const actions = getPanelNoteActions(context.app, context.file, "header");
	const tagActions = actions.filter(isTagBlockAction);
	const otherActions = actions.filter((action) => !isTagBlockAction(action));

	let rendered = false;
	for (const action of tagActions) {
		const ctx = resolveActionContext(context.app, context.file, action);
		if (!ctx) continue;
		renderHeaderAction(container, ctx, action);
		rendered = true;
	}

	if (rendered && otherActions.some((action) => resolveActionContext(context.app, context.file, action))) {
		container.createSpan({
			cls: "gg-note-context-panel-header-divider",
			attr: { "aria-hidden": "true" },
		});
	}

	for (const action of otherActions) {
		const ctx = resolveActionContext(context.app, context.file, action);
		if (!ctx) continue;
		renderHeaderAction(container, ctx, action);
		rendered = true;
	}
	return rendered;
}

export function renderMetaNoteActions(
	container: HTMLElement,
	context: NoteContextPanelContext,
): boolean {
	const actions = getPanelNoteActions(context.app, context.file, "meta");
	let rendered = false;
	for (const action of actions) {
		const ctx = resolveActionContext(context.app, context.file, action);
		if (!ctx) continue;
		renderMetaAction(container, ctx, action);
		rendered = true;
	}
	return rendered;
}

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
	if (action.kind === "link") return;
	const classes = ["gg-note-context-panel-header-action", "gg-note-context-panel-action--header"];
	if (action.warning) classes.push("gg-note-context-panel-action--warning");
	const btnEl = container.createEl("button", {
		cls: classes.join(" "),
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
		const current = action.get(ctx);
		const selectedOption = action.options.find((o) => o.value === current);
		const icon = selectedOption?.icon ?? action.icon;
		if (icon) {
			const iconEl = btnEl.createSpan({
				cls: "gg-note-context-panel-action-icon",
			});
			if (/^[a-z0-9-]+$/.test(icon)) {
				setIcon(iconEl, icon);
			} else {
				iconEl.setText(icon);
			}
		}
		setTooltip(btnEl, `${action.label}: ${selectedOption?.label ?? current ?? "-"}`);
		btnEl.addEventListener("click", () => {
			void (async () => {
				const items: { value: string | number | null; label: string }[] = [...action.options];
				if (action.clearable !== false) {
					items.push({ value: null, label: action.clearLabel ?? "Clear" });
				}
				const choice = await ConductorSelectorModal.show(ctx.app, {
					items,
					placeholder: `Set ${action.label.toLowerCase()}...`,
					getText: (item: any) => (item?.label ?? ""),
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

	if (action.kind === "choice") {
		controlEl.createSpan({
			cls: "gg-note-context-panel-control-label",
			text: action.label,
		});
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
		checkboxEl.addClass("gg-note-context-panel-control-value");
		checkboxEl.addEventListener("change", () => {
			void action.set(ctx, checkboxEl.checked);
		});
		const labelEl = controlEl.createEl("label", {
			cls: "gg-note-context-panel-control-label",
			text: action.label,
		});
		labelEl.addEventListener("click", (evt) => {
			evt.preventDefault();
			checkboxEl.checked = !checkboxEl.checked;
			void action.set(ctx, checkboxEl.checked);
		});
	} else if (action.kind === "link") {
		controlEl.createSpan({
			cls: "gg-note-context-panel-control-label",
			text: action.label,
		});
		const value = action.get(ctx);
		const values: string[] = Array.isArray(value)
			? value.map(String)
			: value == null
				? []
				: [String(value)];
		if (values.length === 0) {
			controlEl.createSpan({
				cls: "gg-note-context-panel-control-value-text is-empty",
				text: "-",
			});
		} else {
			const valueEl = controlEl.createSpan({
				cls: "gg-note-context-panel-control-value-text",
			});
			values.forEach((raw, idx) => {
				if (idx > 0) valueEl.appendText(", ");
				const targetName = raw.replace(/^\[\[|\]\]$/g, "").split("|")[0].trim();
				const isLink = /^\[\[/.test(raw.trim());
				const target = isLink
					? ctx.app.metadataCache.getFirstLinkpathDest(targetName, ctx.file.path)
					: null;
				if (isLink && target) {
					const linkEl = valueEl.createEl("a", {
						cls: "internal-link",
						text: targetName,
					});
					linkEl.addEventListener("click", (evt) => {
						evt.preventDefault();
						void ctx.app.workspace.openLinkText(target.path, ctx.file.path, evt.ctrlKey || evt.metaKey);
					});
				} else {
					valueEl.appendText(isLink ? targetName : raw);
				}
			});
		}
	} else if (action.kind === "command") {
		const classes = ["gg-note-context-panel-control-value"];
		if (action.warning) classes.push("gg-note-context-panel-action--warning");
		const btnEl = controlEl.createEl("button", {
			cls: classes.join(" "),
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
