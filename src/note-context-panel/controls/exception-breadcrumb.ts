import { TFile } from "obsidian";

import { getFirstLinkedNote } from "./note-link";
import { breadcrumbControl } from "./breadcrumb-control";
import { getCategoryBaseFile } from "../category-bases";

/**
 * Builds a breadcrumb for an "exception" note whose crumb should be a parent
 * note rather than a base. The parent's own collection base (if any) is
 * prepended automatically, so the crumb reads e.g.
 *   Projects > {project} > {note}
 *
 * Formalised pattern for future exceptions: register a panel whose `header` is
 * `exceptionBreadcrumb(<parent property>)`. The preceding base crumb is then
 * derived automatically (including for nested exceptions), so no extra wiring
 * is needed beyond adding the category to EXCEPTION_CATEGORIES in
 * category-bases.ts if the exception can itself be a parent of another exception.
 */
export function exceptionBreadcrumb(parentProperty = "parents") {
	return breadcrumbControl({
		getParents: (context) => {
			const parent = getFirstLinkedNote(
				context.app,
				context.file,
				parentProperty,
			);
			if (!parent) return [];
			const base = getCategoryBaseFile(context.app, parent);
			const crumbs: TFile[] = [];
			if (base) crumbs.push(base);
			crumbs.push(parent);
			return crumbs;
		},
	});
}