import type { NoteContextPanelField } from "../types";
import { createNoteLinkEl, getFirstLinkedNote } from "./note-link";

interface NoteLinkFieldOptions {
	label: string;
	/** Frontmatter property holding a link (e.g. "parents" or "epic"). */
	property: string;
}

/**
 * A field that displays another note and opens it when clicked. Shared by
 * fields such as Parent and Epic, which only differ by their frontmatter key.
 */
export function noteLinkField({
	label,
	property,
}: NoteLinkFieldOptions): NoteContextPanelField {
	return {
		render(container, context) {
			const fieldEl = container.createDiv({
				cls: "gg-note-context-panel-field",
			});
			fieldEl.createSpan({
				cls: "gg-note-context-panel-field-label",
				text: label,
			});

			const target = getFirstLinkedNote(
				context.app,
				context.file,
				property,
			);
			if (!target) {
				fieldEl.createSpan({
					cls: "gg-note-context-panel-field-value is-empty",
					text: "N/A",
				});
				return;
			}

			createNoteLinkEl(
				fieldEl,
				context,
				target,
				"gg-note-context-panel-field-value internal-link",
			);
		},
	};
}
