import {
	BasesEntry,
	BasesPropertyId,
	BasesView,
	IconName,
	QueryController,
	TFile,
	setIcon,
	setTooltip,
} from "obsidian";
import type { Value } from "obsidian";

import { getNoteTitle } from "../utilities";
import { showFileContextMenu } from "./file-context-menu";
import type { NoteAction } from "../note-actions/types";
import { resolveActionContext } from "../note-actions/registry";

export interface TriageAction {
	icon?: IconName;
	label?: string;
	tooltip: string | ((file: TFile) => string);
	menuTitle?: string | ((file: TFile) => string);
	cls?: string;
	warning?: boolean;
	disabled?: (file: TFile) => boolean;
	// When defined, marks the button as active (e.g. a tag is currently set)
	// so the view and context menu can reflect the current state.
	active?: (file: TFile) => boolean;
	run: (file: TFile) => void | Promise<void>;
}

export type TriageActionDef = TriageAction | NoteAction;

interface NormalizedTriageAction {
	icon?: string;
	label?: string;
	tooltip: string;
	cls?: string;
	warning?: boolean;
	disabled: boolean;
	active: boolean;
	run: () => void | Promise<void>;
}

function normalizeAction(
	app: any,
	file: TFile,
	action: TriageActionDef,
	showLabels = false,
): NormalizedTriageAction | null {
	// NoteAction (has kind)
	if ((action as NoteAction).kind) {
		const na = action as NoteAction;
		const ctx = resolveActionContext(app, file, na);
		if (!ctx) return null;
		if (na.kind === "link" || na.kind === "choice") return null;
		const tooltip = na.label;
		const label = showLabels ? na.label : undefined;
		const warning = na.warning ?? false;
		if (na.kind === "toggle") {
			const isOn = na.get(ctx);
			return {
				icon: na.icon,
				label,
				tooltip,
				warning,
				disabled: false,
				active: isOn,
				run: () => na.set(ctx, !na.get(ctx)),
			};
		}
		// command
		const disabled = na.enabled ? !na.enabled(ctx) : false;
		return {
			icon: na.icon,
			label,
			tooltip,
			warning,
			disabled,
			active: false,
			run: () => na.run(ctx),
		};
	}

	const ta = action as TriageAction;
	const tooltip = typeof ta.tooltip === "function" ? ta.tooltip(file) : ta.tooltip;
	return {
		icon: ta.icon,
		label: ta.label,
		tooltip,
		cls: ta.cls,
		warning: ta.warning ?? false,
		disabled: ta.disabled?.(file) ?? false,
		active: ta.active?.(file) ?? false,
		run: () => ta.run(file),
	};
}

export abstract class TriageView extends BasesView {
	abstract type: string;
	protected containerEl: HTMLElement;

	constructor(controller: QueryController, containerEl: HTMLElement) {
		super(controller);
		this.containerEl = containerEl.createDiv({ cls: "conductor-triage" });
	}

	onDataUpdated(): void {
		this.render();
	}

	protected abstract getActions(): TriageActionDef[];

	/** Optional leading artwork rendered before the row's title link. */
	protected renderArtwork(_parentEl: HTMLElement, _file: TFile): void {}

	/** When true, action buttons show their label alongside their icon. */
	protected showActionLabels(): boolean {
		return false;
	}

	/** Property IDs already represented elsewhere in the row (e.g. the title link). */
	protected getExcludedPropertyIds(): BasesPropertyId[] {
		return ["file.name"];
	}

	private render(): void {
		this.containerEl.empty();

		let hasEntries = false;
		for (const group of this.data.groupedData) {
			if (group.entries.length === 0) continue;
			hasEntries = true;

			const groupEl = this.containerEl.createDiv({
				cls: "conductor-triage-group",
			});
			if (group.hasKey()) {
				const headerEl = groupEl.createDiv({
					cls: "conductor-triage-group-header",
				});
				group.key?.renderTo(headerEl, this.app.renderContext);
			}

			for (const entry of group.entries) {
				this.renderEntry(groupEl, entry);
			}
		}

		if (!hasEntries) {
			this.containerEl.createDiv({
				cls: "conductor-triage-empty",
				text: "No notes",
			});
		}
	}

	protected getTitle(file: TFile): string {
		return getNoteTitle(this.app, file);
	}

	/**
	 * Render the note's title as a (possibly split) clickable link. The
	 * default renders the whole title as a single link; subclasses can override
	 * to keep part of the title (e.g. a leading timestamp) outside the link.
	 */
	protected renderTitle(parentEl: HTMLElement, file: TFile): void {
		this.createTitleLink(parentEl, file, this.getTitle(file));
	}

	/** Render the title plus any subclass-specific content attached to it. */
	protected renderTitleBlock(parentEl: HTMLElement, entry: BasesEntry): void {
		this.renderTitle(parentEl, entry.file);
	}

	/**
	 * Create the note title link used by triage rows. Both click behaviour and
	 * the file context menu live here so every triage view gets them.
	 */
	protected createTitleLink(
		parentEl: HTMLElement,
		file: TFile,
		title: string,
	): HTMLAnchorElement {
		const linkEl = parentEl.createEl("a", {
			text: title,
			cls: "conductor-triage-title internal-link",
			href: file.path,
		});
		linkEl.addEventListener("click", (evt) => {
			evt.preventDefault();
			void this.app.workspace.openLinkText(
				file.path,
				"",
				evt.ctrlKey || evt.metaKey,
			);
		});
		linkEl.addEventListener("contextmenu", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			showFileContextMenu(this.app, file, evt);
		});
		return linkEl;
	}

	private renderEntry(
		parentEl: HTMLElement,
		entry: BasesEntry,
	): void {
		const itemEl = parentEl.createDiv({
			cls: "conductor-triage-item",
		});
		this.renderEntryContent(itemEl, entry);
	}

	/** Compose the contents of a single row; subclasses can take over the layout. */
	protected renderEntryContent(
		itemEl: HTMLElement,
		entry: BasesEntry,
	): void {
		this.renderArtwork(itemEl, entry.file);
		this.renderTitleBlock(itemEl, entry);
		this.renderProperties(itemEl, entry);
		this.renderActions(itemEl, entry.file);
	}

	protected renderActions(parentEl: HTMLElement, file: TFile): void {
		const actionsEl = parentEl.createDiv({
			cls: "conductor-triage-actions",
		});
		const showLabels = this.showActionLabels();
		const actions = this.getActions();
		for (const action of actions) {
			const normalized = normalizeAction(this.app, file, action, showLabels);
			if (!normalized) continue;
			const classes = [
				normalized.label ? undefined : "clickable-icon",
				"conductor-triage-action",
				normalized.label ? "conductor-triage-action--labeled" : undefined,
				normalized.cls,
				normalized.warning ? "conductor-triage-action--delete" : undefined,
			].filter(Boolean);
			const buttonEl = actionsEl.createEl("button", {
				cls: classes.join(" "),
			});
			if (normalized.icon) setIcon(buttonEl, normalized.icon as IconName);
			if (normalized.label) {
				buttonEl.createSpan({
					cls: "conductor-triage-action-label",
					text: normalized.label,
				});
			}
			setTooltip(buttonEl, normalized.tooltip);
			buttonEl.setAttribute("aria-label", normalized.tooltip);
			buttonEl.disabled = normalized.disabled;
			if (normalized.active) {
				buttonEl.classList.add("conductor-triage-action--active");
			}
			buttonEl.setAttribute("aria-pressed", String(normalized.active));
			buttonEl.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				void normalized.run();
			});
		}
	}

	/**
	 * Render whichever properties the user picked in the view's properties
	 * toolbar menu, so the row reflects the Base's configuration rather than a
	 * hard-coded set of values. The note name is always shown as the title, so
	 * it is skipped here to avoid repeating it.
	 */
	protected renderProperties(
		parentEl: HTMLElement,
		entry: BasesEntry,
	): void {
		const fieldsEl = parentEl.createDiv({
			cls: "conductor-triage-fields",
		});

		const excluded = new Set(this.getExcludedPropertyIds());
		for (const propertyId of this.getVisiblePropertyIds()) {
			if (excluded.has(propertyId)) continue;

			const value = this.getPropertyValue(entry, propertyId);
			if (!value) continue;

			const fieldEl = fieldsEl.createDiv({
				cls: "conductor-triage-field",
			});
			fieldEl.createSpan({
				cls: "conductor-triage-field-label",
				text: this.config.getDisplayName(propertyId),
			});
			value.renderTo(
				fieldEl.createSpan({
					cls: "conductor-triage-field-value",
				}),
				this.app.renderContext,
			);
		}

		// Nothing to show: drop the container so it cannot affect the layout.
		if (fieldsEl.childElementCount === 0) {
			fieldsEl.remove();
		}
	}

	/**
	 * Properties the user has chosen to display, in their configured order.
	 * An explicitly empty order means "show no properties", so it is honoured
	 * as-is. The fallback to the query result's visible properties is only
	 * used when the Bases version does not expose an order at all.
	 */
	private getVisiblePropertyIds(): BasesPropertyId[] {
		const ordered = this.config.getOrder();
		return Array.isArray(ordered) ? ordered : this.data.properties;
	}

	protected getPropertyValue(
		entry: BasesEntry,
		propertyId: BasesPropertyId,
	): Value | null {
		let value: Value | null;
		try {
			value = entry.getValue(propertyId);
		} catch {
			// A formula can fail to evaluate; treat it as having no value.
			return null;
		}

		// Empty frontmatter values arrive as a NullValue whose toString() is
		// "null", so check isTruthy() before treating a value as present.
		if (!value || !value.isTruthy() || value.toString().trim().length === 0) {
			return null;
		}

		return value;
	}
}