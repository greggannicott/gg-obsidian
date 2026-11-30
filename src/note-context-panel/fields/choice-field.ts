import { setTooltip } from "obsidian";

import { ConductorSelectorModal } from "../../conductor-selector-modal";
import type {
	NoteContextPanelContext,
	NoteContextPanelField,
} from "../types";

export interface ChoiceFieldOption<T extends string = string> {
	value: T;
	label: string;
	/** Short glyph shown instead of the label when `iconOnly` is set. */
	icon?: string;
}

interface ChoiceFieldOptions<T extends string> {
	label: string;
	/** Frontmatter property holding the current value. */
	property: string;
	options: ChoiceFieldOption<T>[];
	placeholder?: string;
	/** Show only the option's icon, with the label and value as a tooltip. */
	iconOnly?: boolean;
	onSelect: (
		value: T,
		context: NoteContextPanelContext,
	) => void | Promise<void>;
}

/**
 * A field that displays the current value of a frontmatter property and opens
 * a picker when clicked. Shared by Status and Priority.
 */
export function choiceField<T extends string>({
	label,
	property,
	options,
	placeholder,
	iconOnly,
	onSelect,
}: ChoiceFieldOptions<T>): NoteContextPanelField {
	return {
		render(container, context) {
			const fieldEl = container.createDiv({
				cls: "gg-note-context-panel-field",
			});
			if (!iconOnly) {
				fieldEl.createSpan({
					cls: "gg-note-context-panel-field-label",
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
			const buttonEl = fieldEl.createEl("button", {
				cls: "gg-note-context-panel-field-value gg-note-context-panel-choice",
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
