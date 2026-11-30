import { getNoteTitle } from "../../utilities";
import type { NoteContextPanelField } from "../types";
import { createNoteLinkEl, getFirstLinkedNote } from "./note-link";

interface BreadcrumbFieldOptions {
	/** Frontmatter property holding the parent note link. */
	parentProperty: string;
	separator?: string;
}

/**
 * A breadcrumb such as "Parent > Current note". The parent opens when clicked;
 * the current note name is plain text because it is already open.
 */
export function breadcrumbField({
	parentProperty,
	separator = ">",
}: BreadcrumbFieldOptions): NoteContextPanelField {
	return {
		render(container, context) {
			const headerEl = container.createDiv({
				cls: "gg-note-context-panel-header",
			});

			const parent = getFirstLinkedNote(
				context.app,
				context.file,
				parentProperty,
			);
			if (parent) {
				createNoteLinkEl(
					headerEl,
					context,
					parent,
					"gg-note-context-panel-header-parent internal-link",
				);
			} else {
				headerEl.createSpan({
					cls: "gg-note-context-panel-header-parent is-empty",
					text: "N/A",
				});
			}

			headerEl.createSpan({
				cls: "gg-note-context-panel-header-separator",
				text: separator,
			});
			headerEl.createSpan({
				cls: "gg-note-context-panel-header-title",
				text: getNoteTitle(context.app, context.file),
			});
		},
	};
}
