import type { NoteContextPanelControl } from "../types";
import { createNoteLinkEl, getFirstLinkedNote } from "./note-link";

interface NoteLinkControlOptions {
	label: string;
	/** Frontmatter property holding a link (e.g. "parents" or "epic"). */
	property: string;
}

/**
 * A label/value control whose value is another note. Clicking the value opens
 * that note.
 */
export function noteLinkControl({
	label,
	property,
}: NoteLinkControlOptions): NoteContextPanelControl {
	return {
		render(container, context) {
			const controlEl = container.createDiv({
				cls: "gg-note-context-panel-control",
			});
			controlEl.createSpan({
				cls: "gg-note-context-panel-control-label",
				text: label,
			});

			const target = getFirstLinkedNote(
				context.app,
				context.file,
				property,
			);
			if (!target) {
				controlEl.createSpan({
					cls: "gg-note-context-panel-control-value is-empty",
					text: "N/A",
				});
				return;
			}

			createNoteLinkEl(
				controlEl,
				context,
				target,
				"gg-note-context-panel-control-value internal-link",
			);
		},
	};
}
