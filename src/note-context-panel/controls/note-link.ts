import { App, parseFrontMatterStringArray, TFile } from "obsidian";

import { showFileContextMenu } from "../../base-views/file-context-menu";
import { getLinkTarget, getNoteTitle } from "../../utilities";
import type { NoteContextPanelContext } from "../types";

/** Resolve the first note linked from a frontmatter property. */
export function getFirstLinkedNote(
	app: App,
	file: TFile,
	property: string,
): TFile | null {
	const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
	const links = parseFrontMatterStringArray(frontmatter, property) ?? [];

	for (const link of links) {
		const name = getLinkTarget(link);
		if (!name) continue;

		const target = app.metadataCache.getFirstLinkpathDest(name, file.path);
		if (target) return target;
	}

	return null;
}

/**
 * Create a link to another note that opens it on click and shows Obsidian's
 * file context menu on right-click.
 */
export function createNoteLinkEl(
	container: HTMLElement,
	context: NoteContextPanelContext,
	target: TFile,
	cls: string,
): HTMLAnchorElement {
	const linkEl = container.createEl("a", {
		cls,
		text: getNoteTitle(context.app, target),
		href: target.path,
	});
	linkEl.addEventListener("click", (evt) => {
		evt.preventDefault();
		void context.app.workspace.openLinkText(
			target.path,
			context.file.path,
			evt.ctrlKey || evt.metaKey,
		);
	});
	linkEl.addEventListener("contextmenu", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		showFileContextMenu(context.app, target, evt);
	});
	return linkEl;
}
