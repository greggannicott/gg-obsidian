import { setTooltip } from "obsidian";

import { ConductorSelectorModal } from "../../conductor-selector-modal";
import type {
	NoteContextPanelContext,
	NoteContextPanelControl,
} from "../types";

export interface ChoiceControlOption<T extends string = string> {
	value: T;
	label: string;
	/** Short glyph shown instead of the label by an icon choice control. */
	icon?: string;
}

export interface ChoiceControlOptions<T extends string> {
	label: string;
	/** Frontmatter property holding the current value. */
	property: string;
	options: ChoiceControlOption<T>[];
	placeholder?: string;
	onSelect: (
		value: T,
		context: NoteContextPanelContext,
	) => void | Promise<void>;
}

function createChoiceControl<T extends string>(
	{ label, property, options, placeholder, onSelect }: ChoiceControlOptions<T>,
	iconOnly: boolean,
): NoteContextPanelControl {
	return {
		render(container, context) {
			const controlEl = container.createDiv({
				cls: "gg-note-context-panel-control",
			});
			if (!iconOnly) {
				controlEl.createSpan({
					cls: "gg-note-context-panel-control-label",
					text: label,
				});
			}

			const frontmatter =
				context.app.metadataCache.getFileCache(context.file)
					?.frontmatter;
			const currentValue = frontmatter?.[property];
			const hasValue =
				typeof currentValue === "string" && currentValue.length > 0;
			const current = options.find(
				(option) => option.value === currentValue,
			);

			const fallbackText = hasValue ? String(currentValue) : "N/A";
			const buttonEl = controlEl.createEl("button", {
				cls: "gg-note-context-panel-control-value gg-note-context-panel-choice",
				text: iconOnly
					? (current?.icon ?? fallbackText)
					: (current?.label ?? fallbackText),
			});
			buttonEl.toggleClass("is-empty", !hasValue);

			if (iconOnly) {
				buttonEl.addClass("gg-note-context-panel-choice--icon");
				setTooltip(
					buttonEl,
					`${label}: ${current?.label ?? fallbackText}`,
				);
			}

			buttonEl.addEventListener("click", () => {
				void (async () => {
					const choice = await ConductorSelectorModal.show(
						context.app,
						{
							items: options,
							placeholder:
								placeholder ?? `Set ${label.toLowerCase()}...`,
							getText: (option) => option.label,
							initialSelectedItem: current,
						},
					);
					if (!choice) return;
					await onSelect(choice.value, context);
				})();
			});
		},
	};
}

/** A label/value control that opens a picker when clicked. */
export function choiceControl<T extends string>(
	options: ChoiceControlOptions<T>,
): NoteContextPanelControl {
	return createChoiceControl(options, false);
}

/** An icon control with a tooltip that opens a picker when clicked. */
export function iconChoiceControl<T extends string>(
	options: ChoiceControlOptions<T>,
): NoteContextPanelControl {
	return createChoiceControl(options, true);
}
