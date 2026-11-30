import { ConductorSelectorModal } from "../../conductor-selector-modal";
import type {
	NoteContextPanelContext,
	NoteContextPanelField,
} from "../types";

export interface ChoiceFieldOption<T extends string = string> {
	value: T;
	label: string;
}

interface ChoiceFieldOptions<T extends string> {
	label: string;
	/** Frontmatter property holding the current value. */
	property: string;
	options: ChoiceFieldOption<T>[];
	placeholder?: string;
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
	onSelect,
}: ChoiceFieldOptions<T>): NoteContextPanelField {
	return {
		render(container, context: NoteContextPanelContext) {
			const fieldEl = container.createDiv({
				cls: "gg-note-context-panel-field",
			});
			fieldEl.createSpan({
				cls: "gg-note-context-panel-field-label",
				text: label,
			});

			const frontmatter =
				context.app.metadataCache.getFileCache(context.file)
					?.frontmatter;
			const currentValue = frontmatter?.[property];
			const hasValue =
				typeof currentValue === "string" && currentValue.length > 0;
			const current = options.find(
				(option) => option.value === currentValue,
			);

			const buttonEl = fieldEl.createEl("button", {
				cls: "gg-note-context-panel-field-value gg-note-context-panel-choice",
				text:
					current?.label ??
					(hasValue ? String(currentValue) : "N/A"),
			});
			buttonEl.toggleClass("is-empty", !hasValue);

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
