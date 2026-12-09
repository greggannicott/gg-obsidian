import { TFile } from "obsidian";

import { getNoteTitle } from "../../utilities";
import type {
	NoteContextPanelControl,
	NoteContextPanelContext,
} from "../types";
import { createNoteLinkEl, getFirstLinkedNote } from "./note-link";
import type { BreadcrumbCrumb } from "../category-bases";

interface BreadcrumbControlOptions {
	/** Frontmatter property holding the parent note link(s). */
	parentProperty?: string;
	/** Resolved parent note(s), in display order, excluding the current note. */
	getParent?: (context: NoteContextPanelContext) => TFile | null;
	/** Resolved parent note(s), in display order, excluding the current note. */
	getParents?: (context: NoteContextPanelContext) => TFile[];
	/** Resolved crumb groups, outermost first. */
	getCrumbs?: (context: NoteContextPanelContext) => BreadcrumbCrumb[];
	separator?: string;
}

function resolveCrumbs(
	options: BreadcrumbControlOptions,
	context: NoteContextPanelContext,
): BreadcrumbCrumb[] {
	if (options.getCrumbs) return options.getCrumbs(context);
	const parents: TFile[] = [];
	if (options.getParents) parents.push(...options.getParents(context).filter(Boolean));
	else if (options.getParent) {
		const parent = options.getParent(context);
		if (parent) parents.push(parent);
	} else if (options.parentProperty) {
		const parent = getFirstLinkedNote(
			context.app,
			context.file,
			options.parentProperty,
		);
		if (parent) parents.push(parent);
	}
	return parents.map((file) => ({ items: [{ kind: "file", file }] }));
}

/**
 * A breadcrumb such as "Parent > Current note". Each parent opens when clicked;
 * the current note name is plain text because it is already open.
 */
export function breadcrumbControl({
	parentProperty,
	getParent,
	getParents,
	getCrumbs,
	separator = "",
}: BreadcrumbControlOptions): NoteContextPanelControl {
	return {
		render(container, context) {
			const breadcrumbEl = container.createDiv({
				cls: "gg-note-context-panel-breadcrumb",
			});

			const crumbs = resolveCrumbs(
				{ parentProperty, getParent, getParents, getCrumbs, separator },
				context,
			);
			if (crumbs.length === 0) {
				breadcrumbEl.createSpan({
					cls: "gg-note-context-panel-breadcrumb-parent is-empty",
					text: "N/A",
				});
				breadcrumbEl.createSpan({
					cls: "gg-note-context-panel-breadcrumb-separator",
					text: separator,
				});
			} else {
				for (const crumb of crumbs) {
					const items = crumb.items.filter(Boolean);
					const innerSeparator = crumb.separator ?? ", ";
					const crumbEl = breadcrumbEl.createSpan({
						cls: "gg-note-context-panel-breadcrumb-crumb",
					});
					for (let i = 0; i < items.length; i++) {
						if (i > 0) {
							crumbEl.createSpan({
								cls: "gg-note-context-panel-breadcrumb-inner-separator",
								text: innerSeparator,
							});
						}
						const item = items[i];
						if (item.kind === "file") {
							createNoteLinkEl(
								crumbEl,
								context,
								item.file,
								"gg-note-context-panel-breadcrumb-parent internal-link",
							);
						} else {
							crumbEl.createSpan({
								cls: "gg-note-context-panel-breadcrumb-parent is-missing",
								text: item.label,
								attr: { title: "Linked note not found" },
							});
						}
					}
					breadcrumbEl.createSpan({
						cls: "gg-note-context-panel-breadcrumb-separator",
						text: separator,
					});
				}
			}

			breadcrumbEl.createSpan({
				cls: "gg-note-context-panel-breadcrumb-title",
				text: getNoteTitle(context.app, context.file),
			});
		},
	};
}