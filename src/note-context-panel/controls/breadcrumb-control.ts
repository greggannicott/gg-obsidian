import { getNoteTitle } from "../../utilities";
import type { NoteContextPanelControl } from "../types";
import { createNoteLinkEl, getFirstLinkedNote } from "./note-link";

interface BreadcrumbControlOptions {
	/** Frontmatter property holding the parent note link. */
	parentProperty: string;
	separator?: string;
}

/**
 * A breadcrumb such as "Parent > Current note". The parent opens when clicked;
 * the current note name is plain text because it is already open.
 */
export function breadcrumbControl({
	parentProperty,
	separator = "❯",
}: BreadcrumbControlOptions): NoteContextPanelControl {
	return {
		render(container, context) {
			const breadcrumbEl = container.createDiv({
				cls: "gg-note-context-panel-breadcrumb",
			});

			const parent = getFirstLinkedNote(
				context.app,
				context.file,
				parentProperty,
			);
			if (parent) {
				createNoteLinkEl(
					breadcrumbEl,
					context,
					parent,
					"gg-note-context-panel-breadcrumb-parent internal-link",
				);
			} else {
				breadcrumbEl.createSpan({
					cls: "gg-note-context-panel-breadcrumb-parent is-empty",
					text: "N/A",
				});
			}

			breadcrumbEl.createSpan({
				cls: "gg-note-context-panel-breadcrumb-separator",
				text: separator,
			});
			breadcrumbEl.createSpan({
				cls: "gg-note-context-panel-breadcrumb-title",
				text: getNoteTitle(context.app, context.file),
			});
		},
	};
}
